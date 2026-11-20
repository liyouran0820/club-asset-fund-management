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
function auth_table_columns(): array {
    static $columns;
    if ($columns !== null) return $columns;

    $rows = db()->query(
        "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN ('student_user_accounts', 'student_club_memberships')"
    );
    $columns = [];
    foreach ($rows as $row) {
        $columns[$row['TABLE_NAME']][$row['COLUMN_NAME']] = true;
    }
    return $columns;
}
function start_session(): void {
    if(session_status()===PHP_SESSION_ACTIVE)return;
    ini_set('session.use_strict_mode','1');ini_set('session.gc_maxlifetime','604800');
    session_name('club_session');session_set_cookie_params(['lifetime'=>0,'path'=>'/','httponly'=>true,'samesite'=>'Lax','secure'=>false]);session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}
function current_user(): ?array {
    if(empty($_SESSION['user_id']))return null;
    $slugColumn = isset(auth_table_columns()['student_user_accounts']['app_slug']) ? 'app_slug' : 'NULL AS app_slug';
    $q = db()->prepare("SELECT user_id, full_name, email, {$slugColumn} FROM student_user_accounts WHERE user_id=?");
    $q->execute([$_SESSION['user_id']]);
    return $q->fetch() ?: null;
}
function memberships(int $userId): array {
    $projectSchema = isset(auth_table_columns()['student_club_memberships']['member_role']);
    $roleFields = $projectSchema ? 'm.member_id AS membership_id, m.member_role AS role' : 'm.membership_id, m.role';
    $q = db()->prepare(
        "SELECT {$roleFields}, m.club_id, c.club_name
         FROM student_club_memberships m JOIN student_clubs c ON c.club_id=m.club_id
         WHERE m.user_id=? ORDER BY m.club_id"
    );
    $q->execute([$userId]);
    $list = $q->fetchAll();
    if ($projectSchema) {
        $demoRoles = ['president'=>'leader', 'finance_officer'=>'finance', 'asset_manager'=>'inventory'];
        foreach ($list as &$membership) {
            $membership['role'] = $demoRoles[$membership['role']] ?? $membership['role'];
        }
        unset($membership);
    }
    return $list;
}
function membership_path(array $user,array $membership): ?string {
    $prefix = ['AB0012'=>'photo', 'AB0013'=>'board'][$membership['club_id']] ?? null;
    $suffix = ['member'=>'member', 'leader'=>'president', 'inventory'=>'inventory', 'finance'=>'finance'][$membership['role']] ?? null;
    $slug = $user['app_slug'] ?? '';
    if (!$prefix || !$suffix || !preg_match('/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/', $slug)) return null;

    $path = "/demo/{$slug}/{$prefix}-{$suffix}/";
    return is_file(__DIR__.'/..'.$path.'dashboard.html') ? $path : null;
}
