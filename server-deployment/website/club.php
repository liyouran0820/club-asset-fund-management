<?php
declare(strict_types=1);

require_once __DIR__.'/api/bootstrap.php';
require_once __DIR__.'/api/member-workspace.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

start_session();
session_write_close();
$user = current_user();
if ($user === null) {
    header('Location: '.app_url('/index.html'));
    exit;
}

$club = $_GET['club'] ?? '';
$page = $_GET['page'] ?? 'dashboard';
if (!is_string($club) || !preg_match('/\A[A-Z]{2}[0-9]{4}\z/', $club) ||
    !is_string($page) || !preg_match('/\A[a-z-]+\z/', $page)) {
    http_response_code(404);
    exit('Club workspace not found.');
}

$membership = club_membership((int)$user['user_id'], $club);
if ($membership !== null) {
    $html = member_workspace_page($user, $membership, $page, !project_memberships());
    if ($html !== null) {
        echo $html;
        exit;
    }
}

http_response_code(403);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Access denied</title>
  <link rel="stylesheet" href="<?= app_url('/assets/css/tabler.min.css') ?>">
</head>
<body class="page page-center">
  <div class="container-tight text-center">
    <h1>Access denied</h1>
    <p>This page is not available to your account.</p>
    <a class="btn btn-primary" href="<?= app_url('/my-clubs.html') ?>">My clubs</a>
  </div>
</body>
</html>
