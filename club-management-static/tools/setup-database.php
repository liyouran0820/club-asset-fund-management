<?php
declare(strict_types=1);
require_once __DIR__.'/create-system-admin.php';

$seedPassword=getenv('CLUB_SEED_PASSWORD');
if(!$seedPassword || strlen($seedPassword)<8)throw new RuntimeException('Set CLUB_SEED_PASSWORD to a test password of at least 8 characters before running this script.');

$settings=project_database_settings();
$schema=file_get_contents(__DIR__.'/local-schema.sql');
if($schema===false)throw new RuntimeException('Cannot read local-schema.sql.');

$pdo=connect_project_database($settings, false);
$database=$settings['database'];
$pdo->exec("CREATE DATABASE IF NOT EXISTS `{$database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("USE `{$database}`");
foreach(explode(';', $schema) as $statement) {
    if(trim($statement)!=='')$pdo->exec($statement);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $adminPassword = create_system_admin($pdo);
    foreach([['AB0012','摄影社'],['AB0013','桌游社']] as $club){$q=$pdo->prepare('INSERT IGNORE INTO student_clubs(club_id,club_name) VALUES(?,?)');$q->execute($club);}
    $accounts=[['方晴','fang.qing@example.test',$seedPassword,'fang-qing',['AB0012'=>'member','AB0013'=>'member']],['林悦','lin.yue@example.test',$seedPassword,'lin-yue',['AB0012'=>'leader','AB0013'=>'member']],['陈安','chen.an@example.test',$seedPassword,'chen-an',['AB0012'=>'inventory','AB0013'=>'inventory']],['周宁','zhou.ning@example.test',$seedPassword,'zhou-ning',['AB0012'=>'finance']],['许航','xu.hang@example.test',$seedPassword,'xu-hang',['AB0013'=>'leader']]];
    foreach($accounts as [$name,$email,$password,$slug,$roles]) {
        $q=$pdo->prepare('INSERT IGNORE INTO student_user_accounts(full_name,email,password_hash,app_slug) VALUES(?,?,?,?)');$q->execute([$name,$email,password_hash($password,PASSWORD_DEFAULT),$slug]);
        $q=$pdo->prepare('SELECT user_id FROM student_user_accounts WHERE email=?');$q->execute([$email]);$id=$q->fetchColumn();
        foreach($roles as $clubId=>$role){$q=$pdo->prepare('INSERT IGNORE INTO student_club_memberships(user_id,club_id,role) VALUES(?,?,?)');$q->execute([$id,$clubId,$role]);}
    }
    $pdo->commit();
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $error;
}
echo "Account database initialized: 5 sample accounts, 2 clubs, 8 memberships.\n";
print_system_admin_setup($adminPassword);
