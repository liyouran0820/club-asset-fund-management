<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/website/api/database.php';
try{
 $settings=project_database_settings();$pdo=connect_project_database($settings);
 $tables=$pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
 $required=['student_user_accounts','student_clubs','student_club_memberships','club_system_administrators','inventory_item_types','club_inventory_units','club_purchase_requests','purchase_orders','purchase_order_items','purchase_reimbursement_requests','reimbursement_invoices','inventory_borrowing_and_issuance_requests','inventory_borrowing_and_issuance_request_items','inventory_damage_and_loss_reports','inventory_repair_work_orders','inventory_unit_sale_records','club_fund_transactions','club_join_applications','club_business_documents','club_notification_states'];
 $missing=array_values(array_diff($required,$tables));echo 'Connected database: '.$pdo->query('SELECT DATABASE()')->fetchColumn().PHP_EOL;
 if($missing){fwrite(STDERR,'Missing tables: '.implode(', ',$missing).PHP_EOL);exit(1);}
 echo 'Required tables present: 20'.PHP_EOL;
 if(!in_array('club_business_integrity_version',$tables,true)){
  fwrite(STDERR,'Apply database/migrations/20261129-business-integrity.sql before using website workflows.'.PHP_EOL);exit(1);
 }
 echo 'Business integrity migration: '.$pdo->query('SELECT revision FROM club_business_integrity_version')->fetchColumn().PHP_EOL;
 echo 'Clubs: '.$pdo->query('SELECT COUNT(*) FROM student_clubs')->fetchColumn().PHP_EOL;
 echo 'Read-only connection check passed. No data was changed.'.PHP_EOL;
}catch(Throwable $error){fwrite(STDERR,'Connection check failed. Verify api/config.php or CLUB_DB_* variables, MySQL service, permissions and server logs.'.PHP_EOL);exit(1);}
