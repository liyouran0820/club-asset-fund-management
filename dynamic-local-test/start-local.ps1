$ErrorActionPreference='Stop'
foreach($key in 'CLUB_DB_HOST','CLUB_DB_PORT','CLUB_DB_NAME','CLUB_DB_USER','CLUB_DB_PASSWORD'){[Environment]::SetEnvironmentVariable($key,$null,'Process')}
$site=Join-Path $PSScriptRoot 'website'
$phpPath='C:\xampp\php\php.exe'
if(!(Test-Path -LiteralPath $phpPath)){$phpPath=(Get-Command php -ErrorAction Stop).Source}
Write-Host 'Open http://127.0.0.1:8770/ . Keep this process running.'
& $phpPath -S 127.0.0.1:8770 -t $site (Join-Path $site 'router.php')
