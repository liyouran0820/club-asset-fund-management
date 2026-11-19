(() => {
  const words = {
    '社团资产与经费管理': 'Club Asset and Fund Management',
    '社团资产与经费': 'Club Assets and Funds',
    '社团管理': 'Club Management', '社团工作台': 'Club Dashboard', '工作台': 'Dashboard',
    '当前示例账号：': 'Demo account: ', '我的社团': 'My Clubs', '选择社团': 'Choose a Club',
    '当前社团': 'Current Club', '我的职务': 'My Role', '进入工作台': 'Open Dashboard',
    '退出演示': 'Exit Demo', '欢迎回来，': 'Welcome back, ',
    '普通成员': 'Member', '物资负责人': 'Asset Manager', '财务负责人': 'Finance Officer',
    '社长': 'President', '摄影社': 'Photography Club', '桌游社': 'Board Game Club',
    '物品目录': 'Inventory', '物品详情': 'Item Details', '借领申请': 'New Request',
    '借领单': 'Requests', '采购与入库': 'Purchasing and Receiving',
    '报销与付款': 'Reimbursements and Payments', '资产处理': 'Asset Operations',
    '采购': 'Purchasing', '报销': 'Reimbursements',
    '报损记录': 'Damage Reports', '报损及处理': 'Damage Reports and Handling',
    '经费': 'Funds', '收支流水': 'Transactions', '当前余额': 'Current Balance',
    '累计收入': 'Total Income', '累计支出': 'Total Expenses',
    '显示主题': 'Theme', '白天模式': 'Light', '夜间模式': 'Dark', '跟随系统': 'System',
    '切换语言': 'Language', '消息通知': 'Notifications', '暂无新消息': 'No new notifications',
    '有借用申请待审批': 'A borrowing request is awaiting approval',
    '展架借用待办理': 'A display stand request needs processing',
    '有报销单待处理': 'A reimbursement request needs processing',
    '借用单 BR-001 可查看处理进度': 'View borrowing request BR-001',
    '领用单 IS-001 可查看发放结果': 'View supply request IS-001',
    '示例登录说明': 'Demo sign-in help', '登录你的账号': 'Login to your account',
    '邮箱地址': 'Email address', '密码': 'Password', '登录': 'Sign in', '注册': 'Sign up',
    '仅展示，可留空': 'Demo only; optional', '还没有账号？': 'Don’t have an account?',
    '显示或隐藏密码': 'Show or hide password', '在此设备记住示例邮箱': 'Remember my demo email',
    '请输入列表中的示例账号邮箱。': 'Enter one of the listed demo email addresses.',
    '选择示例账号直接进入。演示只识别示例邮箱，不验证密码。':
      'Select a demo account to continue. The demo recognizes sample email addresses and does not validate passwords.',
    '或': 'OR', '跳到主要内容': 'Skip to main content',
    '非消耗品借用': 'Borrow Equipment', '本社团耗材领用': 'Request Club Supplies',
    '申请借用': 'Request Loan', '申请领用': 'Request Supplies', '返回物品目录': 'Back to Inventory',
    '浏览物品': 'Browse Inventory', '查看经费': 'View Funds', '查看收支流水': 'View Transactions',
    '发起跨社团借用': 'Request a Cross-Club Loan', '查看我的借用 BR-001': 'View My Loan BR-001',
    '查看我的领用 IS-001': 'View My Supply Request IS-001', '浏览本社团耗材': 'Browse Club Supplies',
    '审批借用 BR-001': 'Review Loan BR-001', '审批领用 IS-001': 'Review Supply Request IS-001',
    '审批采购 PR-001': 'Review Purchase PR-001', '登记出售 SA-001': 'Record Sale SA-001',
    '审核报销 RE-001': 'Review Reimbursement RE-001', '确认付款示例': 'View Sample Payment',
    '查看提交后的示例': 'View Sample Submission', '返回物品详情': 'Back to Item Details',
    '全部': 'All', '可借物品': 'Equipment', '可领耗材': 'Supplies',
    '品目': 'Item', '所属社团': 'Owning Club', '类别': 'Category', '规格': 'Specification',
    '可用库存': 'Available Stock', '资产编号': 'Asset ID', '存放位置': 'Location', '状态': 'Status',
    '用途': 'Purpose', '计划归还时间': 'Planned Return', '待审批': 'Awaiting Approval',
    '已通过 · 待发放': 'Approved · Awaiting Handover', '已发放 · 待归还': 'Issued · Awaiting Return',
    '已归还 · 损坏': 'Returned · Damaged', '已领用 · 结案': 'Collected · Closed'
  };
  const params = new URLSearchParams(location.search);
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const set = (key, value) => {
    try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch {}
  };
  const read = (key, values, fallback) =>
    [params.get(key), get('club-' + key)].find(value => values.includes(value)) || fallback;
  const languageVersion='club-language-default-v2';
  const migrated=get(languageVersion)==='1';
  let lang = migrated ? ([get('club-lang'),params.get('lang')].find(value=>['zh','en'].includes(value)) || 'en') : 'en';
  set(languageVersion,'1');set('club-lang',lang);
  let theme = read('theme', ['light', 'dark', 'auto'], 'light');
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  window.clubI18n.register(words);
  function withPrefs(href) {
    if (!href || href.startsWith('#')) return href;
    const [path, fragment] = href.split('#');
    const [file, query] = path.split('?');
    if (!file.endsWith('.html') || file.includes(':')) return href;
    const next = new URLSearchParams(query);
    next.set('lang', lang);
    next.set('theme', theme);
    return file + '?' + next + (fragment ? '#' + fragment : '');
  }
  function render() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    const dark = theme === 'dark' || (theme === 'auto' && darkQuery.matches);
    document.documentElement.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
    window.clubI18n.setLanguage(lang);
    const currentUrl=new URL(location.href);currentUrl.searchParams.set('lang',lang);
    history.replaceState(null,'',currentUrl);
    document.querySelectorAll('[data-language-label]').forEach(el => { el.textContent = lang === 'en' ? 'EN' : '中文'; });
    const logo = document.querySelector('[data-brand]');
    if (logo) logo.src = dark ? 'assets/logo-white.svg' : 'assets/logo.svg';
    for (const a of document.querySelectorAll('a[href]')) a.setAttribute('href', withPrefs(a.getAttribute('href')));
  }
  function toggleMenu(button, open) {
    const menu = button.nextElementSibling;
    button.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('show', open);
    if (!open) {
      if (menu.matches(':popover-open')) menu.hidePopover();
      return;
    }
    menu.setAttribute('popover', 'manual');
    Object.assign(menu.style, {
      position: 'fixed', inset: 'auto', margin: '0',
      maxWidth: 'calc(100vw - 16px)', overflowY: 'auto'
    });
    menu.showPopover();
    const anchor = button.getBoundingClientRect();
    const top = anchor.bottom + 4;
    menu.style.top = top + 'px';
    menu.style.left = Math.max(8, Math.min(anchor.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.maxHeight = Math.max(0, innerHeight - top - 8) + 'px';
  }
  function closeMenus() {
    document.querySelectorAll('[data-menu][aria-expanded="true"]').forEach(button => toggleMenu(button, false));
  }
  window.addEventListener('resize', closeMenus);
  window.addEventListener('scroll', () => {
    for (const button of document.querySelectorAll('[data-menu][aria-expanded="true"]')) toggleMenu(button,true);
  }, { passive: true });
  document.addEventListener('click', event => {
    if(event.target.closest('a[aria-disabled="true"]')){event.preventDefault();return;}
    const control = event.target.closest('[data-menu], [data-theme], [data-language], [data-password-toggle]');
    for (const button of document.querySelectorAll('[data-menu]')) {
      if (button !== control && (!button.parentElement.contains(event.target) || control)) toggleMenu(button, false);
    }
    if (!control) return;
    if (control.hasAttribute('data-menu')) { event.preventDefault();toggleMenu(control, control.getAttribute('aria-expanded') !== 'true'); }
    if (control.dataset.theme) { theme = control.dataset.theme; set('club-theme', theme); render(); }
    if (control.dataset.language) { lang = control.dataset.language; set('club-lang', lang); render(); }
    if (control.hasAttribute('data-password-toggle')) {
      const field = document.querySelector('#signin-password');
      field.type = field.type === 'password' ? 'text' : 'password';
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const button of document.querySelectorAll('[data-menu][aria-expanded="true"]')) {
      toggleMenu(button, false);
      button.focus();
    }
  });
  darkQuery.addEventListener('change', render);
  render();
})();
