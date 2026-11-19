<?php

declare(strict_types=1);

function clubDatabaseSettings(): array
{
    // Replace these values with your local database settings.
    $host = '127.0.0.1';
    $port = 3306;
    $database = 'club_management';
    $username = 'root';
    $password = '';

    if (!preg_match('/\A[a-zA-Z0-9_]{1,64}\z/', $database)) {
        throw new InvalidArgumentException('Use 1 to 64 letters, numbers, or underscores in the database name.');
    }

    $username = getenv('CLUB_DB_USER') ?: $username;
    $password = getenv('CLUB_DB_PASSWORD') ?: $password;
    return compact('host', 'port', 'database', 'username', 'password');
}

function connectClubDatabase(array $settings, bool $selectDatabase = true): PDO
{
    $dsn = "mysql:host={$settings['host']};port={$settings['port']};charset=utf8mb4";
    if ($selectDatabase) {
        $dsn .= ";dbname={$settings['database']}";
    }

    return new PDO($dsn, $settings['username'], $settings['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) {
    return;
}

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

try {
    $pdo = connectClubDatabase(clubDatabaseSettings());
    $currentDatabase = $pdo->query('SELECT DATABASE()')->fetchColumn();
    echo "Connected successfully. Current database: {$currentDatabase}" . PHP_EOL;
} catch (PDOException | InvalidArgumentException $e) {
    fwrite(STDERR, 'Connection failed: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}
