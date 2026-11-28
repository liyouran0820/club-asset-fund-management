<?php
declare(strict_types=1);

// CLI only: use the same database configuration as the website.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once __DIR__.'/../website/api/database.php';

try {
    $checkOnly = ($argv[1] ?? '') === '--check';
    if (count($argv) > ($checkOnly ? 2 : 1)) {
        throw new RuntimeException('Usage: php server-deployment/tools/seed-test-data.php [--check]');
    }
    $path = __DIR__.'/../../database/'.($checkOnly ? 'test-data-checks.sql' : 'test-data.sql');
    $source = file_get_contents($path);
    if ($source === false) throw new RuntimeException('Cannot read '.$path);
    $sql = preg_replace('/^--[^\r\n]*(?:\R|$)/m', '', $source);
    // This parser is limited to these generated fixtures/checks: no routines or delimiters.
    $statements = array_values(array_filter(array_map('trim', preg_split('/;\s*(?:\R|\z)/', $sql))));
    $settings = project_database_settings();
    $pdo = connect_project_database($settings);

    if ($checkOnly) {
        $failed = false;
        foreach ($statements as $statement) {
            foreach ($pdo->query($statement) as $row) {
                if (isset($row['failures'])) {
                    printf("%s %s (%d)\n", $row['failures'] == 0 ? 'PASS' : 'FAIL', $row['check_name'], $row['failures']);
                    $failed = $failed || $row['failures'] != 0;
                } else {
                    echo json_encode($row, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR).PHP_EOL;
                }
            }
        }
        exit($failed ? 1 : 0);
    }

    preg_match_all('/INSERT INTO `([a-z_]+)`/', $sql, $matches);
    // The administrator table reuses schema.sql's admin; fixtures populate the other 16 tables.
    $tables = array_unique([...$matches[1], 'club_system_administrators']);
    if (count($tables) !== 17) throw new RuntimeException('The fixture must cover exactly 17 tables.');
    $columns = $pdo->query("SHOW COLUMNS FROM student_club_memberships LIKE 'member_role'")->fetch();
    if (!$columns) throw new RuntimeException('This is the old demo schema. Create a fresh test database using server-deployment/database/schema.sql.');
    $hasAdmin = $pdo->query("SELECT 1 FROM club_system_administrators a JOIN student_user_accounts u ON u.user_id=a.user_id WHERE u.email='admin@email.com'")->fetchColumn();
    if (!$hasAdmin) throw new RuntimeException('Create the original administrator first using schema.sql or php server-deployment/tools/create-system-admin.php.');

    // Refuse a populated database. Never reset passwords, delete data, or grant an existing user privileges.
    // The random administrator created by schema.sql is the only allowed pre-existing account.
    foreach ($tables as $table) {
        $where = match ($table) {
            'student_user_accounts' => " WHERE email <> 'admin@email.com'",
            'club_system_administrators' => " WHERE user_id NOT IN (SELECT user_id FROM student_user_accounts WHERE email='admin@email.com')",
            default => '',
        };
        if ((int)$pdo->query("SELECT COUNT(*) FROM `{$table}`{$where}")->fetchColumn() !== 0) {
            throw new RuntimeException("{$table} already contains data. Select a fresh TEST database; nothing was imported.");
        }
    }
    $pdo->beginTransaction();
    foreach ($statements as $statement) {
        if (in_array(strtoupper($statement), ['START TRANSACTION', 'COMMIT'], true)) continue;
        $pdo->exec($statement);
    }
    $pdo->commit();
    printf("Imported 229 fixture rows into %s (17 tables covered; existing administrator reused).\n", $settings['database']);
    echo "Administrator login: admin (use its original password).\n";
    echo "All fixture account passwords: ClubTest2026!\n";
    echo "Existing admin@email.com credentials were not changed.\n";
    echo "Run php server-deployment/tools/seed-test-data.php --check for consistency checks.\n";
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
}
