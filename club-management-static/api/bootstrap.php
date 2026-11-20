<?php
declare(strict_types=1);
require_once __DIR__.'/../test-db.php';
date_default_timezone_set('Asia/Shanghai');
function app_url(string $path): string {
    $requestPath=parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $inClubAsset=is_string($requestPath) && ($requestPath==='/clubasset' || str_starts_with($requestPath,'/clubasset/'));
    return ($inClubAsset?'/clubasset':'').$path;
}
function db(): PDO {
    static $pdo;
    return $pdo ??= connectClubDatabase(clubDatabaseSettings());
}
function start_session(): void {
    if(session_status()===PHP_SESSION_ACTIVE)return;
    ini_set('session.use_strict_mode','1');ini_set('session.gc_maxlifetime','604800');
    session_name('club_session');session_set_cookie_params(['lifetime'=>0,'path'=>'/','httponly'=>true,'samesite'=>'Lax','secure'=>false]);session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}
function current_user(): ?array {
    if(empty($_SESSION['user_id']))return null;
    $q=db()->prepare('SELECT user_id,full_name,email,app_slug FROM student_user_accounts WHERE user_id=?');$q->execute([$_SESSION['user_id']]);return $q->fetch() ?: null;
}
function memberships(int $userId): array {
    $q=db()->prepare('SELECT m.membership_id,m.club_id,m.role,c.club_name FROM student_club_memberships m JOIN student_clubs c ON c.club_id=m.club_id WHERE m.user_id=? ORDER BY m.club_id');$q->execute([$userId]);return $q->fetchAll();
}
function membership_path(array $user,array $membership): string {
    $prefix=['AB0012'=>'photo','AB0013'=>'board'][$membership['club_id']] ?? '';
    $suffix=['member'=>'member','leader'=>'president','inventory'=>'inventory','finance'=>'finance'][$membership['role']] ?? '';
    return '/demo/'.$user['app_slug'].'/'.$prefix.'-'.$suffix.'/';
}
