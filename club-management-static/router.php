<?php
declare(strict_types=1);
require __DIR__.'/api/bootstrap.php';
$root=__DIR__;
$requestPath=rawurldecode(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH) ?: '/');
$path=substr($requestPath,strlen(app_url('')));
$query=isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING']!==''?'?'.$_SERVER['QUERY_STRING']:'';
header('X-Content-Type-Options: nosniff');header('Referrer-Policy: same-origin');
if(str_contains($path,"\0") || str_contains($path,'\\') || in_array('..',explode('/',$path),true)){http_response_code(400);exit;}
if($path===''){header('Location: '.app_url('/').$query);exit;}
if($path==='/login.html'){header('Location: '.app_url('/index.html').$query);exit;}
if($path==='/api/auth.php'){require __DIR__.'/api/auth.php';return true;}
$assetTypes=['css'=>'text/css','js'=>'text/javascript','svg'=>'image/svg+xml','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','webp'=>'image/webp','woff'=>'font/woff','woff2'=>'font/woff2','ico'=>'image/x-icon'];
if(preg_match('#^/assets/[a-zA-Z0-9_./-]+\.([a-z0-9]+)$#',$path,$asset) && isset($assetTypes[$asset[1]])){
    $file=$root.$path;
    if(!is_file($file)){http_response_code(404);exit('Not found');}
    if(PHP_SAPI==='cli-server' && realpath($_SERVER['DOCUMENT_ROOT'].$requestPath)===realpath($file))return false;
    header('Content-Type: '.$assetTypes[$asset[1]]);readfile($file);return true;
}
if(!str_ends_with($path,'.html') && $path!=='/'){http_response_code(404);exit('Not found');}
start_session();header('Cache-Control: no-store');
$entry=$path==='/' || $path==='/index.html';
$public=$entry || $path==='/register.html';
$user=current_user();
if($entry && $user){header('Location: '.app_url('/my-clubs.html'));exit;}
if($entry)$path='/index.html';
if(!$public && !$user){header('Location: '.app_url('/index.html'));exit;}
if(!$public) {
    if(str_ends_with($path,'/my-clubs.html')){$path='/my-clubs.html';}
    else {
        $allowed=false;
        foreach(memberships((int)$user['user_id']) as $membership) {
            $base=membership_path($user,$membership);
            if($base===null)continue;
            if(str_starts_with($path,$base) && in_array(substr($path,strlen($base)),['dashboard.html','assets.html','asset-detail.html','requests.html','asset-request.html','purchase.html','reimbursement.html','asset-service.html','funds.html'],true)) {
                if(str_ends_with($path,'/funds.html') && !in_array($membership['role'],['leader','finance'],true))continue;
                $allowed=true;break;
            }
        }
        if(!$allowed){http_response_code(403);header('Content-Type: text/html; charset=utf-8');echo '<!doctype html><html lang="en"><title>Access denied</title><link rel="stylesheet" href="'.app_url('/assets/css/tabler.min.css').'"><body class="page page-center"><div class="container-tight text-center"><h1>Access denied</h1><p>This page is not available to your account.</p><a class="btn btn-primary" href="'.app_url('/my-clubs.html').'">My clubs</a></div></body></html>';exit;}
    }
}
$file=$root.$path;
if(!is_file($file)){http_response_code(404);exit('Not found');}
header('Content-Type: text/html; charset=utf-8');readfile($file);return true;
