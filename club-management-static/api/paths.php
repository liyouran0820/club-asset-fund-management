<?php
declare(strict_types=1);

function app_url(string $path): string {
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $inClubAsset = is_string($requestPath) && ($requestPath === '/clubasset' || str_starts_with($requestPath, '/clubasset/'));
    return ($inClubAsset ? '/clubasset' : '').$path;
}

function member_workspace_url(string $clubId, string $page = 'dashboard', array $params = []): string {
    $query = http_build_query(['club'=>$clubId, 'page'=>$page] + $params, '', '&', PHP_QUERY_RFC3986);
    return app_url('/club.php?'.$query);
}
