<?php
if(PHP_SAPI!=='cli')exit('Command line only');
$config=__DIR__.'/website/api/config.local.php';
if(!is_file($config)){
 if(!copy(__DIR__.'/website/api/config.example.php',$config))exit("Cannot create local configuration. Copy config.example.php to config.local.php manually.\n");
 echo "Created website/api/config.local.php with local defaults. Edit it first if your MySQL password or port differs.\n";
}
$settings=require $config;
if(!in_array($settings['host'],['127.0.0.1','localhost'],true)||$settings['database']!=='club_partner_test_20261126')exit("Only the designated local partner test database is allowed.\n");
try{
 $pdo=new PDO('mysql:host='.$settings['host'].';port='.$settings['port'].';charset=utf8mb4',$settings['username'],$settings['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
 $exists=$pdo->query("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='club_partner_test_20261126'")->fetchColumn();
 if($exists)exit("Database already exists. Nothing was overwritten. Use your existing database, or make a backup before importing a fresh snapshot manually.\n");
 $pdo->exec('CREATE DATABASE club_partner_test_20261126 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$pdo->exec('USE club_partner_test_20261126');
 $pdo->exec(file_get_contents(__DIR__.'/database/snapshot.sql'));
 echo "Import completed. Tables: ".$pdo->query('SHOW TABLES')->rowCount()."\n";
}catch(Throwable $error){fwrite(STDERR,"Import failed: ".$error->getMessage()."\n");exit(1);}
