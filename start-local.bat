@echo off
setlocal DisableDelayedExpansion
set "CLUB_LOCAL_ENTRY=%~f0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "$ErrorActionPreference = 'Stop'; try { $parts = [IO.File]::ReadAllText($env:CLUB_LOCAL_ENTRY) -split '(?m)^# BEGIN CLUB SETUP\r?\n', 2; & ([scriptblock]::Create($parts[1])); exit 0 } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }"
if errorlevel 1 (
    if not defined CLUB_LOCAL_NO_BROWSER pause
    exit /b 1
)
exit /b 0
# BEGIN CLUB SETUP
$project = Split-Path -LiteralPath $env:CLUB_LOCAL_ENTRY
$site = Join-Path $project 'club-management-static'
$snapshot = Join-Path $project 'database\local-test\snapshot.sql'
$database = 'club_partner_test_20261126'

function Get-PathKey([string]$Path) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $digest = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Path.ToUpperInvariant()))
        return [BitConverter]::ToString($digest).Replace('-', '').Substring(0, 16)
    } finally {
        $sha.Dispose()
    }
}

function Test-Port([int]$Port) {
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    return $null -ne ($listeners | Where-Object Port -EQ $Port | Select-Object -First 1)
}

function Find-FreePort([int]$FirstPort) {
    for ($port = $FirstPort; $port -lt $FirstPort + 20; $port++) {
        if (!(Test-Port $port)) { return $port }
    }
    throw "No free port in the range starting at $FirstPort."
}

function Wait-ForPort([int]$Port, [Diagnostics.Process]$Process, [string]$Log) {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if ($Process.HasExited) { break }
        if (Test-Port $Port) { return }
        Start-Sleep -Milliseconds 250
    }
    throw "Service on port $Port did not start. See $Log"
}

function Invoke-LocalSql([string]$Sql) {
    $result = & $mysql @clientArgs --batch --skip-column-names "--execute=$Sql"
    if ($LASTEXITCODE -ne 0) { throw "MariaDB command failed on port $dbPort. Check $dbLog" }
    return $result
}

function Import-Snapshot {
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $mysql
    $info.Arguments = '"{0}" --protocol=TCP --host=127.0.0.1 --port={1} --default-character-set=utf8mb4 {2}' -f $clientArgs[0], $dbPort, $database
    $info.UseShellExecute = $false
    $info.RedirectStandardInput = $true
    $inputFile = [IO.File]::OpenRead($snapshot)
    try {
        $process = [Diagnostics.Process]::Start($info)
        try {
            $inputFile.CopyTo($process.StandardInput.BaseStream)
            $process.StandardInput.Close()
            $process.WaitForExit()
            if ($process.ExitCode -ne 0) { throw "Snapshot import failed with exit code $($process.ExitCode)." }
        } finally {
            $process.Dispose()
        }
    } finally {
        $inputFile.Dispose()
    }
}

foreach ($file in (Join-Path $site 'router.php'), $snapshot) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Project file missing: $file" }
}

$xamppCandidates = @($env:XAMPP_HOME)
if (!$env:XAMPP_HOME) {
    $xamppCandidates = [IO.DriveInfo]::GetDrives() | Where-Object DriveType -EQ 'Fixed' | ForEach-Object { Join-Path $_.Name 'xampp' }
}
$xampp = $xamppCandidates | Where-Object {
    $candidate = $_
    $required = 'php\php.exe', 'mysql\bin\mysqld.exe', 'mysql\bin\mysql.exe', 'mysql\bin\mysql_install_db.exe'
    @($required | Where-Object { !(Test-Path -LiteralPath (Join-Path $candidate $_) -PathType Leaf) }).Count -eq 0
} | Select-Object -First 1
if (!$xampp) { throw 'XAMPP with PHP and MariaDB is required. Install it first or set XAMPP_HOME to its installation folder.' }

$php = Join-Path $xampp 'php\php.exe'
$mysql = Join-Path $xampp 'mysql\bin\mysql.exe'
$server = Join-Path $xampp 'mysql\bin\mysqld.exe'
$initializer = Join-Path $xampp 'mysql\bin\mysql_install_db.exe'
$localRoot = Join-Path $env:LOCALAPPDATA 'ClubWebsiteLocal'
$runtime = Join-Path $localRoot (Get-PathKey $project)
if ($env:CLUB_LOCAL_HOME) { $runtime = [IO.Path]::GetFullPath($env:CLUB_LOCAL_HOME) }
$clientConfig = Join-Path $runtime 'mysql-client.ini'
$dbLog = Join-Path $runtime 'mariadb.log'
$webLog = Join-Path $runtime 'php.log'
$webState = Join-Path $runtime 'web-process.json'
$importPending = Join-Path $runtime 'import-pending'
$sessionDir = Join-Path $runtime 'sessions'

