<?php
declare(strict_types=1);
require_once __DIR__.'/http.php';
begin_api_response();
function answer(array $data,int $status=200): never {send_api_json($data,$status);}
function demand(bool $ok): void {if(!$ok)answer(['error'=>'Permission denied.'],403);}
try {
 require_once __DIR__.'/bootstrap.php';start_session();$user=current_user();
 if(!$user)answer(['error'=>'Please sign in.'],401);
 $uid=(int)$user['user_id'];$admin=is_system_admin($uid);$pdo=db();$action=$_GET['action']??'clubs';
 $managed=array_column(array_filter(memberships($uid),fn($m)=>$m['role']==='leader'),'club_id');
 if($_SERVER['REQUEST_METHOD']==='GET') {
  if($action==='clubs') {
   $q=$pdo->prepare("SELECT c.club_id,c.club_name,
    (SELECT COUNT(*) FROM student_club_memberships m WHERE m.club_id=c.club_id) member_count,
    EXISTS(SELECT 1 FROM student_club_memberships m WHERE m.club_id=c.club_id AND m.user_id=?) joined,
    (SELECT a.status FROM club_join_applications a WHERE a.club_id=c.club_id AND a.user_id=?) application_status,
    (SELECT a.review_note FROM club_join_applications a WHERE a.club_id=c.club_id AND a.user_id=?) application_review_note
    FROM student_clubs c ORDER BY c.club_id");
   $q->execute([$uid,$uid,$uid]);$clubs=$q->fetchAll();
   $profiles=json_decode(file_get_contents(__DIR__.'/../assets/showcase/clubs.json'),true,512,JSON_THROW_ON_ERROR);
   $profiles=array_column($profiles,null,'id');
   foreach($clubs as &$club){
    $p=$profiles[$club['club_id']]??null;
    $legacy='assets/showcase/'.$club['club_id'].'.svg';
    $fallback=is_file(__DIR__.'/../'.$legacy)?$legacy:'assets/club-mark.png?v=20261127-brand';
    $club['title_en']=$p['en']??$club['club_name'];$club['intro_zh']=$p['zh']??'';$club['intro_en']=$p['intro']??'';$club['category']=$p['category']??'Campus';
    $club['image_path']=$p['image_path']??$fallback;
    $club['card_image_path']=$p['card_image_path']??$fallback;
    $club['showcase']=$p!==null;
   }unset($club);
   answer(['clubs'=>$clubs]);
  }
  if($action==='roster') {
   $club=$_GET['club']??'';demand(is_string($club)&&($admin||in_array($club,$managed,true)));
   $q=$pdo->prepare('SELECT u.user_id,u.full_name,u.email,m.member_role,m.joined_on FROM student_club_memberships m JOIN student_user_accounts u ON u.user_id=m.user_id WHERE m.club_id=? ORDER BY u.full_name,u.user_id');$q->execute([$club]);$rows=$q->fetchAll();foreach($rows as &$row){$row['role']=club_role($row['member_role']);unset($row['member_role']);}unset($row);answer(['rows'=>$rows]);
  }
  if($action==='applications') {
   demand($admin || (bool)$managed);$club=$_GET['club']??'';
   if($club!=='')demand($admin || in_array($club,$managed,true));
   $where=$admin?'1=1':'a.club_id IN ('.implode(',',array_fill(0,count($managed),'?')).')';$params=$admin?[]:$managed;
   if($club!==''){$where.=' AND a.club_id=?';$params[]=$club;}
   $q=$pdo->prepare("SELECT a.application_id,a.club_id,c.club_name,a.user_id,u.full_name,u.email,a.message,a.status,a.applied_at,a.reviewed_at,a.review_note FROM club_join_applications a JOIN student_clubs c ON c.club_id=a.club_id JOIN student_user_accounts u ON u.user_id=a.user_id WHERE $where ORDER BY (a.status='pending') DESC,a.applied_at DESC LIMIT 200");
   $q->execute($params);answer(['rows'=>$q->fetchAll()]);
  }
  answer(['error'=>'Unknown action.'],404);
 }
 if($_SERVER['REQUEST_METHOD']!=='POST')answer(['error'=>'Method not allowed.'],405);
 if(!str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'))answer(['error'=>'JSON required.'],415);
 if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))answer(['error'=>'Refresh the page and try again.'],403);
 $input=json_decode(file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
 if(!is_array($input))answer(['error'=>'Invalid input.'],422);
 if($action==='apply') {
  $club=$input['club']??'';$message=$input['message']??'';
  if(!is_string($club)||!preg_match('/\A[A-Z]{2}[0-9]{4}\z/',$club)||!is_string($message)||mb_strlen($message)>1000)answer(['error'=>'Invalid club or message (maximum 1000 characters).'],422);
  $pdo->beginTransaction();$lock=$pdo->prepare('SELECT user_id FROM student_user_accounts WHERE user_id=? FOR UPDATE');$lock->execute([$uid]);
  $q=$pdo->prepare('SELECT club_id FROM student_clubs WHERE club_id=?');$q->execute([$club]);if(!$q->fetchColumn()){$pdo->rollBack();answer(['error'=>'Club not found.'],404);}
  if(club_membership($uid,$club)){$pdo->rollBack();answer(['error'=>'You are already a member.'],409);}
  $q=$pdo->prepare('SELECT status FROM club_join_applications WHERE user_id=? AND club_id=? FOR UPDATE');$q->execute([$uid,$club]);$state=$q->fetchColumn();
  if($state==='pending'){$pdo->rollBack();answer(['error'=>'Your application is already pending.'],409);}
  $q=$pdo->prepare("INSERT INTO club_join_applications(user_id,club_id,message,status) VALUES(?,?,?,'pending') ON DUPLICATE KEY UPDATE message=VALUES(message),status='pending',applied_at=CURRENT_TIMESTAMP,reviewed_by=NULL,reviewed_at=NULL,review_note=NULL");$q->execute([$uid,$club,$message]);$pdo->commit();answer(['ok'=>true],201);
 }
 if($action==='review') {
  $id=$input['id']??'';$decision=$input['decision']??'';$note=$input['note']??'';
  if(!ctype_digit((string)$id)||!in_array($decision,['approved','rejected'],true)||!is_string($note)||mb_strlen($note)>1000)answer(['error'=>'Invalid review.'],422);
  $q=$pdo->prepare('SELECT user_id,club_id FROM club_join_applications WHERE application_id=?');$q->execute([$id]);$target=$q->fetch();if(!$target)answer(['error'=>'Application not found.'],404);
  demand($admin || in_array($target['club_id'],$managed,true));
  $note=trim($note);if($decision==='rejected'&&$note==='')answer(['error'=>'Enter a reason for rejection.'],422);
  $pdo->beginTransaction();$q=$pdo->prepare('SELECT user_id FROM student_user_accounts WHERE user_id=? FOR UPDATE');$q->execute([$target['user_id']]);
  $q=$pdo->prepare('SELECT status FROM club_join_applications WHERE application_id=? FOR UPDATE');$q->execute([$id]);if($q->fetchColumn()!=='pending'){$pdo->rollBack();answer(['error'=>'This application has already been reviewed.'],409);}
  if($decision==='approved'){$q=$pdo->prepare("INSERT INTO student_club_memberships(user_id,club_id,member_role,joined_on) VALUES(?,?,'member',CURRENT_DATE) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)");$q->execute([$target['user_id'],$target['club_id']]);}
  $q=$pdo->prepare('UPDATE club_join_applications SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,review_note=? WHERE application_id=?');$q->execute([$decision,$uid,$note,$id]);$pdo->commit();answer(['ok'=>true]);
 }
 if(in_array($action,['set-role','remove-member'],true)) {
  $club=$input['club']??'';$target=$input['user_id']??'';$role=$input['role']??'';
  if(!is_string($club)||!preg_match('/\A[A-Z]{2}[0-9]{4}\z/',$club)||!is_scalar($target)||!ctype_digit((string)$target))answer(['error'=>'Invalid club or user ID.'],422);
  demand($admin||in_array($club,$managed,true));
  if($action==='set-role'&&!in_array($role,['member','leader','inventory','finance'],true))answer(['error'=>'Invalid role.'],422);
  $pdo->beginTransaction();
  $q=$pdo->prepare('SELECT club_id FROM student_clubs WHERE club_id=? FOR UPDATE');$q->execute([$club]);if(!$q->fetchColumn()){$pdo->rollBack();answer(['error'=>'Club not found.'],404);}
  // Recheck after taking the club lock, in case another manager changed our role.
  $manager=club_membership($uid,$club);if(!$admin&&($manager['role']??null)!=='leader'){$pdo->rollBack();answer(['error'=>'Permission denied.'],403);}
  $q=$pdo->prepare('SELECT member_role FROM student_club_memberships WHERE club_id=? AND user_id=? FOR UPDATE');$q->execute([$club,$target]);$old=$q->fetchColumn();if($old===false){$pdo->rollBack();answer(['error'=>'Member not found.'],404);}
  if($old==='president'&&($action==='remove-member'||$role!=='leader')){
   $q=$pdo->prepare("SELECT COUNT(*) FROM student_club_memberships WHERE club_id=? AND member_role='president'");$q->execute([$club]);if((int)$q->fetchColumn()<=1){$pdo->rollBack();answer(['error'=>'Assign another president before removing or changing the last president.'],409);}
  }
  if($action==='set-role'){$q=$pdo->prepare('UPDATE student_club_memberships SET member_role=? WHERE club_id=? AND user_id=?');$q->execute([membership_role_value($role),$club,$target]);}
  else{$q=$pdo->prepare('DELETE FROM student_club_memberships WHERE club_id=? AND user_id=?');$q->execute([$club,$target]);}
  $pdo->commit();answer(['ok'=>true,'selfChanged'=>(int)$target===$uid]);
 }
 if($action==='add-member') {
  $club=$input['club']??'';$identity=trim((string)($input['identity']??''));demand(is_string($club) && ($admin || in_array($club,$managed,true)));
  $column=ctype_digit($identity)?'user_id':'email';$q=$pdo->prepare("SELECT user_id FROM student_user_accounts WHERE $column=?");$q->execute([$identity]);$target=$q->fetchColumn();if(!$target)answer(['error'=>'No registered account matches this email or user ID.'],404);
  $pdo->beginTransaction();$q=$pdo->prepare('SELECT user_id FROM student_user_accounts WHERE user_id=? FOR UPDATE');$q->execute([$target]);
  if(club_membership((int)$target,$club)){$pdo->rollBack();answer(['error'=>'Already a member.'],409);}
  $q=$pdo->prepare("INSERT INTO student_club_memberships(user_id,club_id,member_role,joined_on) VALUES(?,?,'member',CURRENT_DATE)");$q->execute([$target,$club]);
  $q=$pdo->prepare("UPDATE club_join_applications SET status='approved',reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,review_note='Added directly by manager' WHERE user_id=? AND club_id=? AND status='pending'");$q->execute([$uid,$target,$club]);$pdo->commit();answer(['ok'=>true],201);
 }
 answer(['error'=>'Unknown action.'],404);
}catch(JsonException $e){answer(['error'=>'Invalid JSON.'],400);}catch(PDOException $e){if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();if((int)($e->errorInfo[1]??0)===1451)answer(['error'=>'This member has linked historical business records and cannot be removed. Change the role instead.'],409);error_log('Club discovery: '.$e->getMessage());answer(['error'=>'The member operation could not be completed.'],503);}catch(Throwable $e){if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();error_log('Club discovery: '.$e->getMessage());answer(['error'=>'Club discovery is unavailable. Check the showcase database migration.'],503);}
