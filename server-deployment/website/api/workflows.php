<?php
declare(strict_types=1);
require_once __DIR__.'/http.php';begin_api_response();
require_once __DIR__.'/bootstrap.php';require_once __DIR__.'/workflow-store.php';require_once __DIR__.'/workflow-legacy.php';
try{
 start_session();$user=current_user();wf_need($user!==null,'Please sign in.',401);
 wf_need(isset(database_columns()['club_business_documents'],database_columns()['club_notification_states']),'Initialize this database with server-deployment/database/schema.sql before using business documents.',503);
 wf_need(isset(database_columns()['inventory_borrowing_and_issuance_request_items']['return_inspection_notes']),'Run migration 20261127-return-fields.sql before using updated workflows.',503);
 $method=$_SERVER['REQUEST_METHOD'];$action=$_GET['action']??'list';$input=[];
 if($method==='POST'){wf_need(str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'),'JSON request required.',415);wf_need(hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''),'Refresh the page and retry.',403);$raw=file_get_contents('php://input');wf_need(strlen($raw)<=12000000,'Request exceeds upload size.',413);$input=json_decode($raw,true,512,JSON_THROW_ON_ERROR);wf_need(is_array($input),'Invalid request.',422);}
 $club=$method==='GET'?($_GET['club']??''):($input['club']??'');wf_need(is_string($club)&&(bool)preg_match('/\A[A-Z]{2}[0-9]{4}\z/',$club),'Invalid club reference.',422);$ctx=wf_context($user,$club);
 if($method==='GET'&&$action==='list'){wf_backfill($ctx);send_api_json(wf_list($ctx)+['ok'=>true],200);}
 wf_need($method==='POST','Method not allowed.',405);
 if($action==='inbox'){
  $state=$input['state']??null;wf_need(is_array($state)&&is_array($state['messages']??null)&&is_array($state['states']??null),'Invalid inbox state.',422);$state['messages']=array_slice($state['messages'],-60);$json=json_encode($state,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);wf_need(strlen($json)<=150000,'Inbox state too large.',422);
  wf_query('INSERT INTO club_notification_states(user_id,club_id,state_json) VALUES(?,?,?) ON DUPLICATE KEY UPDATE state_json=VALUES(state_json),updated_at=NOW()',[$ctx['uid'],$club,$json]);send_api_json(['ok'=>true],200);
 }
 wf_need($action==='commit','Unknown action.',404);$changes=$input['changes']??null;wf_need(is_array($changes)&&count($changes)<=50,'Invalid change batch.',422);$ids=[];
 foreach($changes as $change){wf_need(is_array($change)&&is_array($change['document']??null),'Invalid document change.',422);$id=wf_id($change['document']);wf_need(!isset($ids[$id]),'Duplicate document in change batch.',422);$ids[$id]=true;}
 $priority=function(array $change): int {$r=$change['document'];return match($r['type']??''){'purchase-request'=>1,'borrow','issue'=>($r['document']??'')==='application'?2:9,'purchase'=>3,'receipt'=>4,'repair'=>isset($change['expected_revision'])?6:5,'damage'=>isset($change['expected_revision'])?7:4,'reimburse'=>10,'fund'=>11,'sale'=>12,default=>99};};usort($changes,fn($a,$b)=>$priority($a)<=>$priority($b));
 db()->beginTransaction();wf_query('SELECT club_id FROM student_clubs WHERE club_id=? FOR UPDATE',[$club]);$before=[];$after=[];
 foreach($changes as $change){$r=$change['document'];$id=$r['id'];$old=wf_get($id,true);if($old){wf_need(wf_visible($old,$ctx));wf_need(isset($change['expected_revision'])&&(int)$change['expected_revision']===$old['_revision'],'Document changed in another session. Refresh and retry.',409);$before[$id]=$old;$after[$id]=wf_update($r,$old,$ctx);}
  else {wf_need(!isset($change['expected_revision']),'Document no longer exists.',409);$after[$id]=wf_create($r,$ctx,$changes);}
 }
 wf_validate_batch($before,$after,$ctx);foreach($after as $r)if($r['type']==='damage')wf_sync_damage_loans($r,$ctx);db()->commit();send_api_json(wf_list($ctx)+['ok'=>true],200);
}catch(WorkflowError $error){if(isset($user)&&db()->inTransaction())db()->rollBack();send_api_json(['error'=>$error->getMessage()],$error->httpStatus);}
catch(JsonException){if(isset($user)&&db()->inTransaction())db()->rollBack();send_api_json(['error'=>'Invalid JSON payload.'],400);}
catch(Throwable $error){try{if(db()->inTransaction())db()->rollBack();}catch(Throwable){}error_log('Club workflows: '.$error->getMessage());send_api_json(['error'=>'The business service could not complete this request.'],503);}
