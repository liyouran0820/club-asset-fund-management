<?php
declare(strict_types=1);

function begin_api_response(): void {
    ini_set('display_errors', '0');
    ini_set('log_errors', '1');
    ob_start();
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
}

function send_api_json(array $data, int $status): never {
    if (!empty($GLOBALS['database_timing'])) {
        header('X-Database-Timing: '.json_encode($GLOBALS['database_timing']));
    }
    ob_clean();
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
