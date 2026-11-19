<?php
declare(strict_types=1);
$seedPassword=getenv('CLUB_SEED_PASSWORD');
if(!$seedPassword || strlen($seedPassword)<8)throw new RuntimeException('Set CLUB_SEED_PASSWORD to a test password of at least 8 characters before running this script.');
$pdo=new PDO('mysql:host=127.0.0.1;charset=utf8mb4',getenv('CLUB_DB_USER') ?: 'root',getenv('CLUB_DB_PASSWORD') ?: '',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$pdo->exec('CREATE DATABASE IF NOT EXISTS club_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$pdo->exec('USE club_management');
$pdo->exec('CREATE TABLE IF NOT EXISTS student_user_accounts(user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,full_name VARCHAR(80) NOT NULL,email VARCHAR(190) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,app_slug VARCHAR(64) NOT NULL UNIQUE,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
$pdo->exec('CREATE TABLE IF NOT EXISTS student_clubs(club_id CHAR(6) PRIMARY KEY,club_name VARCHAR(100) NOT NULL) ENGINE=InnoDB');
$pdo->exec("CREATE TABLE IF NOT EXISTS student_club_memberships(membership_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,club_id CHAR(6) NOT NULL,role ENUM('member','leader','inventory','finance') NOT NULL,joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY member_club(user_id,club_id),FOREIGN KEY(user_id) REFERENCES student_user_accounts(user_id),FOREIGN KEY(club_id) REFERENCES student_clubs(club_id)) ENGINE=InnoDB");
$pdo->beginTransaction();
foreach([['AB0012','摄影社'],['AB0013','桌游社']] as $club){$q=$pdo->prepare('INSERT IGNORE INTO student_clubs(club_id,club_name) VALUES(?,?)');$q->execute($club);}
$accounts=[['方晴','fang.qing@example.test',$seedPassword,'fang-qing',['AB0012'=>'member','AB0013'=>'member']],['林悦','lin.yue@example.test',$seedPassword,'lin-yue',['AB0012'=>'leader','AB0013'=>'member']],['陈安','chen.an@example.test',$seedPassword,'chen-an',['AB0012'=>'inventory','AB0013'=>'inventory']],['周宁','zhou.ning@example.test',$seedPassword,'zhou-ning',['AB0012'=>'finance']],['许航','xu.hang@example.test',$seedPassword,'xu-hang',['AB0013'=>'leader']]];
foreach($accounts as [$name,$email,$password,$slug,$roles]) {
    $q=$pdo->prepare('INSERT IGNORE INTO student_user_accounts(full_name,email,password_hash,app_slug) VALUES(?,?,?,?)');$q->execute([$name,$email,password_hash($password,PASSWORD_DEFAULT),$slug]);
    $q=$pdo->prepare('SELECT user_id FROM student_user_accounts WHERE email=?');$q->execute([$email]);$id=$q->fetchColumn();
    foreach($roles as $clubId=>$role){$q=$pdo->prepare('INSERT IGNORE INTO student_club_memberships(user_id,club_id,role) VALUES(?,?,?)');$q->execute([$id,$clubId,$role]);}
}
$pdo->commit();echo "Account database initialized: 5 sample accounts, 2 clubs, 8 memberships.\n";
