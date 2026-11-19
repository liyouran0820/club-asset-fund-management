<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Shanghai');
function db(): PDO {
    static $pdo;
    if (!$pdo) $pdo=new PDO('mysql:host=127.0.0.1;dbname=club_management;charset=utf8mb4',getenv('CLUB_DB_USER') ?: 'root',getenv('CLUB_DB_PASSWORD') ?: '',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    return $pdo;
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