$lock = New-Object Threading.Mutex($false, 'Local\ClubWebsiteLocal-Setup')
$held = $false
try {
    try { $held = $lock.WaitOne(30000) } catch [Threading.AbandonedMutexException] { $held = $true }
    if (!$held) { throw 'Another setup is still running. Try again shortly.' }

    $webRunning = $false
    $webPort = 8770
    if (Test-Path -LiteralPath $webState -PathType Leaf) {
        $state = Get-Content -LiteralPath $webState -Raw | ConvertFrom-Json
        $webPort = [int]$state.Port
        $existingPhp = Get-Process -Id $state.Id -ErrorAction SilentlyContinue
        $webRunning = $existingPhp -and $existingPhp.Path -ieq $php -and
            $existingPhp.StartTime.ToUniversalTime().Ticks.ToString() -eq $state.Start -and (Test-Port $webPort)
    }
    if (!$webRunning -and (Test-Port $webPort)) { $webPort = Find-FreePort 8770 }
    $url = "http://127.0.0.1:$webPort/"

    New-Item -ItemType Directory -Path $runtime,$sessionDir -Force | Out-Null
    if (!(Test-Path -LiteralPath $clientConfig)) {
        if (Test-Path -LiteralPath (Join-Path $runtime 'data')) { throw "Database configuration is missing: $clientConfig" }
        $dbPort = Find-FreePort 33360
        $password = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
        Set-Content -LiteralPath $clientConfig -Value @('[client]', 'host=127.0.0.1', "port=$dbPort", 'user=root', "password=$password") -Encoding Ascii
    }
    $clientSettings = Get-Content -LiteralPath $clientConfig
    $passwordLine = $clientSettings | Where-Object { $_.StartsWith('password=') }
    $portLine = $clientSettings | Where-Object { $_.StartsWith('port=') }
    if (@($passwordLine).Count -ne 1 -or $passwordLine -notmatch '^password=[0-9a-f]{64}$' -or
        @($portLine).Count -ne 1 -or $portLine -notmatch '^port=333[67][0-9]$') { throw "Invalid local database configuration: $clientConfig" }
    $password = $passwordLine.Substring('password='.Length)
    $dbPort = [int]$portLine.Substring('port='.Length)
    $clientArgs = "--defaults-file=$clientConfig", '--protocol=TCP', '--host=127.0.0.1', "--port=$dbPort", '--connect-timeout=3'

    if (!(Test-Port $dbPort)) {
        $dataDir = Join-Path $runtime 'data'
        if (!(Test-Path -LiteralPath $dataDir)) {
            $stageName = 'data-bootstrap-' + [guid]::NewGuid().ToString('N')
            Push-Location -LiteralPath $runtime
            try {
                & $initializer "--datadir=$stageName" "--port=$dbPort" "--password=$password" --silent
                if ($LASTEXITCODE -ne 0) { throw 'MariaDB could not initialize its local data directory.' }
                Move-Item -LiteralPath $stageName -Destination $dataDir
            } finally {
                Pop-Location
            }
        }
        $dbProcess = Start-Process -FilePath $server -WorkingDirectory $runtime -WindowStyle Hidden -PassThru `
            -ArgumentList '--no-defaults', '--datadir=./data', "--port=$dbPort", '--bind-address=127.0.0.1', '--console' `
            -RedirectStandardError $dbLog -RedirectStandardOutput (Join-Path $runtime 'mariadb-output.log')
        Wait-ForPort $dbPort $dbProcess $dbLog
    }

    $schemaExists = Invoke-LocalSql "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = '$database'"
    $needsImport = $schemaExists -eq '0' -or (Test-Path -LiteralPath $importPending)
    if ($needsImport) {
        if ($webRunning) { throw 'The website is still running. Close it before resuming the database import.' }
        New-Item -ItemType File -Path $importPending -Force | Out-Null
        if ($schemaExists -eq '0') {
            Invoke-LocalSql "CREATE DATABASE $database CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" | Out-Null
        }
        Import-Snapshot
    }
    $tables = [int](Invoke-LocalSql "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = '$database' AND TABLE_TYPE = 'BASE TABLE'")
    if ($tables -lt 20) { throw "The local database is incomplete ($tables of 20 tables)." }
    if ($needsImport) {
        Remove-Item -LiteralPath $importPending
        Write-Host "Import completed. Tables: $tables"
    }

    if (!$webRunning) {
        $env:CLUB_DB_HOST = '127.0.0.1'
        $env:CLUB_DB_PORT = [string]$dbPort
        $env:CLUB_DB_NAME = $database
        $env:CLUB_DB_USER = 'root'
        $env:CLUB_DB_PASSWORD = $password
        $webProcess = Start-Process -FilePath $php -WorkingDirectory $site -WindowStyle Hidden -PassThru `
            -ArgumentList '-d', "`"session.save_path=$sessionDir`"", '-d', "`"upload_tmp_dir=$sessionDir`"", '-S', "127.0.0.1:$webPort", '-t', '.', 'router.php' `
            -RedirectStandardError $webLog -RedirectStandardOutput (Join-Path $runtime 'php-output.log')
        Wait-ForPort $webPort $webProcess $webLog
        @{ Id = $webProcess.Id; Start = $webProcess.StartTime.ToUniversalTime().Ticks.ToString(); Port = $webPort } |
            ConvertTo-Json -Compress | Set-Content -LiteralPath $webState -Encoding Ascii
    }
    $page = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 5
    if ($page.StatusCode -ne 200 -or $page.Content -notmatch 'id="signin-email"') { throw "Login page unavailable. Check $webLog" }
    Write-Host "Local sign-in: $url"
    if (!$env:CLUB_LOCAL_NO_BROWSER) { Start-Process $url }
} finally {
    if ($held) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
