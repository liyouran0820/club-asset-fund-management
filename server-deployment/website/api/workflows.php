<?php
declare(strict_types=1);
require_once __DIR__.'/http.php';begin_api_response();
require_once __DIR__.'/bootstrap.php';require_once __DIR__.'/workflow-store.php';require_once __DIR__.'/workflow-legacy.php';
try{
 $method=$_SERVER['REQUEST_METHOD'];
 start_session();$csrf=$_SESSION['csrf'];session_write_close();
 $user=current_user();wf_need($user!==null,'Please sign in.',401);
 wf_need(isset(database_columns()['club_business_documents'],database_columns()['club_notification_states']),'Initialize this database with server-deployment/database/schema.sql before using business documents.',503);
 wf_need(isset(database_columns()['inventory_borrowing_and_issuance_request_items']['return_inspection_notes']),'Run migration 20261127-return-fields.sql before using updated workflows.',503);
 wf_need(isset(database_columns()['club_business_integrity_version']['revision']),'Apply the business integrity migration before using updated workflows.',503);
 $action=$_GET['action']??'list';$input=[];$includeInvoices=($_GET['view']??null)!=='compact';
 $includePurchaseProgress=($_GET['purchase_progress']??null)==='1';
 if($method==='POST'){wf_need(str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'),'JSON request required.',415);wf_need(hash_equals($csrf,$_SERVER['HTTP_X_CSRF_TOKEN']??''),'Refresh the page and retry.',403);$raw=file_get_contents('php://input');wf_need(strlen($raw)<=12000000,'Request exceeds upload size.',413);$input=json_decode($raw,true,512,JSON_THROW_ON_ERROR);wf_need(is_array($input),'Invalid request.',422);}
 $club=$method==='GET'?($_GET['club']??''):($input['club']??'');wf_need(is_string($club)&&(bool)preg_match('/\A[A-Z]{2}[0-9]{4}\z/',$club),'Invalid club reference.',422);$ctx=wf_context($user,$club);
 if($method==='GET'&&$action==='list'){wf_backfill($ctx);send_api_json(wf_list($ctx,$includeInvoices,$includePurchaseProgress)+['ok'=>true],200);}
 wf_need($method==='POST','Method not allowed.',405);
 if($action==='inbox'){
  $state=$input['state']??null;wf_need(is_array($state)&&is_array($state['messages']??null)&&is_array($state['states']??null),'Invalid inbox state.',422);$state['messages']=array_slice($state['messages'],-60);$json=json_encode($state,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);wf_need(strlen($json)<=150000,'Inbox state too large.',422);
  wf_query('INSERT INTO club_notification_states(user_id,club_id,state_json) VALUES(?,?,?) ON DUPLICATE KEY UPDATE state_json=VALUES(state_json),updated_at=NOW()',[$ctx['uid'],$club,$json]);send_api_json(['ok'=>true],200);
 }
 wf_need($action==='commit','Unknown action.',404);$changes=$input['changes']??null;wf_need(is_array($changes)&&count($changes)<=50,'Invalid change batch.',422);$ids=[];
 $receiptSubmit=($_GET['receipt_submit']??null)==='1';
 if($receiptSubmit)wf_need(count($changes)>0,'Select purchase lines to receive.',422);
 foreach($changes as $change){
  wf_need(is_array($change)&&is_array($change['document']??null),'Invalid document change.',422);
  $document=$change['document'];$id=wf_id($document);wf_need(!isset($ids[$id]),'Duplicate document in change batch.',422);$ids[$id]=true;
  if($receiptSubmit)wf_need(($document['type']??null)==='receipt'&&($document['fullOrder']??false)===true&&
   !empty($document['selectedLineIndexes'])&&is_array($document['receiptLines']??null)&&!empty($document['receiptLines'])&&
   !isset($change['expected_revision']),'Invalid receipt submission.',422);
 }
 $priority=function(array $change): int {$r=$change['document'];return match($r['type']??''){'purchase-request'=>1,'borrow','issue'=>($r['document']??'')==='application'?2:9,'purchase'=>3,'receipt'=>4,'repair'=>isset($change['expected_revision'])?6:5,'damage'=>isset($change['expected_revision'])?7:4,'reimburse'=>10,'fund'=>11,'sale'=>12,default=>99};};usort($changes,fn($a,$b)=>$priority($a)<=>$priority($b));
 db()->beginTransaction();wf_query('SELECT club_id FROM student_clubs WHERE club_id=? FOR UPDATE',[$club]);
 $currentRole=wf_query('SELECT member_role FROM student_club_memberships WHERE member_id=? AND user_id=? AND club_id=? FOR UPDATE',[$ctx['member_id'],$ctx['uid'],$club])->fetchColumn();
 wf_need($currentRole!==false,'A current club membership is required.',403);
 $ctx['role']=club_role($currentRole);$before=[];$after=[];
 if($receiptSubmit)wf_need($ctx['role']==='inventory');
 foreach($changes as $change){$r=$change['document'];$id=$r['id'];$old=wf_get($id,true);
  if($old&&$receiptSubmit){
   wf_need(wf_own($old,$ctx)&&$old['type']==='receipt'&&!empty($old['fullOrder'])&&
    $old['order']===($r['order']??null)&&$old['receiptLines']===$r['receiptLines']&&
    ($old['selectedLineIndexes']??null)===$r['selectedLineIndexes']&&
    wf_row($old,'入库位置')===wf_row($r,'入库位置'),'Receipt reference has already been used.',409);
   $after[$id]=$old;
  }elseif($old){wf_need(wf_visible($old,$ctx));wf_need(isset($change['expected_revision'])&&(int)$change['expected_revision']===$old['_revision'],'Document changed in another session. Refresh and retry.',409);$before[$id]=$old;$after[$id]=wf_update($r,$old,$ctx);}
  else {wf_need(!isset($change['expected_revision']),'Document no longer exists.',409);$after[$id]=wf_create($r,$ctx,$changes);}
 }
 if($receiptSubmit){
  $progress=wf_purchase_progress($club,array_values(array_unique(array_column($after,'_entityId'))));
  $receipts=[];foreach($after as $receipt){unset($receipt['_events']);$receipts[]=$receipt;}
  db()->commit();send_api_json(['ok'=>true,'receipts'=>$receipts,'purchaseProgress'=>$progress],200);
 }
 wf_validate_batch($before,$after);foreach($after as $r)if($r['type']==='damage')wf_sync_damage_loans($r,$ctx);db()->commit();send_api_json(wf_list($ctx,$includeInvoices,$includePurchaseProgress)+['ok'=>true],200);
}catch(WorkflowError $error){if(isset($user)&&db()->inTransaction())db()->rollBack();send_api_json(['error'=>$error->getMessage()],$error->httpStatus);}
catch(JsonException){if(isset($user)&&db()->inTransaction())db()->rollBack();send_api_json(['error'=>'Invalid JSON payload.'],400);}
catch(PDOException $error){
 if(isset($ctx)&&db()->inTransaction())db()->rollBack();
 $constraint=$error->errorInfo[2]??'';
 if($error->getCode()==='45000')send_api_json(['error'=>$constraint],409);
 if(str_contains($constraint,'uq_loan_occupying_asset'))send_api_json(['error'=>'This asset is already checked out. Refresh and choose an available asset.'],409);
 if(str_contains($constraint,'uq_fund_reimbursement'))send_api_json(['error'=>'Payment is already recorded.'],409);
 if(in_array((int)($error->errorInfo[1]??0),[1205,1213],true))send_api_json(['error'=>'Another operation updated the same records. Refresh and retry.'],409);
 error_log('Club workflows: '.$error->getMessage());send_api_json(['error'=>'The business service could not complete this request.'],503);
}
catch(Throwable $error){try{if(db()->inTransaction())db()->rollBack();}catch(Throwable){}error_log('Club workflows: '.$error->getMessage());send_api_json(['error'=>'The business service could not complete this request.'],503);}
