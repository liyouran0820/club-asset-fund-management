<?php
declare(strict_types=1);

function member_workspace_page(array $user, array $membership, string $page, bool $legacyStorage): ?string {
    $role = $membership['role'];
    $roleLabel = [
        'member' => '普通成员',
        'leader' => '社长',
        'inventory' => '物资负责人',
        'finance' => '财务负责人',
    ][$role] ?? null;
    if ($roleLabel === null) return null;

    $leader = $role === 'leader';
    $inventory = $role === 'inventory';
    $finance = $role === 'finance';
    $purchaseActions = $leader ? [] : ['purchase-request' => '新建采购申请'];
    $purchaseActions['purchase'] = '实际采购登记';
    if ($inventory) $purchaseActions['receipt'] = '新建入库';
    $assetActions = $leader || $inventory ? ['damage' => '新建报损'] : [];
    if ($leader) $assetActions['sale'] = '登记出售';

    $navigation = [
        'dashboard' => ['工作台', 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8', []],
        'assets' => ['物品目录', 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10', []],
        'requests' => ['借领', 'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4', [
            'borrow' => '新建借用',
            'issue' => '新建领用',
        ]],
        'purchase' => [
            $leader || $inventory ? '采购与入库' : '采购',
            'M3 3h2l2 12h11l3-9H6M9 19h.01M17 19h.01',
            $purchaseActions,
        ],
        'reimbursement' => [
            $leader || $finance ? '报销与付款' : '报销',
            'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 7h6M9 11h6M9 15h3',
            ['reimburse' => '新建报销'],
        ],
        'asset-service' => [
            $leader || $inventory ? '报损及处理' : '报损记录',
            'M14 6a4 4 0 0 0-5 5l-6 6a2 2 0 0 0 4 4l6-6a4 4 0 0 0 5-5l-3 3-4-4z',
            $assetActions,
        ],
    ];
    if ($leader) {
        $navigation['members'] = ['成员管理', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M17 11h6', []];
    }
    if ($leader || $finance) {
        $navigation['funds'] = [
            '经费',
            'M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v12H6a3 3 0 0 1-3-3V6M16 14h4',
            $finance ? ['fund' => '登记收支'] : [],
        ];
    }

    $assetDetail = $page === 'asset-detail';
    if ($assetDetail) $page = 'assets';
    if (!isset($navigation[$page])) return null;

    $escape = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $asset = static fn (string $path): string => $escape(app_url('/assets/'.$path));
    $name = $escape($user['full_name']);
    preg_match('/\A./us', $user['full_name'], $initial);
    $club = $escape($membership['club_name']);
    $pageUrl = static fn (string $section, array $params = []): string => $escape(member_workspace_url($membership['club_id'], $section, $params));
    $workspace = $escape(app_url('/workspace.html?club='.rawurlencode($membership['club_id'])));
    $title = $page === 'dashboard' ? '社团工作台' : $navigation[$page][0];
    $create = implode(',', array_keys($navigation[$page][2]));

    ob_start();
    ?>
<!doctype html>
<html lang="en">
<head>
  <link rel="icon" type="image/png" href="<?= $asset('club-mark.png?v=20261127-brand') ?>">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= $title ?> · 社团资产与经费</title>
  <link rel="stylesheet" href="<?= $asset('css/tabler.min.css') ?>">
  <link rel="stylesheet" href="<?= $asset('css/workspace-flat.css?v=20261124-merged') ?>">
  <script defer src="<?= $asset('club-i18n.js?v=20261130-inventory-workflows') ?>"></script>
  <script defer src="<?= $asset('project-ui.js?v=20261123-member-links') ?>"></script>
  <script defer src="<?= $asset('club-auth.js?v=20261125-two-cover-types') ?>"></script>
  <script defer src="<?= $asset('club-docx.js?v=20261119-notifications-18') ?>"></script>
  <script defer src="<?= $asset('club-forms.js?v=20261130-loan-search') ?>"></script>
  <link rel="stylesheet" href="<?= $asset('css/club-discovery.css?v=20261125-cartoon-buttons') ?>">
  <script defer src="<?= $asset('club-discovery.js?v=20261126-rejection-notes') ?>"></script>
  <script defer src="<?= $asset('workspace-motion.js?v=20261124-merged') ?>"></script>
  <link rel="stylesheet" href="<?= $asset('css/site-muted.css?v=20261127-r2') ?>">
</head>
<body<?= $page === 'dashboard' ? '' : ' class="site-muted"' ?>>
  <a class="visually-hidden-focusable" href="#main">跳到主要内容</a>
  <div class="page">
    <header class="navbar navbar-expand-md" data-bs-theme="dark">
      <div class="container-xl d-flex justify-content-between gap-2 flex-wrap">
        <a class="navbar-brand" href="<?= $pageUrl('dashboard') ?>"><img src="<?= $asset('club-mark.png?v=20261127-brand') ?>" width="36" height="36" class="me-2" alt="" aria-hidden="true"><span>社团资产与经费</span></a>
        <div class="navbar-nav flex-row flex-wrap justify-content-end align-items-center ms-auto gap-3">
          <div class="nav-item dropdown">
            <button type="button" class="nav-link position-relative" data-menu aria-expanded="false" aria-label="显示主题" title="显示主题">
              <svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 11 8 8 0 0 1-9-11z"/></svg>
            </button>
            <div class="dropdown-menu dropdown-menu-end">
              <button type="button" class="dropdown-item" data-theme="light">白天模式</button>
              <button type="button" class="dropdown-item" data-theme="dark">夜间模式</button>
              <button type="button" class="dropdown-item" data-theme="auto">跟随系统</button>
            </div>
          </div>
          <div class="nav-item dropdown">
            <button type="button" class="nav-link position-relative" data-menu aria-expanded="false" aria-label="消息通知" title="消息通知">
              <svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>
            </button>
            <div class="dropdown-menu dropdown-menu-end">
              <h6 class="dropdown-header">消息通知</h6>
              <span class="dropdown-item-text text-secondary" data-live-notifications>暂无新消息</span>
            </div>
          </div>
          <div class="nav-item dropdown">
            <button type="button" class="nav-link position-relative" data-menu aria-expanded="false" aria-label="切换语言" title="切换语言">
              <span data-language-label>中文</span>
            </button>
            <div class="dropdown-menu dropdown-menu-end">
              <button type="button" class="dropdown-item" data-language="zh">中文</button>
              <button type="button" class="dropdown-item" data-language="en">English</button>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="avatar avatar-sm bg-blue-lt"><?= $escape($initial[0] ?? '?') ?></span>
            <div>
              <div><?= $name ?></div>
              <div class="small text-secondary"><?= $club ?> · <?= $roleLabel ?></div>
            </div>
          </div>
          <a href="<?= $escape(app_url('/my-clubs.html')) ?>" class="btn btn-outline-secondary btn-sm">我的社团</a>
          <a href="<?= $escape(app_url('/index.html')) ?>" class="btn btn-outline-secondary btn-sm" data-logout>退出登录</a>
        </div>
      </div>
    </header>
    <header class="navbar navbar-expand" data-bs-theme="dark">
      <div class="container-xl">
        <nav class="navbar-collapse" aria-label="业务导航">
          <ul class="navbar-nav flex-wrap">
            <?php foreach ($navigation as $section => [$label, $icon, $actions]): ?>
              <?php $dropdown = !in_array($section, ['dashboard','members'], true); ?>
              <li class="nav-item<?= $dropdown ? ' dropdown' : '' ?><?= $section === $page ? ' active' : '' ?>">
                <a class="nav-link<?= $dropdown ? ' dropdown-toggle' : '' ?>"
                   href="<?= $dropdown ? '#nav-'.$section : $pageUrl($section) ?>"
                   <?php if ($dropdown): ?>data-menu role="button" aria-haspopup="true" aria-expanded="false"<?php endif; ?>>
                  <span class="nav-link-icon d-md-none d-lg-inline-block">
                    <svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="<?= $icon ?>"/></svg>
                  </span>
                  <span class="nav-link-title"><?= $label ?></span>
                </a>
                <?php if ($dropdown): ?>
                  <div class="dropdown-menu" id="nav-<?= $section ?>">
                    <a class="dropdown-item" href="<?= $section === 'requests' ? $pageUrl($section, ['tab'=>'records']) : $pageUrl($section) ?>"><?= $section === 'requests' ? '借领记录' : '查看全部' ?></a>
                    <?php if ($actions): ?><div class="dropdown-divider"></div><?php endif; ?>
                    <?php foreach ($actions as $action => $actionLabel): ?>
                      <a class="dropdown-item" href="<?= $pageUrl($section, ['create'=>$action]) ?>" data-create-action="<?= $action ?>"><?= $actionLabel ?></a>
                    <?php endforeach; ?>
                  </div>
                <?php endif; ?>
              </li>
            <?php endforeach; ?>
          </ul>
        </nav>
      </div>
    </header>
    <div class="page-wrapper">
      <main id="main" class="page-body" data-page="<?= $page ?>" data-role="<?= $role ?>"
            data-club="<?= $club ?>" data-actor="<?= $name ?>" data-create="<?= $create ?>"
            data-club-id="<?= $escape($membership['club_id']) ?>" data-actor-id="<?= $escape((string)$user['user_id']) ?>"
            <?= $legacyStorage ? 'data-legacy-storage' : '' ?>>
        <div class="container-xl">
          <div class="page-header d-print-none mt-0 mb-3">
            <h1 class="page-title"><?= $title ?></h1>
          </div>
          <?php if ($assetDetail): ?>
            <a class="btn btn-outline-primary mb-3" href="<?= $pageUrl('assets') ?>">返回物品目录</a>
          <?php endif; ?>
        </div>
        <section id="club-records" class="container-xl mt-3<?= $page === 'requests' ? ' px-3' : '' ?>"
                 aria-label="<?= $page === 'requests' ? '借领' : '本次新建单据' ?>"></section>
      </main>
    </div>
  </div>
</body>
</html>
    <?php
    return (string)ob_get_clean();
}
