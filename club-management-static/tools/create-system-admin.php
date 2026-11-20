<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__.'/../api/bootstrap.php';

try {
    if (!isset(database_columns()['club_system_administrators'])) {
        throw new RuntimeException('Apply the system administrator migration to the configured database first.');
    }
    $pdo = db();
    $pdo->beginTransaction();
    $account = $pdo->prepare('SELECT user_id FROM student_user_accounts WHERE email=?');
    $account->execute([SYSTEM_ADMIN_EMAIL]);
    $existing = $account->fetchColumn();
    if ($existing !== false) {
        $pdo->rollBack();
        if (!is_system_admin((int)$existing)) {
            throw new RuntimeException('The reserved administrator email already belongs to an existing account. No changes were made.');
        }
        echo "The administrator already exists. Its password was not changed.\n";
        exit;
    }

    $password = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    $userId = insert_account('System Administrator', SYSTEM_ADMIN_EMAIL, password_hash($password, PASSWORD_DEFAULT), 'system-admin');
    $grant = $pdo->prepare('INSERT INTO club_system_administrators (user_id) VALUES (?)');
    $grant->execute([$userId]);
    $pdo->commit();

    printf("Username: %s\nEmail: %s\nPassword: %s\n", SYSTEM_ADMIN_LOGIN, SYSTEM_ADMIN_EMAIL, $password);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
}
