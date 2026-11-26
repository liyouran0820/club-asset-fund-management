<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/bootstrap.php';
$settings=project_database_settings();
if($settings['host']!=='127.0.0.1' || !str_starts_with($settings['database'],'club_frontend_test_'))throw new RuntimeException('Demo seed is restricted to a local club_frontend_test_* database.');
$pdo=db();$profiles=json_decode(file_get_contents(__DIR__.'/../assets/showcase/clubs.json'),true,512,JSON_THROW_ON_ERROR);
$pdo->beginTransaction();
foreach($profiles as $p){
 $q=$pdo->prepare('INSERT IGNORE INTO student_clubs(club_id,club_name) VALUES(?,?)');$q->execute([$p['id'],$p['name']]);
 // A known test president makes all seven new clubs reviewable in the demo.
 if((int)substr($p['id'],2)>=15){$q=$pdo->prepare("INSERT IGNORE INTO student_club_memberships(user_id,club_id,member_role,joined_on) SELECT user_id,?,'president',CURRENT_DATE FROM student_user_accounts WHERE email='lin.yue@example.test'");$q->execute([$p['id']]);}
}
$pdo->commit();echo "10 club profiles seeded. Seven new clubs use Lin Yue as demo president.\n";
