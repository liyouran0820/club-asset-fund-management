<?php
declare(strict_types=1);

final class WorkflowError extends RuntimeException { public function __construct(string $message, public int $httpStatus=422){parent::__construct($message);} }
function wf_fail(string $message,int $status=422): never {throw new WorkflowError($message,$status);}
function wf_need(bool $ok,string $message='Permission denied.',int $status=403): void {if(!$ok)wf_fail($message,$status);}
function wf_query(string $sql,array $values=[]): PDOStatement {$q=db()->prepare($sql);$q->execute($values);return $q;}
function wf_one(string $sql,array $values=[]): ?array {return wf_query($sql,$values)->fetch() ?: null;}
function wf_row(array $r,string $key,mixed $fallback=''): mixed {foreach(($r['rows']??[]) as $row)if(is_array($row)&&($row[0]??null)===$key)return $row[1]??$fallback;return $fallback;}
function wf_text(mixed $value,int $max=4000,bool $required=true): string {wf_need(is_string($value),'Invalid text value.',422);$value=trim($value);wf_need((!$required||$value!=='')&&preg_match_all('/./us',$value)<=$max,'Missing or overly long text.',422);return $value;}
function wf_money(mixed $value): string {$value=(string)$value;wf_need((bool)preg_match('/\A\d{1,10}(?:\.\d{1,2})?\z/',$value),'Invalid monetary amount.',422);return number_format((float)$value,2,'.','');}
function wf_date(mixed $value): string {$value=wf_text($value,10);$date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);wf_need($date&&$date->format('Y-m-d')===$value,'Invalid calendar date.',422);return $value;}
function wf_time(mixed $value): string {$value=wf_text($value,40);try{$d=new DateTimeImmutable(str_replace('T',' ',$value));}catch(Throwable){wf_fail('Invalid date and time.');}return $d->format('Y-m-d H:i:s');}
function wf_planned_return(mixed $value,mixed $start=null): string {
 $value=str_replace('T',' ',wf_text($value,19));
 $error=$start===null?'请选择整点或半点作为计划归还时间。':'请选择归还时段。';
 wf_need((bool)preg_match('/\A[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:(?:00|30)(?::00)?\z/',$value),$error,422);
 $format=strlen($value)===16?'Y-m-d H:i':'Y-m-d H:i:s';
 $date=DateTimeImmutable::createFromFormat('!'.$format,$value);
 wf_need($date!==false && $date->format($format)===$value,$error,422);
 if($start!==null){
  $starts=['12:00'=>'08:00','17:00'=>'12:00','22:00'=>'17:00'];
  wf_need($start===($starts[$date->format('H:i')]??null),$error,422);
 }
 wf_need($date>new DateTimeImmutable(),$start===null?'计划归还时间必须晚于当前时间。':'所选归还时段已结束，请重新选择。',422);
 return $date->format('Y-m-d H:i:s');
}
function wf_id(array $record): string {$id=wf_text($record['id']??'',80);wf_need((bool)preg_match('/\A[A-Z0-9][A-Z0-9-]{1,79}\z/',$id),'Invalid document reference.',422);return $id;}
function wf_actor(int $userId,string $club): array {$user=wf_one('SELECT user_id,full_name FROM student_user_accounts WHERE user_id=?',[$userId]);$member=club_membership($userId,$club);wf_need($user!==null&&$member!==null,'A current club membership is required.',403);return ['user'=>$user,'membership'=>$member];}
function wf_context(array $user,string $club): array {$actor=wf_actor((int)$user['user_id'],$club);return ['user'=>$user,'club'=>$club,'club_name'=>wf_query('SELECT club_name FROM student_clubs WHERE club_id=?',[$club])->fetchColumn(),'membership'=>$actor['membership'],'role'=>$actor['membership']['role'],'member_id'=>(int)$actor['membership']['membership_id'],'uid'=>(int)$user['user_id']];}
function wf_invoice_data_uri(string $bytes): ?string {
 if($bytes==='')return null;
 $mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
 if(in_array($mime,['image/png','image/jpeg','image/webp'],true))return 'data:'.$mime.';base64,'.base64_encode($bytes);
 $svgMimes=['image/svg+xml','image/svg','text/plain','text/xml','application/xml'];
 if(in_array($mime,$svgMimes,true)
  && preg_match('/\A(?:\xEF\xBB\xBF)?\s*(?:<\?xml[^>]*>\s*)?<svg(?=[\s>])/i',$bytes)
  && stripos($bytes,'</svg>')!==false
  && !preg_match('/<\s*(?:script|foreignObject|iframe|object|embed)\b|\bon[a-z]+\s*=|(?:javascript|vbscript):|data\s*:\s*text\/html/i',$bytes)){
  return 'data:image/svg+xml;base64,'.base64_encode($bytes);
 }
 return null;
}
function wf_document_from_row(array $row): array {
 $r=json_decode($row['payload'],true,512,JSON_THROW_ON_ERROR);
 $r['_revision']=(int)$row['revision'];$r['_entityId']=(int)$row['entity_id'];$r['_entityKind']=$row['entity_kind'];
 $r['_clubId']=$row['club_id'];$r['_ownerClubId']=$row['owner_club_id'];
 return $r;
}
function wf_get(string $id,bool $lock=false): ?array {
 $row=wf_one('SELECT * FROM club_business_documents WHERE document_id=?'.($lock?' FOR UPDATE':''),[$id]);
 return $row===null?null:wf_document_from_row($row);
}
function wf_required(string $id): array {$r=wf_get($id,true);wf_need($r!==null,'The referenced document does not exist.',404);return $r;}
function wf_status(array $r): string {return $r['status']??(in_array($r['type'],['borrow','issue','purchase-request'],true)?'待审批':($r['type']==='reimburse'?'待审核':'已登记'));}
function wf_own(array $r,array $ctx): bool {return (string)($r['actorId']??'')===(string)$ctx['uid']&&($r['_clubId']??$ctx['club'])===$ctx['club'];}
function wf_visible(array $r,array $ctx): bool {
 $own=wf_own($r,$ctx);$same=($r['_clubId']??'')===$ctx['club'];$owner=($r['_ownerClubId']??'')===$ctx['club'];$role=$ctx['role'];
 if($r['type']==='repair')return $owner&&$role==='inventory';
 if($r['type']==='fund')return $same&&in_array($role,['leader','finance'],true);
 if($r['type']==='damage')return ($owner&&in_array($role,['leader','inventory'],true))||$own||(!empty($r['loanId'])&&wf_own(wf_get($r['loanId'])??[],$ctx));
 if(in_array($r['type'],['borrow','issue'],true))return ($r['document']??'')==='application'?($own||($owner&&$role==='leader')):($own||($owner&&$role==='inventory'));
 return $same&&($own||$role==='leader'||($role==='inventory'&&in_array($r['type'],['purchase','receipt','sale'],true))||($role==='finance'&&in_array($r['type'],['purchase','reimburse'],true)));
}
function wf_store(array $r,string $kind,int $entity,array $ctx,?array $old=null): array {
 $r['status']=wf_status($r);$r['updatedAtIso']=date(DATE_ATOM);$r['updatedByActor']=$ctx['user']['full_name'];$r['updatedByActorId']=(string)$ctx['uid'];$r['updatedByClub']=$ctx['club_name'];
 $submissionKeys=$old['_submissionKeys']??[];
 if(isset($ctx['submission_key']))$submissionKeys[]=$ctx['submission_key'];
 if($submissionKeys)$r['_submissionKeys']=array_slice($submissionKeys,-16);
 else unset($r['_submissionKeys']);
 $events=$old['_events']??[];
 $changes=[];
 if(($r['document']??null)==='execution'&&isset($old['loanItems'])&&$old['status']!=='待发放'){
  foreach($r['loanItems'] as $index=>$line){
   if($old['loanItems'][$index]['status']!==$line['status'])$changes[]=$line;
  }
 }elseif(!$old||wf_status($old)!==$r['status']){
  $changes[]=$r;
 }
 if($changes){
  $targets=[['actor'=>$r['actor'],'actorId'=>(string)$r['actorId'],'club'=>$r['reporterClub']??$r['club']]];
  if($r['type']==='damage'&&!empty($r['loanId'])){$loan=wf_get($r['loanId']);if($loan)$targets[]=['actor'=>$loan['actor'],'actorId'=>(string)$loan['actorId'],'club'=>$loan['club']];}
  foreach($changes as $change)$events[]=['id'=>bin2hex(random_bytes(16)),'recordId'=>$r['id'],'type'=>$r['type'],'document'=>$r['document']??null,'status'=>$change['status'],'asset'=>$change['asset']??null,'damageId'=>$change['damageId']??null,'by'=>$ctx['user']['full_name'],'byId'=>(string)$ctx['uid'],'byClub'=>$ctx['club_name'],'targets'=>$targets,'at'=>$r['updatedAtIso']];
 }
 $r['_events']=array_slice($events,-100);$r['_entityId']=$entity;$r['_entityKind']=$kind;$r['_revision']=($old['_revision']??0)+1;
 $payload=$r;unset($payload['_revision'],$payload['_entityId'],$payload['_entityKind'],$payload['images']);
 if($old){$q=wf_query('UPDATE club_business_documents SET document_status=?,payload=?,revision=revision+1,updated_at=NOW() WHERE document_id=? AND revision=?',[$r['status'],json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$r['id'],$old['_revision']]);wf_need($q->rowCount()===1,'Document changed. Refresh and retry.',409);}
 else wf_query('INSERT INTO club_business_documents(document_id,club_id,owner_club_id,actor_user_id,document_type,document_status,entity_kind,entity_id,payload) VALUES(?,?,?,?,?,?,?,?,?)',[$r['id'],$r['_clubId'],$r['_ownerClubId'],(int)$r['actorId'],$r['type'],$r['status'],$kind,$entity,json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
 if(isset($ctx['written_documents']))$ctx['written_documents'][$r['id']]=true;
 return $r;
}
function wf_asset(string $id): array {$asset=wf_one('SELECT a.*,t.item_name,t.consumption_type,c.club_name FROM club_inventory_units a JOIN inventory_item_types t ON t.item_type_id=a.item_type_id JOIN student_clubs c ON c.club_id=a.club_id WHERE a.asset_id=? FOR UPDATE',[$id]);wf_need($asset!==null,'Asset not found.',404);return $asset;}
function wf_free(array $asset,?int $except=null): void {
 wf_need(in_array($asset['status'],['available','available_for_issue'],true),'This item is not available.',409);
 $sql="SELECT ri.loan_item_id FROM inventory_borrowing_and_issuance_request_items ri JOIN inventory_borrowing_and_issuance_requests rq ON rq.loan_request_id=ri.loan_request_id WHERE ri.asset_id=? AND rq.approval_status IN ('pending','approved') AND ri.issued_at IS NULL AND ri.returned_at IS NULL";$values=[$asset['asset_id']];if($except!==null){$sql.=' AND rq.loan_request_id<>?';$values[]=$except;}
 wf_need(!wf_query($sql.' LIMIT 1 FOR UPDATE',$values)->fetchColumn(),'This item is reserved by another application.',409);
 wf_need(!wf_query("SELECT damage_report_id FROM inventory_damage_and_loss_reports WHERE asset_id=? AND status IN ('pending','under_repair') LIMIT 1 FOR UPDATE",[$asset['asset_id']])->fetchColumn(),'This item has an unresolved damage report.',409);
}
function wf_loan_assets(array $record): array {
 $lines=$record['loanItems']??null;
 if($lines===null)return [wf_text($record['asset']??wf_row($record,'资产编号'),12)];
 wf_need(is_array($lines)&&array_is_list($lines)&&count($lines)>=1&&count($lines)<=50,'Select 1 to 50 items for this request.',422);
 $ids=[];
 foreach($lines as $line){
  $id=is_array($line)?($line['asset']??null):null;
  wf_need(is_string($id)&&preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/',$id)===1,'Invalid asset ID.',422);
  wf_need(!isset($ids[$id]),'The same asset cannot be added twice.',422);
  $ids[$id]=true;
 }
 $assets=array_keys($ids);
 sort($assets,SORT_STRING);
 return $assets;
}
function wf_loan_order_status(array $lines): string {
 $statuses=array_unique(array_column($lines,'status'));
 if(count($statuses)===1)return reset($statuses);
 if(in_array('待发放',$statuses,true))return '待发放';
 if(in_array('待归还验收',$statuses,true))return '待归还验收';
 if(in_array('已发放',$statuses,true)||array_filter($lines,fn($line)=>$line['status']==='已报损待确认'&&empty($line['returnedAtIso'])))return '部分归还';
 return in_array('已报损待确认',$statuses,true)?'已报损待确认':'归还已处理';
}
function wf_loan_item_view(array $order,array $line): array {
 return array_replace($order,$line,['rows'=>[]]);
}
function wf_loan_item_projection(array $item): array {
 static $fields=['asset','name','_loanItemId','status','damageId','returnedAtIso','reportedReturnCondition',
  'returnNotes','returnReportedAt','confirmedReturnCondition','returnConditionCorrect','returnVerifiedAt',
  'returnInspectionNotes','inspector','directReturn'];
 return array_intersect_key($item,array_flip($fields));
}
function wf_require_inspected_return(array $report): void {
 if(empty($report['_loanItemId']))return;
 $item=wf_one('SELECT returned_at,return_inspection_status FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id=? FOR UPDATE',[$report['_loanItemId']]);
 wf_need($item!==null&&$item['returned_at']!==null&&$item['return_inspection_status']!=='pending','Complete the return inspection before processing the damage report.',409);
}
function wf_base(array $input,array $ctx): array {
 $r=$input;foreach(array_keys($r) as $key)if(str_starts_with((string)$key,'_'))unset($r[$key]);
 $r['id']=wf_id($r);$r['type']=wf_text($r['type']??'',24);$r['actor']=$ctx['user']['full_name'];$r['actorId']=(string)$ctx['uid'];$r['club']=$ctx['club_name'];$r['_clubId']=$ctx['club'];$r['_ownerClubId']=$ctx['club'];$r['date']=date('Y/m/d H:i:s');$r['rows']=is_array($r['rows']??null)?$r['rows']:[];
 wf_need(count($r['rows'])<=200,'Too many document fields.',422);foreach($r['rows'] as $row)wf_need(is_array($row)&&count($row)===2&&is_string($row[0])&&(is_string($row[1])||is_numeric($row[1])),'Invalid document fields.',422);
 return $r;
}
function wf_create(array $input,array $ctx,array $batch): array {
 $r=wf_base($input,$ctx);$type=$r['type'];if($type==='receipt'&&!empty($r['fullOrder']))return wf_receive_full_order($r,$ctx);$member=$ctx['member_id'];$kind='';$id=0;
 if(in_array($type,['borrow','issue'],true)){
  if(($r['document']??'application')==='execution'&&!empty($r['applicationId'])){
   $app=wf_required($r['applicationId']);wf_need($app['type']===$type&&$app['status']==='已通过'&&$app['_ownerClubId']===$ctx['club']&&$ctx['role']==='leader');
   wf_need(!wf_find_entity('inventory_borrowing_and_issuance_requests',$app['_entityId'],$type,'execution',$app['_loanItemId']??null),'A handover order already exists.',409);
   $r=$app;$r['id']=wf_id($input);$r['document']='execution';$r['applicationId']=$app['id'];$r['status']='待发放';$r['_events']=[];unset($r['_revision']);
   foreach($r['loanItems']??[] as $index=>$line)$r['loanItems'][$index]['status']='待发放';
   return wf_store($r,'inventory_borrowing_and_issuance_requests',$app['_entityId'],$ctx);
  }
  $assets=[];
  foreach(wf_loan_assets($r) as $assetId){
   $asset=wf_asset($assetId);
   wf_free($asset);
   wf_need($asset['consumption_type']===($type==='borrow'?'non_consumable':'consumable'),'Wrong consumption type.',422);
   wf_need($asset['status']===($type==='borrow'?'available':'available_for_issue'),'Wrong availability state for this request.',409);
   wf_need(!$assets||$assets[0]['club_id']===$asset['club_id'],'All items must belong to the same lending club.',422);
   $assets[]=$asset;
  }
  $lender=$assets[0];
  $direct=in_array($ctx['role'],['leader','inventory'],true)&&$lender['club_id']===$ctx['club'];
  wf_need(($r['document']??'application')!=='execution'||$direct,'Cross-club requests require approval by the owning club.');

  $purpose=wf_text(wf_row($r,'用途'));$planned=$type==='borrow'?wf_planned_return(wf_row($r,'计划归还时间'),$r['plannedReturnStart']??null):null;
  wf_query('INSERT INTO inventory_borrowing_and_issuance_requests(request_type,requester_member_id,lending_club_id,purpose,planned_return_at,approval_status,approver_member_id,decided_at) VALUES(?,?,?,?,?,?,?,CASE WHEN ?=1 THEN NOW() END)',[$type==='borrow'?'loan':'issue',$member,$lender['club_id'],$purpose,$planned,$direct?'approved':'pending',$direct?$member:null,(int)$direct]);$id=(int)db()->lastInsertId();
  $r['lender']=$lender['club_name'];$r['_ownerClubId']=$lender['club_id'];$r['direct']=$direct;$r['document']=$direct?'execution':'application';$r['status']=$direct?($type==='borrow'?'已发放':'已领用'):'待审批';
  $lines=[];
  foreach($assets as $asset){
   wf_query('INSERT INTO inventory_borrowing_and_issuance_request_items(loan_request_id,asset_id,issuer_member_id,issued_at,condition_at_issue) VALUES(?,?,?,CASE WHEN ?=1 THEN NOW() END,?)',[$id,$asset['asset_id'],$direct?$member:null,(int)$direct,$direct&&$type==='borrow'?'Intact':null]);
   $lines[]=['asset'=>$asset['asset_id'],'name'=>$asset['item_name'],'_loanItemId'=>(int)db()->lastInsertId(),'status'=>$r['status']];
   if($direct)wf_query('UPDATE club_inventory_units SET status=? WHERE asset_id=?',[$type==='borrow'?'on_loan':'issued',$asset['asset_id']]);
  }
  unset($r['loanItems'],$r['loanItemUpdate']);
  $r['rows']=array_values(array_filter($r['rows'],fn($row)=>!in_array($row[0],['资产编号','物品名称'],true)));
  if(count($lines)>1){
   unset($r['asset']);
   $r['loanItems']=$lines;
  }else{
   $r['asset']=$lines[0]['asset'];$r['_loanItemId']=$lines[0]['_loanItemId'];
   array_unshift($r['rows'],['资产编号',$r['asset']],['物品名称',$lines[0]['name']]);
  }
  $kind='inventory_borrowing_and_issuance_requests';
 }elseif($type==='purchase-request'){
  $items=wf_text(wf_row($r,'拟采购内容'));$purpose=wf_text(wf_row($r,'用途'));$amount=wf_money(wf_row($r,'预计金额'));
  wf_query('INSERT INTO club_purchase_requests(requester_member_id,proposed_items,purpose,estimated_amount) VALUES(?,?,?,?)',[$member,$items,$purpose,$amount]);$id=(int)db()->lastInsertId();$kind='club_purchase_requests';$r['status']='待审批';
 }elseif($type==='purchase'){
  $request=null;if($ctx['role']!=='leader'){$request=wf_required(wf_text($r['requestId']??'',80));wf_need($request['type']==='purchase-request'&&wf_own($request,$ctx)&&$request['status']==='已通过');wf_need(!wf_query('SELECT purchase_id FROM purchase_orders WHERE purchase_request_id=?',[$request['_entityId']])->fetchColumn(),'This application already has a purchase order.',409);}
  $lines=$r['lines']??[];wf_need(is_array($lines)&&count($lines)>=1&&count($lines)<=100,'Purchase lines are required.',422);
  $purchaseDate=wf_date(wf_row($r,'采购日期'));
  $sum=0;$units=0;$normalized=[];
  foreach(array_values($lines) as $index=>$line){
   wf_need(is_array($line),'Invalid purchase line.',422);
   $name=wf_text($line['name']??'',150);
   $qty=filter_var($line['units']??null,FILTER_VALIDATE_INT);
   wf_need($qty!==false&&$qty>=1&&$qty<=9999,'Purchase quantity must be an integer from 1 to 9999.',422);
   $price=wf_money($line['unitPrice']??'');
   $consumption=match($line['kind']??''){'消耗品'=>'consumable','非消耗品'=>'non_consumable',default=>wf_fail('Invalid consumption type.')};
   wf_query('INSERT INTO inventory_item_types(item_name,category,consumption_type,unit_of_measure,specification) VALUES(?,?,?,?,?)',[$name,'Purchased stock',$consumption,'piece',null]);
   $typeId=(int)db()->lastInsertId();
   if($index===0){
    wf_query('INSERT INTO purchase_orders(purchased_on,buyer_member_id,purchase_request_id,initial_item_type_id,initial_quantity,initial_unit_price) VALUES(?,?,?,?,?,?)',[$purchaseDate,$member,$request['_entityId']??null,$typeId,$qty,$price]);
    $id=(int)db()->lastInsertId();
    $lineId=(int)wf_query('SELECT purchase_line_id FROM purchase_order_items WHERE purchase_id=? AND is_initial_line=1',[$id])->fetchColumn();
   }else{
    wf_query('INSERT INTO purchase_order_items(purchase_id,item_type_id,quantity,unit_price) VALUES(?,?,?,?)',[$id,$typeId,$qty,$price]);
    $lineId=(int)db()->lastInsertId();
   }
   $total=round($qty*(float)$price,2);$sum+=$total;$units+=$qty;
   $normalized[]=['name'=>$name,'units'=>$qty,'kind'=>$line['kind'],'unitPrice'=>(float)$price,'lineTotal'=>$total,'_lineId'=>$lineId,'_typeId'=>$typeId];
  }
  $r['lines']=$normalized;$r['total']=round($sum,2);$r['units']=$units;$r['status']='已登记';$kind='purchase_orders';
 }elseif($type==='receipt'){
  wf_need($ctx['role']==='inventory');$order=wf_required(wf_text($r['order']??'',80));wf_need($order['type']==='purchase'&&$order['_clubId']===$ctx['club']);$index=filter_var($r['lineIndex']??null,FILTER_VALIDATE_INT);wf_need($index!==false&&isset($order['lines'][$index]),'Choose a valid purchase line.',422);$line=$order['lines'][$index];$qty=filter_var($r['units']??null,FILTER_VALIDATE_INT);wf_need($qty!==false&&$qty>=1&&$qty<=9999,'Invalid received quantity.',422);$lineId=(int)$line['_lineId'];
  $currentLine=wf_receipt_line($lineId,(int)$order['_entityId']);wf_need($qty<=$currentLine['quantity']-$currentLine['received_quantity'],'Received quantity exceeds the purchase line.',409);$location=wf_text(wf_row($r,'入库位置'),150);$stock=$r['stock']??[];wf_need(is_array($stock)&&count($stock)===$qty,'Received asset count does not match quantity.',422);$ids=[];$canonical=[];
  foreach($stock as $item){$assetId=wf_text($item['id']??'',12);wf_need((bool)preg_match('/\A[A-Z]{2}[0-9]{4}[A-Z]{2}[0-9]{4}\z/',$assetId)&&substr($assetId,0,6)===$ctx['club']&&!isset($ids[$assetId]),'Invalid or duplicate asset ID.',422);$ids[$assetId]=true;
   $existing=wf_one('SELECT a.*,t.specification FROM club_inventory_units a JOIN inventory_item_types t ON t.item_type_id=a.item_type_id WHERE a.asset_id=? FOR UPDATE',[$assetId]);
   $origin='Receipt import '.hash('sha256',$ctx['club'].'|'.$r['id']).'; ';
   if($existing){wf_need($existing['club_id']===$ctx['club']&&$existing['purchase_line_id']===null&&str_starts_with($existing['specification']??'',$origin),'An asset ID is already in use. Refresh inventory and retry.',409);wf_query('UPDATE club_inventory_units SET purchase_line_id=?,item_type_id=? WHERE asset_id=?',[$lineId,$line['_typeId'],$assetId]);}
   else wf_query('INSERT INTO club_inventory_units(asset_id,club_id,item_type_id,purchase_line_id,acquired_or_registered_on,storage_location,status) VALUES(?,?,?,?,CURRENT_DATE,?,?)',[$assetId,$ctx['club'],$line['_typeId'],$lineId,$location,$line['kind']==='消耗品'?'available_for_issue':'available']);
   $canonical[]=['id'=>$assetId,'club'=>$ctx['club_name'],'name'=>$line['name'],'kind'=>$line['kind'],'location'=>$location];
  }$r['stock']=$canonical;$r['databaseSynced']=true;$r['status']='已登记';$kind='purchase_order_items';$id=$lineId;
 }elseif($type==='damage'){
  $repairRequest=($r['repairRequest']??false)===true;
  wf_need($repairRequest||in_array($ctx['role'],['leader','inventory'],true),'Only the club president or asset manager can create a damage report.');
  $asset=wf_asset(wf_text($r['asset']??wf_row($r,'资产编号'),12));$active=wf_one("SELECT li.loan_item_id,li.loan_request_id FROM inventory_borrowing_and_issuance_request_items li JOIN inventory_borrowing_and_issuance_requests rq ON rq.loan_request_id=li.loan_request_id WHERE li.asset_id=? AND li.issued_at IS NOT NULL AND (li.returned_at IS NULL OR li.return_inspection_status='pending') AND rq.request_type='loan' ORDER BY li.loan_item_id DESC LIMIT 1",[$asset['asset_id']]);
  wf_need($asset['club_id']===$ctx['club'],"Only this club's assets may be reported.");
  if($repairRequest){
   wf_need($asset['consumption_type']==='non_consumable'&&$asset['status']==='available'&&$active===null,'该物品不可报修，或已有待处理记录。',409);
   wf_free($asset);
  }else{
   wf_need(!in_array($asset['status'],['written_off','sold'],true),'Archived or sold assets cannot be reported again.',409);
   wf_need(!wf_query("SELECT damage_report_id FROM inventory_damage_and_loss_reports WHERE asset_id=? AND status IN ('pending','under_repair')",[$asset['asset_id']])->fetchColumn(),'An unresolved damage report already exists.',409);
  }
  $description=wf_text(wf_row($r,$repairRequest?'故障描述':'损坏或丢失说明'));
  $reason=$repairRequest?'damage':match(wf_row($r,'问题类型')){'损坏'=>'damage','丢失'=>'loss',default=>wf_fail('Invalid damage category.')};
  if($repairRequest)$r['rows']=[['资产编号',$asset['asset_id']],['物品名称',$asset['item_name']],['故障描述',$description],['问题类型','损坏']];
  wf_query('INSERT INTO inventory_damage_and_loss_reports(asset_id,loan_item_id,reporter_member_id,reason_category,description,status,confirmer_member_id,confirmed_at) VALUES(?,?,?,?,?,?,?,?)',[$asset['asset_id'],$active['loan_item_id']??null,$member,$reason,$description,$reason==='loss'?'written_off':'pending',$reason==='loss'?$member:null,$reason==='loss'?date('Y-m-d H:i:s'):null]);$id=(int)db()->lastInsertId();
  wf_query('UPDATE club_inventory_units SET status=? WHERE asset_id=?',[$reason==='loss'?'written_off':'under_repair',$asset['asset_id']]);$r['asset']=$asset['asset_id'];$r['reporterClub']=$ctx['club_name'];$r['club']=$asset['club_name'];$r['_ownerClubId']=$asset['club_id'];$r['status']=$reason==='loss'?'已丢失':'已报损待确认';$r['_loanItemId']=$active['loan_item_id']??null;$kind='inventory_damage_and_loss_reports';
  unset($r['loanId']);if($active){$loan=wf_find_entity('inventory_borrowing_and_issuance_requests',(int)$active['loan_request_id'],'borrow','execution',(int)$active['loan_item_id']);if($loan)$r['loanId']=$loan['id'];}
 }elseif($type==='repair'){
  wf_need($ctx['role']==='inventory');$report=wf_required(wf_text($r['damageId']??'',80));wf_need($report['type']==='damage'&&$report['_ownerClubId']===$ctx['club']&&$report['status']==='已报损待确认'&&wf_row($report,'问题类型')==='损坏');
  wf_require_inspected_return($report);
  wf_need(empty($r['returnInspection']),'Confirm the damaged return first, then choose repair from the pending damage report.',422);
  wf_need(!wf_query("SELECT maintenance_order_id FROM inventory_repair_work_orders WHERE damage_report_id=? AND status IN ('pending','in_progress')",[$report['_entityId']])->fetchColumn(),'A repair order already exists.',409);
  wf_query("INSERT INTO inventory_repair_work_orders(asset_id,damage_report_id,fault_description,status,repair_result) VALUES(?,?,?,'in_progress',?)",[$report['asset'],$report['_entityId'],wf_text(wf_row($r,'故障描述')),wf_text(wf_row($r,'处理说明',''),4000,false)]);$id=(int)db()->lastInsertId();$r['asset']=$report['asset'];$r['status']='维修中';$kind='inventory_repair_work_orders';
 }elseif($type==='sale'){
  wf_need($ctx['role']==='leader');$asset=wf_asset(wf_text($r['asset']??wf_row($r,'资产编号'),12));wf_need($asset['club_id']===$ctx['club']);wf_free($asset);wf_query('INSERT INTO inventory_unit_sale_records(asset_id,sold_at,buyer_notes) VALUES(?,?,?)',[$asset['asset_id'],wf_time(wf_row($r,'出售时间')),wf_text(wf_row($r,'买方备注',''),255,false)]);$id=(int)db()->lastInsertId();wf_query("UPDATE club_inventory_units SET status='sold' WHERE asset_id=?",[$asset['asset_id']]);$r['status']='已出售';$kind='inventory_unit_sale_records';
  $amount=wf_money(wf_row($r,'售价（元）'));wf_need((float)$amount>0,'Sale price must be greater than zero.',422);$r['salePrice']=(float)$amount;
  $r=wf_store($r,$kind,$id,$ctx);$summary='物品出售：'.$asset['item_name'].' · '.$r['id'];
  wf_query('INSERT INTO club_fund_transactions(club_id,category,amount,recorded_by_user_id,summary,sale_id) VALUES(?,?,?,?,?,?)',[$ctx['club'],'sale_income',$amount,$ctx['uid'],$summary,$id]);$fundId=(int)db()->lastInsertId();
  $fund=wf_base(['id'=>'FT-'.substr($r['id'],0,48).'-SA'.$id,'type'=>'fund','saleId'=>$r['id'],'status'=>'已登记','rows'=>[['方向','收入'],['收支类别','出售收入'],['实际收付金额',$amount],['摘要',$summary],['关联出售单',$r['id']]]],$ctx);
  wf_store($fund,'club_fund_transactions',$fundId,$ctx);return $r;
 }elseif($type==='reimburse'){
  $order=wf_required(wf_text($r['order']??'',80));wf_need($order['type']==='purchase'&&wf_own($order,$ctx));$amount=wf_money(wf_row($r,'申请金额'));wf_need((float)$amount>0&&(float)$amount<=(float)$order['total'],'Reimbursement exceeds the purchase total.',422);
  $existing=wf_one('SELECT * FROM purchase_reimbursement_requests WHERE purchase_id=? FOR UPDATE',[$order['_entityId']]);
  if($existing){wf_need($existing['status']==='returned_for_revision','This purchase already has a reimbursement.',409);$id=(int)$existing['reimbursement_id'];wf_query("UPDATE purchase_reimbursement_requests SET requested_amount=?,status='pending_review',submitted_at=NOW(),reviewer_member_id=NULL,reviewed_at=NULL,review_notes=NULL WHERE reimbursement_id=?",[$amount,$id]);}
  else {wf_query('INSERT INTO purchase_reimbursement_requests(purchase_id,requested_amount) VALUES(?,?)',[$order['_entityId'],$amount]);$id=(int)db()->lastInsertId();}
  $invoices=$r['invoices']??null;$images=$r['images']??[];
  wf_need(is_array($invoices)&&count($invoices)>=1&&count($invoices)<=10&&is_array($images)&&count($images)===count($invoices),'Provide one to ten complete invoice entries with matching images.',422);
  $r['invoiceIds']=[];$canonical=[];$seen=[];$totalCents=0;$totalBytes=0;
  foreach($invoices as $index=>$invoice){
   wf_need(is_array($invoice),'Invalid invoice entry.',422);$number=wf_text($invoice['invoiceNumber']??'',64);$date=wf_date($invoice['invoicedOn']??'');$invoiceAmount=wf_money($invoice['amount']??'');wf_need((float)$invoiceAmount>0,'Invoice amount must be greater than zero.',422);
   $key=strtolower($number);wf_need(!isset($seen[$key]),'Duplicate invoice number in this reimbursement.',422);$seen[$key]=true;$totalCents+=(int)round((float)$invoiceAmount*100);
   $data=$images[$index];wf_need(is_string($data)&&preg_match('#\Adata:image/(png|jpeg|webp);base64,(.+)\z#s',$data,$matches),'Unsupported invoice image.',422);$bytes=base64_decode($matches[2],true);wf_need($bytes!==false&&strlen($bytes)>0&&strlen($bytes)<=1000000,'Invoice image is empty or exceeds 1 MB.',422);$totalBytes+=strlen($bytes);wf_need($totalBytes<=8000000,'Invoice attachments exceed 8 MB in total.',422);
   $mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);wf_need(in_array($mime,['image/png','image/jpeg','image/webp'],true),'Invalid invoice image data.',422);
   wf_query('INSERT INTO reimbursement_invoices(reimbursement_id,invoice_number,invoiced_on,amount,attachment) VALUES(?,?,?,?,?)',[$id,$number,$date,$invoiceAmount,$bytes]);$invoiceId=(int)db()->lastInsertId();$r['invoiceIds'][]=$invoiceId;$canonical[]=['invoiceId'=>$invoiceId,'invoiceNumber'=>$number,'invoicedOn'=>$date,'amount'=>(float)$invoiceAmount];
  }
  wf_need($totalCents===(int)round((float)$amount*100),'Requested amount must equal the invoice total.',422);
  $r['invoices']=$canonical;$r['rows']=[['采购单号',$order['id']],['申请金额',$amount]];foreach($canonical as $index=>$invoice)$r['rows'][]=['发票 '.($index+1),$invoice['invoiceNumber'].' · '.$invoice['invoicedOn'].' · ¥'.number_format($invoice['amount'],2,'.','')];

  $r['status']='待审核';$kind='purchase_reimbursement_requests';
 }elseif($type==='fund'){
  $derived=!empty($r['repairId']);$repair=$derived?wf_required($r['repairId']):null;$reimburseRef=wf_row($r,'报销来源','');$reimburse=$reimburseRef?wf_required($reimburseRef):null;
  if($repair){wf_need($ctx['role']==='inventory'&&$repair['type']==='repair'&&in_array($repair['status'],['已修复','维修失败'],true)&&$repair['_ownerClubId']===$ctx['club']);$amount=wf_money($repair['repairCost']??0);$category='repair_expense';wf_need(!wf_query('SELECT fund_transaction_id FROM club_fund_transactions WHERE maintenance_order_id=?',[$repair['_entityId']])->fetchColumn(),'Repair cost already recorded.',409);}
  elseif($reimburse){wf_need($ctx['role']==='finance'&&$reimburse['type']==='reimburse'&&$reimburse['status']==='已付款'&&$reimburse['_clubId']===$ctx['club']);$payment=wf_one('SELECT requested_amount,status FROM purchase_reimbursement_requests WHERE reimbursement_id=? FOR UPDATE',[$reimburse['_entityId']]);wf_need(($payment['status']??null)==='pending_payment','Payment is already recorded or is no longer pending.',409);$amount=wf_money($payment['requested_amount']);$category='purchase_expense';}
  else {wf_need($ctx['role']==='finance');$amount=wf_money(wf_row($r,'实际收付金额'));$direction=wf_row($r,'方向');wf_need(in_array($direction,['收入','支出'],true),'Invalid fund direction.',422);$label=wf_row($r,'收支类别');$category=match($label){'学校拨款','学校经费'=>'school_funding','出售收入'=>'sale_income','采购支出','采购报销'=>'purchase_expense','维修支出'=>'repair_expense',default=>$direction==='收入'?'activity_income':'activity_expense'};wf_need($category!=='purchase_expense','Confirm procurement payment on its reimbursement document.',422);}
  $summary=wf_text(wf_row($r,'摘要','Expense'),255);$r['rows']=[['方向',in_array($category,['school_funding','activity_income','sale_income'],true)?'收入':'支出'],['收支类别',$repair?'维修支出':($reimburse?'采购报销':wf_row($r,'收支类别'))],['实际收付金额',$amount],['摘要',$summary]];if($repair)$r['rows'][]=['关联维修工单',$repair['id']];if($reimburse)$r['rows'][]=['报销来源',$reimburse['id']];
  wf_query('INSERT INTO club_fund_transactions(club_id,category,amount,recorded_by_user_id,summary,reimbursement_id,maintenance_order_id) VALUES(?,?,?,?,?,?,?)',[$ctx['club'],$category,$amount,$ctx['uid'],$summary,$reimburse['_entityId']??null,$repair['_entityId']??null]);$id=(int)db()->lastInsertId();$r['status']='已登记';$kind='club_fund_transactions';
 }else wf_fail('Unsupported document type.');
 return wf_store($r,$kind,$id,$ctx);
}

function wf_declare_return(array $record,array $input,int $itemId,string $condition): array {
 $record['reportedReturnCondition']=$condition;
 $record['returnNotes']=wf_text($input['returnNotes']??'',1000,false);
 $record['returnReportedAt']=date(DATE_ATOM);
 $record['rows']=array_values(array_filter($record['rows'],fn($row)=>!in_array($row[0],['归还申报状态','归还说明'],true)));
 $record['rows'][]=['归还申报状态',['intact'=>'完好','damaged'=>'损坏','lost'=>'丢失'][$condition]];
 if($record['returnNotes']!=='')$record['rows'][]=['归还说明',$record['returnNotes']];
 wf_query("UPDATE inventory_borrowing_and_issuance_request_items SET return_inspection_status='pending',reported_return_condition=?,return_reported_at=NOW(),return_notes=? WHERE loan_item_id=?",[$condition,$record['returnNotes'],$itemId]);
 return $record;
}

function wf_update_loan_item(array $input,array $old,array $ctx): array {
 $r=$old;$next=wf_text($input['status']??'',40);$previous=wf_status($old);
 $type=$old['type'];$id=$old['_entityId'];$member=$ctx['member_id'];
 $owner=$old['_ownerClubId']===$ctx['club'];$own=wf_own($old,$ctx);
  $item=wf_one('SELECT * FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id=? AND loan_request_id=? AND asset_id=? FOR UPDATE',[$old['_loanItemId'],$id,$old['asset']]);wf_need($item!==null,'Loan detail not found.',404);
  if($previous==='待发放'&&in_array($next,['已发放','已领用'],true)){
   wf_need($owner&&$ctx['role']==='inventory');wf_need($next===($type==='borrow'?'已发放':'已领用'),'Invalid handover type.',422);$request=wf_one('SELECT approval_status FROM inventory_borrowing_and_issuance_requests WHERE loan_request_id=? FOR UPDATE',[$id]);wf_need(($request['approval_status']??'')==='approved','Application must be approved before handover.',409);
   $asset=wf_asset($old['asset']);wf_free($asset,$id);wf_need($item['issued_at']===null,'This item has already been issued.',409);wf_query('UPDATE inventory_borrowing_and_issuance_request_items SET issuer_member_id=?,issued_at=NOW(),condition_at_issue=? WHERE loan_item_id=?',[$member,$type==='borrow'?'Intact':null,$item['loan_item_id']]);wf_query('UPDATE club_inventory_units SET status=? WHERE asset_id=?',[$type==='borrow'?'on_loan':'issued',$old['asset']]);
  }elseif($type==='borrow'&&in_array($previous,['已发放','已报损待确认'],true)&&$next==='待归还验收'){
   wf_need($own);
   wf_need($item['issued_at']!==null&&$item['returned_at']===null,'Only an outstanding loan can be submitted for return.',409);
   $condition=$input['reportedReturnCondition']??'';
   wf_need(in_array($condition,['intact','damaged','lost'],true),'Choose intact, damaged or lost before submitting a return.',422);
   $r=wf_declare_return($r,$input,(int)$item['loan_item_id'],$condition);
  }elseif($type==='borrow'&&in_array($previous,['已发放','待归还验收','已报损待确认','已损坏','丢失'],true)&&in_array($next,['已归还','已归还 · 损坏','已报损待确认','已损坏','丢失'],true)){
   wf_need($owner&&$ctx['role']==='inventory','Only the asset manager of the owning club can inspect a return.');
   $direct=($input['directReturn']??false)===true;
   if($direct){
    wf_need($own,'Direct return is available for your own loans from this club.');
    wf_need(in_array($previous,['已发放','已报损待确认','待归还验收'],true)&&$item['issued_at']!==null&&$item['returned_at']===null,'Only an outstanding loan can be submitted for return.',409);
   }else{
    wf_need($previous==='待归还验收'&&$item['return_inspection_status']==='pending','A member return declaration is required before inspection.',409);
   }
   $condition=$input[$direct?'reportedReturnCondition':'confirmedReturnCondition']??'';
   wf_need(in_array($condition,['intact','damaged','lost'],true),$direct?'Choose intact, damaged or lost before submitting a return.':'Select the final inspected condition.',422);
   wf_need($condition===($next==='已归还'?'intact':($next==='丢失'?'lost':'damaged')),'Return condition and action do not match.',422);

   if($condition!=='intact'){
    $report=wf_required(wf_text($input['damageId']??'',80));
    wf_need($report['type']==='damage'&&$report['asset']===$old['asset']&&(int)($report['_loanItemId']??0)===(int)$item['loan_item_id'],'A damage or loss report for this loan is required.',422);
    wf_need(wf_row($report,'问题类型')===($condition==='lost'?'丢失':'损坏'),'The report does not match the inspected condition.',422);
    $r['damageId']=$report['id'];
   }

   if($direct){
    $r=wf_declare_return($r,$input,(int)$item['loan_item_id'],$condition);
    $r['directReturn']=true;
   }else{
    $r['confirmedReturnCondition']=$condition;
    $r['returnConditionCorrect']=$condition===$item['reported_return_condition'];
    $r['returnVerifiedAt']=date(DATE_ATOM);
    $r['returnInspectionNotes']=wf_text($input['returnInspectionNotes']??'',1000,false);
    $r['inspector']=$ctx['user']['full_name'];
    $r['rows']=array_values(array_filter($r['rows'],fn($row)=>!in_array($row[0],['验收确认状态','申报是否一致','验收说明'],true)));
    $r['rows'][]=['验收确认状态',['intact'=>'完好','damaged'=>'损坏','lost'=>'丢失'][$condition]];
    $r['rows'][]=['申报是否一致',$r['returnConditionCorrect']?'一致':'已更正'];
    if($r['returnInspectionNotes']!=='')$r['rows'][]=['验收说明',$r['returnInspectionNotes']];
   }

   if($condition==='intact'){
    if(!empty($old['damageId'])){
     $damage=wf_required($old['damageId']);
     if($damage['status']==='已报损待确认'){
      wf_query('UPDATE inventory_damage_and_loss_reports SET status=?,confirmer_member_id=?,confirmed_at=NOW() WHERE damage_report_id=?',['repaired',$member,$damage['_entityId']]);
      $resolved=$damage;$resolved['status']='已修复';
      $resolved['rows'][]=$direct?['归还结论','归还时确认为完好，关闭待确认报损']:['验收结论','验收确认为完好，关闭待确认报损'];
      $damage=wf_store($resolved,$damage['_entityKind'],$damage['_entityId'],$ctx,$damage);
     }
     wf_need($damage['status']==='已修复','Resolve the damage report before marking the item intact.',409);
    }
    wf_query("UPDATE club_inventory_units SET status='available' WHERE asset_id=?",[$old['asset']]);
   }elseif($condition==='damaged'){
    $next=$report['status']==='已损坏'?'已损坏':'已报损待确认';
   }

   wf_query('UPDATE inventory_borrowing_and_issuance_request_items SET returned_at=CASE WHEN ?=1 THEN NOW() END,inspector_member_id=?,return_inspection_status=?,return_inspected_at=CASE WHEN ?=1 THEN NOW() END,return_inspection_notes=? WHERE loan_item_id=?',[(int)($condition!=='lost'),$direct?null:$member,$condition,(int)!$direct,$direct?null:$r['returnInspectionNotes'],$item['loan_item_id']]);
   if($condition==='lost')unset($r['returnedAtIso']);else $r['returnedAtIso']=$direct?$r['returnReportedAt']:$r['returnVerifiedAt'];
  }else wf_fail('Invalid loan/issue transition.',409);
 $r['status']=$next;
 return $r;
}

function wf_update_grouped_loan(array $input,array $old,array $ctx): array {
 $r=$old;
 $change=$input['loanItemUpdate']??null;
 if($change===null){
  $issuedStatus=$old['type']==='borrow'?'已发放':'已领用';
  wf_need($old['status']==='待发放'&&($input['status']??null)===$issuedStatus,'Invalid handover action.',409);
  foreach($r['loanItems'] as $index=>$line){
   $item=wf_update_loan_item(['status'=>$issuedStatus],wf_loan_item_view($old,$line),$ctx);
   $r['loanItems'][$index]=wf_loan_item_projection($item);
  }
 }else{
  wf_need($old['type']==='borrow','Only borrowed items can be returned.',422);
  wf_need(is_array($change),'Invalid loan detail change.',422);
  $asset=wf_text($change['asset']??'',12);
  $index=array_search($asset,array_column($old['loanItems'],'asset'),true);
  wf_need($index!==false,'Loan detail not found.',404);
  wf_need(in_array($change['status']??null,['待归还验收','已归还','已归还 · 损坏','已报损待确认','丢失'],true),'Invalid loan detail action.',422);
  $item=wf_update_loan_item($change,wf_loan_item_view($old,$old['loanItems'][$index]),$ctx);
  $r['loanItems'][$index]=wf_loan_item_projection($item);
 }
 $r['status']=wf_loan_order_status($r['loanItems']);
 return $r;
}

function wf_update(array $input,array $old,array $ctx): array {
 $r=$old;$next=wf_text($input['status']??wf_status($old),40);$previous=wf_status($old);$type=$old['type'];$id=$old['_entityId'];$member=$ctx['member_id'];
 if($next===$previous&&!(isset($old['loanItems'])&&isset($input['loanItemUpdate'])&&$old['document']==='execution'))return $old;
 $reason=$next==='已驳回'?wf_text($input['rejectionReason']??'',1000):null;
 if($reason!==null){$r['rejectionReason']=$reason;$r['rejectedBy']=$ctx['user']['full_name'];$r['rejectedAt']=date(DATE_ATOM);$r['rows']=array_values(array_filter($r['rows'],fn($row)=>$row[0]!=='驳回理由'));$r['rows'][]=['驳回理由',$reason];}
 if($next==='已撤回'){
  $r['withdrawnBy']=$ctx['user']['full_name'];
  $r['withdrawnAt']=date(DATE_ATOM);
  $r['withdrawalReason']=wf_text($input['withdrawalReason']??'',4000,false);
 }
 $owner=$old['_ownerClubId']===$ctx['club'];$same=$old['_clubId']===$ctx['club'];$own=wf_own($old,$ctx);
 if(in_array($type,['borrow','issue'],true)&&$old['document']==='application'){
  wf_need($previous==='待审批','Application is no longer pending.',409);
  $withdraw=$next==='已撤回';wf_need($withdraw?$own:($owner&&$ctx['role']==='leader'));wf_need(in_array($next,['已通过','已驳回','已撤回'],true),'Invalid application transition.',422);
  if($next==='已通过')foreach(wf_loan_assets($old) as $assetId)wf_free(wf_asset($assetId),$id);
  wf_query('UPDATE inventory_borrowing_and_issuance_requests SET approval_status=?,approver_member_id=?,decided_at=NOW(),approval_notes=? WHERE loan_request_id=?',[$next==='已通过'?'approved':'rejected',$member,$withdraw?'Withdrawn by requester':$reason,$id]);
  foreach($r['loanItems']??[] as $index=>$line)$r['loanItems'][$index]['status']=$next;
 }elseif(in_array($type,['borrow','issue'],true)&&$old['document']==='execution'){
  if(isset($old['loanItems'])){
   $r=wf_update_grouped_loan($input,$old,$ctx);
   $next=$r['status'];
  }else{
   $r=wf_update_loan_item($input,$old,$ctx);
   $next=$r['status'];
  }
 }elseif($type==='purchase-request'){
  wf_need($previous==='待审批','Purchase request is no longer pending.',409);wf_need($next==='已撤回'?$own:($same&&$ctx['role']==='leader'));wf_need(in_array($next,['已通过','已驳回','已撤回'],true),'Invalid purchase approval.',422);
  wf_query('UPDATE club_purchase_requests SET approval_status=?,approver_member_id=?,decided_at=NOW(),approval_notes=? WHERE purchase_request_id=?',[$next==='已通过'?'approved':'rejected',$member,$next==='已撤回'?'Withdrawn by requester':$reason,$id]);
 }elseif($type==='damage'){
  wf_need($owner&&$ctx['role']==='inventory');wf_need(in_array($previous,['已报损待确认','维修中'],true),'Damage report already resolved.',409);
  if($next!=='已丢失')wf_require_inspected_return($old);
  $repairResult=null;
  if($next==='维修中'){wf_need((bool)wf_query("SELECT maintenance_order_id FROM inventory_repair_work_orders WHERE damage_report_id=? AND status IN ('pending','in_progress')",[$id])->fetchColumn(),'A repair order is required.',409);$status='under_repair';}
  elseif($next==='已修复'){
   $repairResult=wf_query("SELECT repair_result FROM inventory_repair_work_orders WHERE damage_report_id=? AND status='repaired'",[$id])->fetchColumn();
   wf_need($repairResult!==false,'A completed repair is required.',409);$status='repaired';$r['resolvedAt']=date(DATE_ATOM);
  }
  elseif(in_array($next,['已损坏','已确认报损'],true)){
   if($previous==='维修中'){
    $repairResult=wf_query("SELECT repair_result FROM inventory_repair_work_orders WHERE damage_report_id=? AND status='unrepairable'",[$id])->fetchColumn();
    wf_need($repairResult!==false,'Complete the repair result before writing off an item under repair.',409);
   }
   $status='written_off';$next='已损坏';$r['resolvedAt']=date(DATE_ATOM);
   $writeOffReason=wf_text(wf_row($input,'确认原因'),1000,false);
   if($writeOffReason!=='')$r['rows'][]=['确认原因',$writeOffReason];
   $r['rows'][]=['确认人',$ctx['user']['full_name']];
   $r['rows'][]=['确认时间',date('Y-m-d H:i:s')];
  }
  elseif($next==='已丢失'){
   wf_need($previous==='已报损待确认'&&!empty($old['_loanItemId']),'Only a pending report linked to a loan can be confirmed as lost.',409);
   wf_query("UPDATE inventory_damage_and_loss_reports SET reason_category='loss' WHERE damage_report_id=?",[$id]);
   $r['rows']=array_values(array_filter($r['rows'],fn($row)=>$row[0]!=='问题类型'));
   $r['rows'][]=['问题类型','丢失'];
   $status='written_off';
  }
  else wf_fail('Invalid damage transition.',422);
  if(($old['repairRequest']??false)===true&&is_string($repairResult)&&$repairResult!=='')$r['rows'][]=['维修结果',$repairResult];
  wf_query('UPDATE inventory_damage_and_loss_reports SET status=?,confirmer_member_id=?,confirmed_at=NOW() WHERE damage_report_id=?',[$status,$member,$id]);wf_query('UPDATE club_inventory_units SET status=? WHERE asset_id=?',[$status==='repaired'?'available':($status==='written_off'?'written_off':'under_repair'),$old['asset']]);
 }elseif($type==='repair'){
  wf_need($owner&&$ctx['role']==='inventory');wf_need($previous==='维修中'&&in_array($next,['已修复','维修失败'],true),'Repair is no longer pending.',409);$result=wf_text(wf_row($input,'维修结果'));$cost=wf_money($input['repairCost']??'');$r['repairCost']=(float)$cost;$r['rows']=[...$old['rows'],['维修结果',$result],['维修价格','¥'.$cost],['完成时间',date('Y-m-d H:i:s')]];
  wf_query('UPDATE inventory_repair_work_orders SET status=?,repair_result=?,completed_at=NOW() WHERE maintenance_order_id=?',[$next==='已修复'?'repaired':'unrepairable',$result,$id]);
 }elseif($type==='reimburse'){
  if($previous==='待审核'&&$next==='已撤回'){wf_need($own);$status='returned_for_revision';}
  elseif($previous==='待审核'&&in_array($next,['待付款','已驳回'],true)){wf_need($same&&$ctx['role']==='finance');$status=$next==='待付款'?'pending_payment':'returned_for_revision';}
  elseif($previous==='待付款'&&$next==='已付款'){
   wf_need($same&&$ctx['role']==='finance');
   $payment=wf_one('SELECT status FROM purchase_reimbursement_requests WHERE reimbursement_id=? FOR UPDATE',[$id]);
   wf_need(($payment['status']??null)==='pending_payment','Payment is already recorded or is no longer pending.',409);
   // The linked fund insert marks the reimbursement paid. Batch validation requires both records.
   $r['status']=$next;return wf_store($r,$old['_entityKind'],$id,$ctx,$old);
  }
  else wf_fail('Invalid reimbursement transition.',409);
  wf_query('UPDATE purchase_reimbursement_requests SET status=?,reviewer_member_id=?,reviewed_at=NOW(),review_notes=? WHERE reimbursement_id=?',[$status,$member,$next==='已撤回'?'Withdrawn by requester':$reason,$id]);
 }else wf_fail('This document cannot be changed.',409);
 $r['status']=$next;return wf_store($r,$old['_entityKind'],$id,$ctx,$old);
}

function wf_validate_batch(array $before,array $after): void {
 // Repaired and paid documents must have their matching expense in the same transaction.
 foreach($after as $r){
  $old=$before[$r['id']]??null;
  if($r['type']==='damage'&&$r['status']==='已丢失'&&($old['status']??null)!=='已丢失'&&!empty($r['_loanItemId'])){
   $item=wf_one('SELECT return_inspection_status,return_inspected_at,reported_return_condition,return_reported_at FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id=? FOR UPDATE',[$r['_loanItemId']]);
   wf_need($item!==null&&$item['return_inspection_status']==='lost'&&
    ($item['return_inspected_at']!==null||($item['reported_return_condition']==='lost'&&$item['return_reported_at']!==null)),
    'Confirm the loss before closing the loan.',409);
  }
  if(!$old){if($r['type']==='repair')wf_need((wf_get($r['damageId'])['status']??'')==='维修中','Repair creation must update its damage report.',422);continue;}
  if($r['type']==='repair'&&in_array($r['status'],['已修复','维修失败'],true)&&$old['status']==='维修中'){
   $report=wf_get($r['damageId']);wf_need($report!==null&&$report['status']===($r['status']==='已修复'?'已修复':'已损坏'),'Repair and damage result must be committed together.',422);
   if((float)($r['repairCost']??0)>0)wf_need((bool)wf_query('SELECT fund_transaction_id FROM club_fund_transactions WHERE maintenance_order_id=?',[$r['_entityId']])->fetchColumn(),'Repair expense must be recorded with the result.',422);
   // A repaired item closes the linked borrowing detail and retains its return and inspector.
   if($report['status']==='已修复'&&!empty($report['_loanItemId']))wf_query("UPDATE inventory_borrowing_and_issuance_request_items SET return_inspection_status='intact' WHERE loan_item_id=?",[$report['_loanItemId']]);
  }
  if($r['type']==='reimburse'&&$r['status']==='已付款'&&($old['status']??null)==='待付款')wf_need((bool)wf_query("SELECT f.fund_transaction_id FROM club_fund_transactions f JOIN purchase_reimbursement_requests p USING (reimbursement_id) WHERE f.reimbursement_id=? AND p.status='paid'",[$r['_entityId']])->fetchColumn(),'A paid reimbursement must have its expense transaction.',422);
 }
}
function wf_sync_damage_loans(array $report,array $ctx): void {
 if(empty($report['_loanItemId']))return;$item=wf_one('SELECT * FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id=?',[$report['_loanItemId']]);if(!$item)return;
 $loan=wf_find_entity('inventory_borrowing_and_issuance_requests',(int)$item['loan_request_id'],'borrow','execution',(int)$item['loan_item_id']);if(!$loan)return;
 $loan=wf_required($loan['id']);
 $grouped=isset($loan['loanItems']);
 $index=$grouped?array_search((int)$item['loan_item_id'],array_column($loan['loanItems'],'_loanItemId'),true):null;
 if($grouped&&$index===false)return;
 $line=$grouped?$loan['loanItems'][$index]:$loan;
 $status=match($report['status']){
  '已丢失'=>'丢失','已损坏'=>'已损坏','已修复'=>'已归还',
  default=>$line['status']==='待归还验收'?'待归还验收':'已报损待确认',
 };
 $updated=$line;$updated['damageId']=$report['id'];$updated['status']=$status;
 if($item['returned_at'])$updated['returnedAtIso']=$item['returned_at'];if($report['status']==='已丢失')unset($updated['returnedAtIso']);
 if($updated===$line)return;
 $r=$updated;
 if($grouped){
  $r=$loan;
  $r['loanItems'][$index]=$updated;
  $r['status']=wf_loan_order_status($r['loanItems']);
 }
 wf_store($r,$loan['_entityKind'],$loan['_entityId'],$ctx,$loan);
}
function wf_purchase_progress(string $club,array $purchaseIds=[]): array {
 $scope=$purchaseIds?' AND i.purchase_id IN ('.implode(',',array_fill(0,count($purchaseIds),'?')).')':'';
 $progress=wf_query('SELECT i.purchase_id, SUM(i.received_quantity) AS received, SUM(i.quantity) AS ordered
    FROM purchase_order_items i JOIN purchase_orders p ON p.purchase_id=i.purchase_id
    JOIN student_club_memberships m ON m.member_id=p.buyer_member_id
    WHERE m.club_id=?'.$scope.' GROUP BY i.purchase_id',[$club,...$purchaseIds]);
 $result=[];
 foreach($progress as $row)$result[$row['purchase_id']]=['received'=>(int)$row['received'],'ordered'=>(int)$row['ordered']];
 return $result;
}
function wf_list(array $ctx,bool $includeInvoices=true,bool $includePurchaseProgress=false,?array $documentIds=null): array {
 if($documentIds===[])return ['records'=>[]];
 $filter=$documentIds===null?'':' AND document_id IN ('.implode(',',array_fill(0,count($documentIds),'?')).')';
 $rows=wf_query('SELECT * FROM club_business_documents WHERE (club_id=? OR owner_club_id=?)'.$filter.' ORDER BY created_at,document_id',[$ctx['club'],$ctx['club'],...array_map('strval',$documentIds??[])])->fetchAll();
 $purchaseIds=$documentIds===null?[]:array_map(fn($row)=>(int)$row['entity_id'],array_filter($rows,fn($row)=>$row['document_type']==='purchase'));
 $purchaseProgress=$includePurchaseProgress&&($documentIds===null||$purchaseIds)?wf_purchase_progress($ctx['club'],$purchaseIds):[];
 $records=[];$events=[];
 foreach($rows as $row){$r=wf_document_from_row($row);if(!wf_visible($r,$ctx))continue;
  if($r['type']==='purchase'&&isset($purchaseProgress[$r['_entityId']]))$r['receiptProgress']=$purchaseProgress[$r['_entityId']];
  if($documentIds===null)foreach($r['_events']??[] as $event)if(array_filter($event['targets']??[],fn($target)=>(string)($target['actorId']??'')===(string)$ctx['uid']&&($target['club']??'')===$ctx['club_name']))$events[]=$event;
  unset($r['_events'],$r['_submissionKeys']);
  if(!in_array($ctx['role'],['leader','inventory','finance'],true)){foreach($r['stock']??[] as $i=>$stock)$r['stock'][$i]['location']='—';foreach($r['rows'] as $i=>$field)if(in_array($field[0],['入库位置','存放位置'],true))$r['rows'][$i][1]='—';}
  if($r['type']==='purchase'){
   $counts=wf_query('SELECT purchase_line_id,quantity,received_quantity FROM purchase_order_items WHERE purchase_id=?',[$r['_entityId']])->fetchAll(PDO::FETCH_ASSOC|PDO::FETCH_UNIQUE);
   foreach($r['lines'] as &$line){
    $count=$counts[$line['_lineId']]??null;
    $line['remainingUnits']=$count?max(0,(int)$count['quantity']-(int)$count['received_quantity']):0;
   }unset($line);
  }
  if($r['type']==='reimburse'){
   $entity=wf_one('SELECT status,invoice_revision,requested_amount FROM purchase_reimbursement_requests WHERE reimbursement_id=?',[$r['_entityId']]);
   if(($r['status']??null)==='待付款'&&($entity['status']??null)==='paid')$r['status']='已付款';
   if(!$includeInvoices){unset($r['invoiceReady'],$r['images'],$r['invoices']);$records[]=$r;continue;}
   $r['invoiceReady']=false;$r['images']=[];$r['invoices']=[];$query='SELECT invoice_id,invoice_number,invoiced_on,amount,attachment FROM reimbursement_invoices WHERE reimbursement_id=?';$values=[$r['_entityId']];
   if(!empty($r['invoiceIds'])){$query.=' AND invoice_id IN ('.implode(',',array_fill(0,count($r['invoiceIds']),'?')).')';$values=[...$values,...$r['invoiceIds']];}
   elseif($entity){$query.=' AND invoice_revision=?';$values[]=$entity['invoice_revision'];}
   $invoiceTotal=0;$invoiceInvalid=false;
   foreach(wf_query($query.' ORDER BY invoice_id',$values)->fetchAll() as $invoice){
    $invoiceTotal+=(int)round((float)$invoice['amount']*100);
    $invoiceInvalid=$invoiceInvalid||$invoice['attachment']===''||(float)$invoice['amount']<=0;
    $r['images'][]=wf_invoice_data_uri((string)$invoice['attachment']);
    $r['invoices'][]=['invoiceId'=>(int)$invoice['invoice_id'],'invoiceNumber'=>$invoice['invoice_number'],'invoicedOn'=>$invoice['invoiced_on'],'amount'=>(float)$invoice['amount']];
   }
   $r['invoiceReady']=$entity&&$r['invoices']&&!$invoiceInvalid&&$invoiceTotal===(int)round((float)$entity['requested_amount']*100);
  }

  if($r['type']==='borrow'&&($r['document']??'')==='execution'&&!empty($r['_loanItemId'])){
   $detail=wf_one('SELECT * FROM inventory_borrowing_and_issuance_request_items WHERE loan_item_id=?',[$r['_loanItemId']]);
   if($detail){foreach(['reported_return_condition'=>'reportedReturnCondition','return_reported_at'=>'returnReportedAt','return_notes'=>'returnNotes','return_inspected_at'=>'returnVerifiedAt','return_inspection_notes'=>'returnInspectionNotes'] as $column=>$key)if($detail[$column]!==null)$r[$key]=$detail[$column];if($detail['return_inspected_at']!==null){$r['confirmedReturnCondition']??=$detail['return_inspection_status'];$r['returnConditionCorrect']=$detail['reported_return_condition']===$r['confirmedReturnCondition'];}}
  }
  $records[]=$r;
 }
 if($documentIds!==null)return ['records'=>$records];
 usort($events,fn($a,$b)=>strcmp($a['at'],$b['at']));$state=wf_query('SELECT state_json FROM club_notification_states WHERE user_id=? AND club_id=?',[$ctx['uid'],$ctx['club']])->fetchColumn();
 return ['records'=>$records,'events'=>array_slice($events,-500),'inbox'=>$state?json_decode($state,true,512,JSON_THROW_ON_ERROR):['messages'=>[],'states'=>[]]];
}


function wf_asset_suffix(int $number): string {
 wf_need($number>=1&&$number<=6759999,'Asset ID capacity exceeded.',409);
 $letters=intdiv($number,10000);return chr(65+intdiv($letters,26)).chr(65+$letters%26).str_pad((string)($number%10000),4,'0',STR_PAD_LEFT);
}
function wf_receipt_line(int $lineId,int $purchaseId): array {
 $line=wf_one('SELECT quantity,received_quantity FROM purchase_order_items WHERE purchase_line_id=? AND purchase_id=? FOR UPDATE',[$lineId,$purchaseId]);
 wf_need($line!==null,'The selected purchase line is unavailable.',409);
 return $line;
}
function wf_receive_full_order(array $r,array $ctx): array {
 wf_need($ctx['role']==='inventory');$order=wf_required(wf_text($r['order']??'',80));wf_need($order['type']==='purchase'&&$order['_clubId']===$ctx['club']);$location=wf_text(wf_row($r,'入库位置'),150);
 $selection=$r['selectedLineIndexes']??null;
 if($selection!==null){wf_need(is_array($selection)&&count($selection)>0&&count($selection)<=count($order['lines']),'Select valid purchase lines.',422);$unique=[];foreach($selection as $index){wf_need(is_int($index)&&isset($order['lines'][$index])&&!isset($unique[$index]),'Invalid or duplicate purchase line.',422);$unique[$index]=true;}$selection=$unique;}
 $remaining=[];$receiptLines=[];$total=0;
 foreach($order['lines'] as $index=>$line){
  if($selection!==null&&!isset($selection[$index]))continue;
  $current=wf_one('SELECT quantity,received_quantity FROM purchase_order_items WHERE purchase_line_id=? AND purchase_id=? FOR UPDATE',[$line['_lineId'],$order['_entityId']]);
  wf_need($current!==null,'所选明细已更新，请返回重新选择。',409);
  $qty=(int)$current['quantity']-(int)$current['received_quantity'];
  if($selection!==null)wf_need($qty>0,'所选明细已更新，请返回重新选择。',409);
  if($qty>0){$receiptLines[]=['lineIndex'=>$index,'units'=>$qty];$remaining[]=['lineIndex'=>$index,'units'=>$qty,'line'=>$line];$total+=$qty;}
 }
 wf_need(!isset($r['receiptLines'])||$r['receiptLines']===$receiptLines,'所选明细已更新，请返回重新选择。',409);
 wf_need($total>0,'This purchase order has already been fully received.',409);wf_need($total<=6759999,'Asset ID capacity exceeded.',422);
 $used=array_fill_keys(wf_query('SELECT asset_id FROM club_inventory_units WHERE club_id=?',[$ctx['club']])->fetchAll(PDO::FETCH_COLUMN),true);$stock=[];$counter=1;$r['receiptLines']=$receiptLines;$r['rows']=[['采购单号',$order['id']],['入库位置',$location]];
 foreach($remaining as $entry){$line=$entry['line'];$r['rows'][]=['入库明细 '.($entry['lineIndex']+1),$line['name'].' × '.$entry['units']];
  for($i=0;$i<$entry['units'];$i++){do{$asset=$ctx['club'].wf_asset_suffix($counter++);}while(isset($used[$asset]));$used[$asset]=true;
   wf_query('INSERT INTO club_inventory_units(asset_id,club_id,item_type_id,purchase_line_id,acquired_or_registered_on,storage_location,status) VALUES(?,?,?,?,CURRENT_DATE,?,?)',[$asset,$ctx['club'],$line['_typeId'],$line['_lineId'],$location,$line['kind']==='消耗品'?'available_for_issue':'available']);$stock[]=['id'=>$asset,'club'=>$ctx['club_name'],'name'=>$line['name'],'kind'=>$line['kind'],'location'=>$location,'lineIndex'=>$entry['lineIndex']];
  }
 }
 $r['stock']=$stock;$r['units']=$total;$r['fullOrder']=true;$r['lineIndex']=null;$r['databaseSynced']=true;$r['status']='已登记';$r['rows'][]=['新建资产编号',implode('、',array_column($stock,'id'))];return wf_store($r,'purchase_orders',$order['_entityId'],$ctx);
}
