<?php
declare(strict_types=1);

class DatabaseConfigurationException extends RuntimeException {}

function project_database_settings(): array {
    $settings = ['host'=>'127.0.0.1', 'port'=>3306, 'database'=>'', 'username'=>'root', 'password'=>''];
    $config = __DIR__.'/config.local.php';
    $legacy = __DIR__.'/../test-db.php';

    if (is_file($config)) {
        $values = require $config;
        if (!is_array($values)) throw new DatabaseConfigurationException('api/config.local.php must return an array.');
        $settings = array_replace($settings, $values);
    } elseif (is_file($legacy)) {
        // Keep settings from previously deployed versions that used test-db.php as configuration.
        require_once $legacy;
        if (function_exists('clubDatabaseSettings')) $settings = array_replace($settings, clubDatabaseSettings());
    }

    foreach (['host'=>'HOST', 'port'=>'PORT', 'database'=>'NAME', 'username'=>'USER', 'password'=>'PASSWORD'] as $key => $variable) {
        $value = getenv('CLUB_DB_'.$variable);
        if ($value !== false) $settings[$key] = $value;
    }

    if (!is_string($settings['database']) || !preg_match('/\A[a-zA-Z0-9_]{1,64}\z/', $settings['database'])) {
        throw new DatabaseConfigurationException('Set a valid database name in api/config.local.php or CLUB_DB_NAME.');
    }
    if (!is_string($settings['host']) || !preg_match('/\A[a-zA-Z0-9.:-]+\z/', $settings['host']) ||
        !filter_var($settings['port'], FILTER_VALIDATE_INT, ['options'=>['min_range'=>1,'max_range'=>65535]]) ||
        !is_string($settings['username']) || $settings['username'] === '' || !is_string($settings['password'])) {
        throw new DatabaseConfigurationException('Check the database host, port, username, and password settings.');
    }
    return $settings;
}

function connect_project_database(array $settings, bool $selectDatabase = true): PDO {
    $dsn = "mysql:host={$settings['host']};port={$settings['port']};charset=utf8mb4";
    if ($selectDatabase) $dsn .= ";dbname={$settings['database']}";
    return new PDO($dsn, $settings['username'], $settings['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}
