<?php
declare(strict_types=1);
require_once __DIR__.'/http.php';
begin_api_response();
function reply(array $data,int $status=200): never {send_api_json($data,$status);}
try {
    require_once __DIR__.'/bootstrap.php';
    start_session();
    $action=$_GET['action'] ?? 'me';
    if($_SERVER['REQUEST_METHOD']==='GET' && $action==='me') {
        $csrf=$_SESSION['csrf'];
        session_write_close();
        $user=current_user();$list=$user?memberships((int)$user['user_id']):[];
        foreach ($list as &$membership) {
            $clubId = rawurlencode($membership['club_id']);
            $membership['url'] = member_workspace_url($membership['club_id']);
            $membership['workspaceUrl'] = app_url('/workspace.html?club='.$clubId);
        }
        unset($membership);
        reply(['user'=>$user,'memberships'=>$list,'systemAdmin'=>$user !== null && is_system_admin((int)$user['user_id']),'csrf'=>$csrf]);
    }
    if($_SERVER['REQUEST_METHOD']!=='POST')reply(['error'=>'Method not allowed.'],405);
    if(!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '','application/json'))reply(['error'=>'JSON request required.'],415);
    if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))reply(['error'=>'Your session expired. Refresh the page and try again.'],403);
    $input=json_decode(file_get_contents('php://input'),true,512,JSON_THROW_ON_ERROR);
    if($action==='logout') {
        $_SESSION=[];session_destroy();setcookie(session_name(),'', ['expires'=>time()-3600,'path'=>'/','httponly'=>true,'samesite'=>'Lax']);reply(['ok'=>true]);
    }
    if($action==='register') {
        $name=trim((string)($input['name'] ?? ''));$email=strtolower(trim((string)($input['email'] ?? '')));$password=(string)($input['password'] ?? '');
        if($name==='' || strlen($name)>240)reply(['error'=>'Enter a name of up to 80 characters.'],422);
        if(!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($email)>190)reply(['error'=>'Enter a valid email address.'],422);
        if($email===SYSTEM_ADMIN_EMAIL)reply(['error'=>'This email is reserved for the system administrator.'],409);
        if(strlen($password)<8 || strlen($password)>72)reply(['error'=>'Use a password between 8 and 72 characters.'],422);
        if($password!==($input['confirm'] ?? ''))reply(['error'=>'The passwords do not match.'],422);
        try {insert_account($name,$email,password_hash($password,PASSWORD_DEFAULT),'user-'.bin2hex(random_bytes(12)));}
        catch(PDOException $e){if($e->getCode()==='23000')reply(['error'=>'This email address is already registered.'],409);throw $e;}
        reply(['ok'=>true],201);
    }
    if($action==='login') {
        if(($_SESSION['attempts'] ?? 0)>=10 && time()-($_SESSION['attempt_time'] ?? 0)<60)reply(['error'=>'Too many attempts. Try again in one minute.'],429);
        if(time()-($_SESSION['attempt_time'] ?? 0)>=60)$_SESSION['attempts']=0;
        $login=strtolower(trim((string)($input['email'] ?? '')));$password=(string)($input['password'] ?? '');
        $adminLogin=$login===SYSTEM_ADMIN_LOGIN;
        $email=$adminLogin?SYSTEM_ADMIN_EMAIL:$login;
        $q=db()->prepare('SELECT user_id,password_hash FROM student_user_accounts WHERE email=?');$q->execute([$email]);$user=$q->fetch();
        $admin = $user && is_system_admin((int)$user['user_id']);
        $importedPassword = $admin && $email === SYSTEM_ADMIN_EMAIL && verify_imported_admin_password($password, $user['password_hash']);
        if(!$user || (!$importedPassword && !password_verify($password,$user['password_hash'])) || ($adminLogin && !$admin)){$_SESSION['attempts']=($_SESSION['attempts'] ?? 0)+1;$_SESSION['attempt_time']=time();reply(['error'=>'Incorrect login or password.'],401);}
        if ($importedPassword) {
            $upgrade = db()->prepare('UPDATE student_user_accounts SET password_hash=? WHERE user_id=? AND password_hash=?');
            $upgrade->execute([password_hash($password, PASSWORD_DEFAULT), $user['user_id'], $user['password_hash']]);
        }
        session_regenerate_id(true);$_SESSION['user_id']=(int)$user['user_id'];$_SESSION['attempts']=0;$_SESSION['csrf']=bin2hex(random_bytes(32));
        if(!empty($input['remember']))setcookie(session_name(),session_id(),['expires'=>time()+604800,'path'=>'/','httponly'=>true,'samesite'=>'Lax']);
        reply(['ok'=>true,'redirect'=>app_url($admin?'/admin.html':'/my-clubs.html')]);
    }
    reply(['error'=>'Unknown action.'],404);
} catch(JsonException $e){reply(['error'=>'Invalid request.'],400);}
catch(DatabaseConfigurationException $e){error_log('Club auth: '.$e->getMessage());reply(['error'=>'The website database is not configured. Please contact the site administrator.'],503);}
catch(Throwable $e){error_log('Club auth: '.$e->getMessage());reply(['error'=>'The account service is unavailable. Please try again later.'],503);}
