(async () => {
  const page = document.querySelector('main[data-page]');
  if (!page || page.dataset.page==='members') return;
  const { actor, actorId, club, clubId, role } = page.dataset;
  const recordStorage = 'club-user-created-records-v2';
  const clubStorage = recordStorage+':'+clubId;
  const databaseInventory = true;
  const catalogPage = ['assets','asset-detail'].includes(page.dataset.page);
  const requestsPage = page.dataset.page==='requests';
  const localCatalog = false;
  if(databaseInventory && new URLSearchParams(location.search).get('catalog')==='local') {
    const url=new URL(location.href);url.searchParams.set('catalog','own');history.replaceState(null,'',url);
  }
  const sharedCatalog = databaseInventory && !localCatalog;
  const legacyStorage = false;
  const identity = {actor,actorId};
  let pendingJoinApplications=[];
  const sameActor = (left,right) => left.actorId && right.actorId
    ? left.actorId === right.actorId
    : legacyStorage && left.actor === right.actor;
  const isActor = record => sameActor(record,identity);
  const storageSuffix = legacyStorage ? '' : ':'+clubId;
  const scope = recordStorage+storageSuffix;
  const eventsScope='club-record-events-v1'+storageSuffix;
  const inboxScope='club-inbox-v1:'+encodeURIComponent(legacyStorage ? actor+'|'+club : actorId+'|'+clubId);
  const assetRoot = new URL('./', document.currentScript.src);
  let serverSnapshot=[],serverEvents=[],serverInbox={messages:[],states:{}},workflowBusy=false;
  let workflowQueue=Promise.resolve(),inboxSaveTimer,documentGeneration=0,requestDocumentLoad;
  async function businessRequest(action, data) {
    const endpoint=new URL('../api/workflows.php',assetRoot);endpoint.searchParams.set('action',action);
    const options={cache:'no-store'};
    if(data) {
      const authResponse=await fetch(new URL('../api/auth.php?action=me',assetRoot),{cache:'no-store'});
      const session=await authResponse.json();if(!session.user)throw Error('Please sign in again.');
      options.method='POST';options.headers={'Content-Type':'application/json','X-CSRF-Token':session.csrf};options.body=JSON.stringify({club:clubId,...data});
    }else endpoint.searchParams.set('club',clubId);
    const response=await fetch(endpoint,options);let result;
    try { result=await response.json(); }catch { throw Error('The business service returned an invalid response.'); }
    if(!response.ok || result.ok!==true) {
      throw Object.assign(Error(result.error || 'The database request failed.'),{status:response.status});
    }
    return result;
  }
  function applyServer(result) {
    records=readRecords(JSON.stringify(result.records));serverSnapshot=structuredClone(records);serverEvents=result.events || [];
    serverInbox=result.inbox || {messages:[],states:{}};
    documentGeneration++;
  }
  async function reloadDocuments(){applyServer(await businessRequest('list'));}
  function loadRequestDocuments() {
    if (!requestDocumentLoad) {
      const generation=documentGeneration;
      requestDocumentLoad=businessRequest('list').then(result=>{
        if (generation===documentGeneration) applyServer(result);
      }).finally(()=>{requestDocumentLoad=null;});
    }
    return requestDocumentLoad;
  }

  function workspaceHref(section, params = location.search) {
    const url = new URL('../club.php', assetRoot);
    url.search = new URLSearchParams(params);
    url.searchParams.set('club', clubId);
    url.searchParams.set('page', section);
    return url.href;
  }
  window.clubI18n?.register({
    '今天你要和我们一起创造什么？':'What will you build with us today?',
    '此工作台的单据保存在当前浏览器。':'Documents in this workspace are saved in this browser.',
    '正在读取物品目录…':'Loading inventory…',
    '无法读取数据库库存。':'Unable to load inventory from the database.',
    '当前数据库缺少库存业务表。':'The configured database is missing the inventory tables.',
    '库存分页':'Inventory pages',
    '报废档案':'Written-off Assets',
    '已报废':'Written Off',
    '浏览器库存':'Browser Inventory',
    '待同步入库':'Stock Receipt Pending Sync',
    '驳回理由':'Rejection Reason',
    '申报归还状态':'Declare Return Condition',
    '物品状态':'Item Condition',
    '验收归还':'Inspect Return',
    '成员申报状态':'Member Reported Condition',
    '归还申报状态':'Reported Return Condition',
    '验收确认状态':'Verified Return Condition',
    '归还说明（可选）':'Return Notes (optional)',
    '验收说明（可选）':'Inspection Notes (optional)',
    '申报是否一致':'Declaration Matches Inspection',
    '一致':'Matches',
    '已更正':'Corrected',
    '完好':'Intact',
    '损坏':'Damaged',
    '丢失':'Lost',
    '驳回申请':'Decline Application',
    '驳回采购申请':'Decline Purchase Application',
    '已申请待审批':'Reserved · Pending Approval',
    '待发放':'Awaiting Handover',
    '借出中':'On Loan',
    '该资产已不可借，请重新选择':'This asset is no longer available. Please select another.',
    '该耗材已不可领用，请重新选择':'This supply is no longer available. Please select another.',
    '申领耗材':'Request Supplies',
    '借领记录':'Borrowing and Supply Records',
    '选择物品':'Select an Item',
    '库存范围':'Inventory Scope',
    '跨社团':'Other Clubs',
    '申请信息':'Application Details',
    '搜索结果':'Search Results',
    '搜索':'Search',
    '请选择物品。':'Select an item to continue.',
    '正在查询物品…':'Searching inventory…',
    '正在核对所选资产…':'Checking the selected asset…',
    '暂无符合条件的可用物品。':'No available items match your search.',
    '库存查询失败，请重试。':'Inventory search failed. Try again.',
    '加载更多':'Load More',
    '重试':'Retry',
    '正在载入借领记录…':'Loading borrowing and supply records…',
    '借领记录加载失败，请重试。':'Could not load borrowing and supply records. Try again.',
    '找不到这张借领单据。':'This borrowing or supply record was not found.',
    '正在载入消息…':'Loading notifications…',
    '消息加载失败，请重新打开通知。':'Could not load notifications. Reopen the menu to retry.',
    '上一页':'Previous',
    '下一页':'Next',
  });
  const databaseStatuses = {
    available:'可借', on_loan:'已发放', available_for_issue:'可领用', issued:'已领用',
    under_repair:'维修中', written_off:'已报废', sold:'已出售',
    reserved_pending:'已申请待审批', reserved_approved:'待发放',
  };
  let catalog, availability, inventoryError;
  let formStock = [];
  async function fetchLoanStock(type, scope, filters, signal) {
    const endpoint=new URL('../api/management.php',assetRoot);
    endpoint.search=new URLSearchParams({
      action:'inventory',club:clubId,catalog:scope,
      loan:type,...filters,
    });
    const response=await fetch(endpoint,{cache:'no-store',signal});
    const {rows,more}=await response.json();
    if (!response.ok || !Array.isArray(rows)) throw Error('库存查询失败，请重试。');
    return {rows:rows.map(item=>({id:item.asset_id,club:item.club_name,clubId:item.club_id,name:item.item_name,scope})),more};
  }
  async function loadFormStock() {
    const items = [];
    for (const section of ['own','cross']) {
      let offset = 0, more;
      do {
        const endpoint = new URL('../api/management.php', assetRoot);
        endpoint.searchParams.set('action','inventory');
        endpoint.searchParams.set('club',clubId);
        endpoint.searchParams.set('catalog',section);
        endpoint.searchParams.set('offset',String(offset));
        const response = await fetch(endpoint,{cache:'no-store'});
        const result = await response.json();
        if (!response.ok) throw Error(result.error || '无法读取数据库库存。');
        items.push(...result.rows.map(item=>({
          id:item.asset_id,club:item.club_name,name:item.item_name,
          kind:item.consumption_type==='consumable'?'消耗品':'非消耗品',
          status:databaseStatuses[item.status],location:item.storage_location || '—',
        })));
        offset += result.rows.length;
        more = result.more;
        if (more && !result.rows.length) throw Error('无法读取数据库库存。');
      } while (more);
    }
    formStock = items;
  }
  async function loadDatabaseInventory() {
    const endpoint = new URL('../api/management.php', assetRoot);
    endpoint.searchParams.set('action','inventory');
    endpoint.searchParams.set('club',clubId);
    const params = new URLSearchParams(location.search);
    const stateFilter=catalogPage?params.get('status'):null;
    if (catalogPage) {
      for (const key of ['catalog','asset','q','kind','status','offset']) {
        if (params.has(key) && !(stateFilter && (key==='offset' || (key==='status' && stateFilter!=='sold')))) endpoint.searchParams.set(key,params.get(key));
      }
    } else {
      endpoint.searchParams.set('summary','1');
    }
    try {
      const response = await fetch(endpoint,{cache:'no-store'});
      const result = await response.json();
      if (!response.ok) throw Error(result.error || '无法读取数据库库存。');
      if(catalogPage && stateFilter && !params.has('asset')) {
        let offset=result.rows.length;
        while(result.more) {
          endpoint.searchParams.set('offset',String(offset));
          const nextResponse=await fetch(endpoint,{cache:'no-store'}),next=await nextResponse.json();
          if(!nextResponse.ok || (next.more && !next.rows.length))throw Error(next.error || '无法读取数据库库存。');
          result.rows.push(...next.rows);offset+=next.rows.length;result.more=next.more;
        }
      }
      if (catalogPage) {
        catalog = {
          items:result.rows.map(item=>({
            id:item.asset_id, club:item.club_name, name:item.item_name,
            kind:item.consumption_type==='consumable'?'消耗品':'非消耗品',
            status:databaseStatuses[item.status], location:item.storage_location || '—',
          })),
          more:result.more,
          total:result.total,
        };
        if(stateFilter && !params.has('asset')) {
          const matched=inventory(catalog.items).filter(item=>{
            const available=['可借','可领用'].includes(item.status);
            return stateFilter==='available'?available:stateFilter==='unavailable'?!available:item.status===databaseStatuses[stateFilter==='available_only'?'available':stateFilter];
          });
          const offset=Math.max(0,Number.parseInt(params.get('offset'),10)||0);
          catalog={items:matched.slice(offset,offset+25),more:matched.length>offset+25,total:matched.length};
        }
      } else {
        await loadFormStock();
        const own=inventory().filter(item=>item.club===club);
        availability={available:own.filter(item=>item.status==='可借').length,available_for_issue:own.filter(item=>item.status==='可领用').length};
      }
      inventoryError=null;
    } catch (error) {
      inventoryError = error instanceof SyntaxError || error instanceof TypeError ? '无法读取数据库库存。' : error.message;
    }
    renderRecords();
  }
  const region = document.querySelector('#club-records');
  const fields = {
    borrow: ['借用申请单', 'BR', [['用途'], ['计划归还时间', 'datetime-local']]],
    issue: ['耗材领用申请单', 'IS', [['用途']]],
    'purchase-request': ['采购申请单', 'PR', [['拟采购内容'], ['用途'], ['预计金额', 'money']]],
    purchase: ['采购单', 'PO', [['采购日期', 'date']]],
    receipt: ['入库单', 'IN', [['采购单号', 'orders'], ['入库位置']]],
    reimburse: ['报销单', 'RE', [['采购单号', 'orders'], ['申请金额', 'money'], ['发票号码'], ['发票图片', 'image']]],
    damage: ['报损记录', 'DM', [['资产编号','damage-stock'], ['问题类型','damage-kind'], ['损坏或丢失说明']]],
    repair: ['维修工单', 'RP', [['关联报损记录','damage-report'], ['故障描述'], ['处理说明']]],
    sale: ['出售记录', 'SA', [['资产编号','sale-stock'], ['出售时间', 'datetime-local'], ['售价（元）','money'], ['买方备注']]],
    fund: ['经费流水', 'FT', [['方向', 'direction'], ['收支类别'], ['实际收付金额', 'money'], ['摘要']]]
  };
  const title = {
    borrow:'新建借用',issue:'新建领用','purchase-request':'新建采购申请',purchase:'实际采购登记',
    receipt:'新建入库',reimburse:'新建报销',damage:'新建报损',
    repair:'转维修',sale:'登记出售',fund:'登记收支'
  };
  const categories = {
    'asset-request':['borrow','issue'], requests:['borrow','issue'], purchase:['purchase-request','purchase','receipt'],
    reimbursement:['reimburse'],'asset-service':['damage','repair','sale'],funds:['fund']
  };
  let records = [];
  const isLoan = r => ['borrow','issue'].includes(r.type);
  const orderLabel = type => type==='borrow' ? '借用单' : '领用单';
  const labelFor = r => r.type==='join' ? '入社申请' : r.document==='execution' ? orderLabel(r.type) : fields[r.type][0];
  function makeOrder(request,status='待发放') {
    return {...request,id:(request.type==='borrow'?'LO-':'IO-')+request.id,
      applicationId:request.id,document:'execution',status};
  }
  function readRecords(raw) {
    const data=JSON.parse(raw || '[]').flatMap(r => {
      if (r.type==='damage' && r.rows?.some(([key,value])=>key==='问题类型' && value==='丢失')) r.status='已丢失';
      if (r.type==='damage' && r.status==='已确认报损') r.status='已损坏';
      if (r.type==='sale')r.status='已出售';
      if (r.type==='damage' && (!r.status || r.status==='待处理')) r.status='已报损待确认';
      if (!isLoan(r) || r.document) return [r];
      const application={...r,document:'application'};
      for (const key of ['returnedAt','returnedAtIso','inspector']) delete application[key];
      if (!r.status || ['待审批','已驳回','已撤回'].includes(r.status)) return [application];
      application.status='已通过';
      return [application,makeOrder(r,r.status==='已通过'?'待发放':r.status)];
    });
    syncDamageLoans(data);
    return data;
  }
  function relatedLoans(report,data=records) {
    const loanId=report.loanId || report.rows?.find(([key])=>key==='关联借用单')?.[1];
    return data.filter(r=>r.type==='borrow' && r.document==='execution' &&
      (r.id===loanId || r.damageId===report.id));
  }
  function reporterClubOf(report,data=records) { return report.reporterClub || relatedLoans(report,data).find(loan=>sameActor(loan,report))?.club || report.club; }
  function syncDamageLoans(data) {
    for (const report of data.filter(r=>r.type==='damage')) {
      for (const loan of relatedLoans(report,data)) {
        loan.damageId=report.id;
        if (report.status==='已丢失') loan.status='丢失';
        else if (report.status==='已损坏') loan.status='已损坏';
        else if (report.status==='已修复') {
          loan.status='已归还';
          loan.returnedAtIso ||= report.resolvedAt || new Date().toISOString();
        } else if(loan.status!=='待归还验收') loan.status='已报损待确认';
      }
    }
  }
  // Retain a recovery copy of former demo data; it is never used as live business state.
  try {
    const legacy=localStorage.getItem(scope);
    if(legacy && legacy!=='[]' && !localStorage.getItem('club-legacy-backup-20261126:'+clubId))localStorage.setItem('club-legacy-backup-20261126:'+clubId,legacy);
  } catch {}
  if (!requestsPage) {
    try { await reloadDocuments(); }
    catch(error) {
      region.replaceChildren();const message=document.createElement('div');message.className='alert alert-danger';message.textContent=error.message;region.append(message);
      document.querySelectorAll('[data-create-action]').forEach(link=>{link.classList.add('disabled');link.setAttribute('aria-disabled','true');});return;
    }
  }
  const create = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const action = (label, cls = 'btn btn-primary') => {
    const b = create('button', cls, label); b.type = 'button'; return b;
  };
  function validateForm(form,message) {
    const invalid=[...form.elements].find(field=>field.willValidate && !field.validity.valid);
    if (!invalid) return true;
    message.textContent='请检查此字段：'+(invalid.getAttribute('aria-label') || invalid.closest('label')?.textContent || '');
    message.hidden=false;
    invalid.focus();
    return false;
  }
  const recordPanel=create('div');
  const recordList=create('div');
  const feedback=create('div','alert alert-danger mb-3');
  const requestTabs=new Map(),requestEditors=new Map();
  let currentRequestTab,requestView=0;
  feedback.setAttribute('role','alert');
  feedback.hidden=true;
  region.append(recordPanel,feedback,recordList);
  let dismissActionReview;
  function notify(message) {
    feedback.classList.remove('alert-success');feedback.classList.add('alert-danger');
    feedback.textContent=message;
    feedback.hidden=false;
    feedback.scrollIntoView({block:'nearest'});
  }
  function displayCard(card,focus=true) {
    dismissActionReview?.();
    feedback.hidden=true;
    recordPanel.replaceChildren(...(card?[card]:[]));
    if (!card || !focus) return;
    const heading=card.querySelector('h2');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    card.scrollIntoView({block:'start'});
  }
  function requestTabHref(tab) {
    const params=new URLSearchParams();
    if (tab==='records') params.set('tab','records');
    if (tab==='issue') params.set('create','issue');
    const language=new URLSearchParams(location.search).get('lang');
    if (language) params.set('lang',language);
    return workspaceHref('requests',params);
  }
  function selectRequestTab(tab,{asset=null,scope='cross',documentId=null,source=null,saved=null,updateUrl=false}={}) {
    const view=++requestView;
    currentRequestTab=tab;
    if (updateUrl) history.replaceState(null,'',requestTabHref(tab));
    for (const [key,link] of requestTabs) {
      link.classList.toggle('active',key===tab);
      if (key===tab) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    recordList.hidden=tab!=='records';
    if (tab!=='records') {
      if (!asset && !source && requestEditors.has(tab)) displayCard(requestEditors.get(tab),false);
      else void open(tab,null,source,asset,scope);
      return;
    }
    displayCard();
    if (saved) {showUpdatedRecord(saved);return;}
    if (documentGeneration) renderRecords();
    else {
      const loading=create('div','alert alert-info','正在载入借领记录…');
      loading.setAttribute('role','status');recordList.replaceChildren(loading);
    }
    void loadRequestDocuments().then(()=>{
      if (view!==requestView) return;
      renderRecords();renderToolbar();
      if (!documentId) return;
      const record=records.find(item=>item.id===documentId && isLoan(item) && canViewRecord(item));
      if (record) showRecord(record);
      else notify('找不到这张借领单据。');
    }).catch(()=>{
      if (view!==requestView) return;
      const retry=action('重试','btn btn-outline-danger btn-sm');
      retry.addEventListener('click',()=>selectRequestTab('records',{documentId}));
      const error=create('div','alert alert-danger d-flex flex-wrap align-items-center gap-2');
      error.setAttribute('role','alert');error.append(create('span','','借领记录加载失败，请重试。'),retry);
      if (documentGeneration) recordList.prepend(error);
      else recordList.replaceChildren(error);
    });
  }
  function setupRequestTabs(params) {
    const nav=create('nav','nav nav-tabs flex-wrap gap-3 mb-4 d-print-none');
    nav.setAttribute('aria-label','借领');
    for (const [key,label] of [['borrow','申请借用'],['issue','申领耗材'],['records','借领记录']]) {
      const link=create('a','nav-link',label);
      link.href=requestTabHref(key);
      link.addEventListener('click',event=>{
        if (event.button!==0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();selectRequestTab(key,{updateUrl:true});
      });
      requestTabs.set(key,link);nav.append(link);
    }
    region.prepend(nav);
    const documentId=params.get('document');
    const tab=documentId || params.get('tab')==='records'?'records':params.get('create')==='issue'?'issue':'borrow';
    const asset=params.get('asset');
    const catalog=params.get('catalog');
    const scope=catalog==='own' || catalog==='cross'?catalog:asset?.startsWith(clubId)?'own':'cross';
    selectRequestTab(tab,{documentId,asset,scope});
  }
  function assetSuffix(number){if(!Number.isSafeInteger(number)||number<1||number>6759999)throw Error('资产编号容量不足。');const letters=Math.floor(number/10000);return String.fromCharCode(65+Math.floor(letters/26),65+letters%26)+String(number%10000).padStart(4,'0');}
  function receivedUnits(order,index){return records.filter(r=>r.type==='receipt'&&r.order===order).reduce((sum,r)=>sum+(r.fullOrder?(r.receiptLines||[]).filter(line=>line.lineIndex===index).reduce((n,line)=>n+line.units,0):(r.lineIndex===index?r.units:0)),0);}
  function remainingUnits(order,index) {
    const line=order.lines[index];
    return line.remainingUnits ?? Math.max(0,line.units-receivedUnits(order.id,index));
  }
  function orders(type) {
    return records.filter(r => r.type === 'purchase')
      .filter(r => r.club === club && (type !== 'reimburse' || isActor(r)))
      .filter(r=>type!=='receipt'||r.lines?.some((line,index)=>remainingUnits(r,index)>0));
  }
  function availableReimbursementOrders() {
    return orders('reimburse').filter(order=>!records.some(r=>
      r.type==='reimburse' && r.order===order.id && !['已撤回','已驳回'].includes(r.status)));
  }
  const rowValue = (record,key) => record.rows.find(([label])=>label===key)?.[1];
  const cents = amount => Math.round(Number(amount)*100);
  function reimbursementLimit(record) {
    const order=records.find(r=>r.type==='purchase' && r.id===record.order && r.club===record.club && sameActor(r,record));
    return order && Number.isFinite(order.total) ? order.total : null;
  }
  function validReimbursement(record) {
    const amount=rowValue(record,'申请金额');
    const limit=reimbursementLimit(record);
    return amount!==undefined && Number.isFinite(Number(amount)) && Number(amount)>0 &&
      limit!==null && cents(amount)<=cents(limit);
  }
  const starterStock = [
    {id:'AB0012AA9001',club:'摄影社',name:'折叠展架',kind:'非消耗品',location:'活动室 A 柜'},
    {id:'AB0012AA9002',club:'摄影社',name:'相机三脚架',kind:'非消耗品',location:'活动室 A 柜'},
    {id:'AB0012AA9003',club:'摄影社',name:'A4 打印纸（1 包）',kind:'消耗品',location:'储物室 B 柜'},
    {id:'AB0012AA9004',club:'摄影社',name:'A4 打印纸（1 包）',kind:'消耗品',location:'储物室 B 柜'},
    {id:'AB0012AA9005',club:'摄影社',name:'桌游计分板',kind:'非消耗品',location:'活动室 C 柜'},
    {id:'AB0012AA9006',club:'摄影社',name:'白板笔（1 盒）',kind:'消耗品',location:'活动室 C 柜'},
    {id:'AB0013AA9011',club:'桌游社',name:'折叠棋盘',kind:'非消耗品',location:'桌游社活动室'},
    {id:'AB0013AA9012',club:'桌游社',name:'记分纸（1 包）',kind:'消耗品',location:'桌游社活动室'}
  ];
  function inventoryRecords() { return records; }
  function assetReservation(asset, all, ignoredRecord=null) {
    const ignored=new Set(ignoredRecord?[ignoredRecord.id,ignoredRecord.applicationId].filter(Boolean):[]);
    return all.find(record=>{
      if(!isLoan(record) || assetOf(record)!==asset || ignored.has(record.id) || ignored.has(record.applicationId))return false;
      if(record.document==='execution')return record.status==='待发放';
      if(record.document!=='application' || ['已驳回','已撤回'].includes(record.status))return false;
      if(!record.status || record.status==='待审批')return true;
      if(record.status!=='已通过')return false;
      const order=all.find(order=>order.document==='execution' && order.applicationId===record.id);
      return !order || order.status==='待发放';
    });
  }
  function inventory(initialStock=null, ignoredRecord=null) {
    const all=inventoryRecords();
    const combined = new Map([...(initialStock ?? (databaseInventory ? formStock : legacyStorage ? starterStock : [])),...(initialStock===null && !databaseInventory?all.flatMap(r => r.stock || []):[])].map(item=>[item.id,item]));
    return [...combined.values()].map(item => {
      const used=all.find(r=>isLoan(r) && r.document==='execution' && assetOf(r)===item.id && ['已发放','待归还验收','已领用'].includes(r.status));
      const reservation=assetReservation(item.id,all,ignoredRecord);
      const reports=all.filter(r=>r.type==='damage' && r.club===item.club && assetOf(r)===item.id);
      const sold=all.some(r=>r.type==='sale' && r.club===item.club && assetOf(r)===item.id);
      const baseStatus=ignoredRecord && assetOf(ignoredRecord)===item.id && ['已申请待审批','待发放'].includes(item.status)?(item.kind==='消耗品'?'可领用':'可借'):item.status;
      const status=sold?'已出售':reports.some(r=>r.status==='已丢失' || rowValue(r,'问题类型')==='丢失')?'已丢失'
        :reports.some(r=>['已确认报损','已损坏'].includes(r.status))?'已损坏'
        :reports.some(r=>r.status==='维修中')?'维修中'
        :reports.some(r=>!['已修复','已确认报损','已损坏','已丢失'].includes(r.status))?'已报损待确认'
        :used?.status || (reservation?(reservation.document==='execution' || reservation.status==='已通过'?'待发放':'已申请待审批'):null) || baseStatus || (item.kind==='消耗品'?'可领用':'可借');
      return {...item,status};
    });
  }
  function assetOf(record) { return record.asset || rowValue(record,'资产编号'); }
  function saleOptions() { return inventory().filter(item=>item.club===club && ['可借','可领用'].includes(item.status)); }
  function pendingReports() {
    return records.filter(r=>r.type==='damage' && r.club===club && (!r.status || ['待处理','已报损待确认'].includes(r.status)) &&
      rowValue(r,'问题类型')!=='丢失');
  }
  function damageOptions() {
    if(!['leader','inventory'].includes(role))return [];
    return inventory().filter(item=>item.club===club && !['已报损','已报废','已损坏','已丢失','待处理','已报损待确认','维修中','已出售'].includes(item.status));
  }
  function recordDamage(loan,kind,reason) {
    const existing=records.find(r=>r.type==='damage' && r.club===club && assetOf(r)===loan.asset &&
      !['已修复','已确认报损','已损坏','已丢失'].includes(r.status));
    if (existing) {
      existing.loanId=loan.id;
      existing.rows.push(['关联借用单',loan.id],['验收补充说明',reason]);
      if (kind==='丢失') {
        existing.rows=existing.rows.filter(([label])=>label!=='问题类型');
        existing.rows.push(['问题类型',kind]);
        existing.status='已丢失';
      }
      return existing.id;
    }
    const id='DM-'+Date.now().toString(36).toUpperCase();
    records.push({id,actor,actorId,club:loan.lender || loan.club,reporterClub:club,type:'damage',asset:assetOf(loan),loanId:loan.id,status:kind==='丢失'?'已丢失':'已报损待确认',date:new Date().toLocaleString('zh-CN'),
      rows:[['资产编号',loan.asset],['关联借用单',loan.id],['问题类型',kind],['损坏或丢失说明',reason]]});
    return id;
  }
  async function save() {
    const previous=new Map(serverSnapshot.map(record=>[record.id,record]));const changes=[];
    for(const record of records) {
      const old=previous.get(record.id);
      if(!old || JSON.stringify(old)!==JSON.stringify(record))changes.push({document:record,...(old?{expected_revision:old._revision}:{})});
    }
    if(!changes.length)return;
    applyServer(await businessRequest('commit',{changes}));
  }
  function queueWorkflow(callback) {
    const run=async()=>{
      workflowBusy=true;
      try { return await callback(); }
      finally { workflowBusy=false; }
    };
    const pending=workflowQueue.then(run,run);workflowQueue=pending.catch(()=>{});return pending;
  }
  function withLatestRecords(callback) {
    return queueWorkflow(async()=>{
      try { await reloadDocuments();return await callback(); }
      catch(error){try{await reloadDocuments();}catch{}throw error;}
    });
  }
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  function dateTime(value) {
    if (!value) return null;
    const normalized=String(value).replace(/(\d+\/\d+\/\d+)\s*(上午|下午)\s*(\d{1,2})(?=:)/,
      (_,day,period,hour)=>day+' '+(Number(hour)%12+(period==='下午'?12:0)));
    const date=new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  function displayTime(value) {
    const date=dateTime(value);
    if (!date) return value;
    const parts=Object.fromEntries(dateFormat.formatToParts(date).map(({type,value})=>[type,value]));
    return `${parts.year} 年 ${parts.month} 月 ${parts.day} 日 ${parts.hour}:${parts.minute}`;
  }
  function assetOptions(type,owner=club,direct=false,ignoredRecord=null) {
    return inventory(null,ignoredRecord).filter(i=>type==='borrow' ? i.status==='可借' : i.status==='可领用');
  }
  function approvedRequests() {
    const registered = new Set(records.filter(r=>r.type==='purchase').map(r=>r.requestId));
    return records.filter(r=>r.type==='purchase-request' && r.club===club && isActor(r) &&
      r.status==='已通过' && !registered.has(r.id));
  }
  function menuTypes() {
    const list = page.dataset.create.split(',').filter(Boolean);
    if (page.dataset.page==='asset-service') return ['leader','inventory'].includes(role)?['damage',...list.filter(type=>!['damage','repair','repair-fund'].includes(type))]:[];
    if (page.dataset.page === 'purchase' && !list.includes('purchase')) list.push('purchase');
    if (page.dataset.page === 'requests') return ['borrow','issue'];
    if (page.dataset.page === 'reimbursement' && availableReimbursementOrders().length && !list.includes('reimburse') &&
        ['leader','member','finance','inventory'].includes(role)) list.push('reimburse');
    return list;
  }
  function field(label, type = 'text', choices = []) {
    const box = create('label','form-label d-block mb-3',label);
    const isSelect = ['orders','direction','request','order-line','kind','damage-stock','damage-kind','damage-report','sale-stock'].includes(type);
    const input = create(isSelect ? 'select' : 'input', isSelect ? 'form-select mt-1' : 'form-control mt-1');
    input.required = true;
    input.setAttribute('aria-label',label);
    if (isSelect) {
      input.add(new Option('请选择', ''));
      for (const [key, text] of choices) input.add(new Option(text,key));
    } else {
      input.type = type === 'image' ? 'file' : ['money','quantity'].includes(type) ? 'number' : type;
      if (type === 'image') { input.accept = 'image/png,image/jpeg,image/webp'; input.multiple = true; }
      if (type === 'money' || type === 'quantity') { input.min = type === 'money' ? '0' : '1'; input.step = type === 'money' ? '0.01' : '1'; }
    }
    box.append(input);
    return [box,input];
  }
  function createLoanPicker(type,requestedAsset,initialScope) {
    const element=create('section','col-12 col-lg-7');
    element.append(create('h3','h3 mb-3','选择物品'));
    const formRow=create('div','row g-2 align-items-end mb-3');
    const searchGroup=create('div','col-12 col-sm');
    const scopeGroup=create('div','col col-sm-auto');
    const searchAction=create('div','col-auto');
    const [searchBox,searchInput]=field('搜索物品','search');
    searchBox.classList.remove('mb-3');
    searchInput.required=false;
    searchInput.maxLength=150;
    searchInput.placeholder='名称或资产编号';
    const [scopeBox,scopeInput]=field('库存范围','direction');
    scopeBox.classList.remove('mb-3');
    scopeInput.replaceChildren(new Option('本社团','own'),new Option('跨社团','cross'));
    scopeInput.value=initialScope;
    const searchButton=action('搜索','btn btn-outline-primary');
    searchGroup.append(searchBox);scopeGroup.append(scopeBox);searchAction.append(searchButton);
    formRow.append(searchGroup,scopeGroup,searchAction);element.append(formRow);

    const selectedCard=create('div','border rounded p-3 mb-3');
    const selectedName=create('div','fw-semibold');
    const selectedId=create('div','text-secondary font-monospace');
    const lender=create('div','small');
    selectedCard.append(selectedName,selectedId,lender);
    const warning=create('p','text-danger mb-3');warning.setAttribute('role','status');
    const status=create('p','text-secondary mb-2');status.setAttribute('role','status');
    const list=create('div','list-group overflow-auto mb-2');
    list.style.maxHeight='min(19rem, 38vh)';
    list.setAttribute('role','group');list.setAttribute('aria-label','搜索结果');
    const moreButton=action('加载更多','btn btn-outline-secondary btn-sm');
    const retry=action('重试','btn btn-outline-secondary btn-sm');
    element.append(selectedCard,warning,status,list,moreButton,retry);
    const unavailable=type==='borrow'?'该资产已不可借，请重新选择':'该耗材已不可领用，请重新选择';
    const buttons=new Map();
    let selected,controller,searchTimer,lastQuery;
    let nextOffset=0,more=false;

    function renderSelection(message='') {
      selectedCard.hidden=!selected;
      warning.textContent=message;
      warning.hidden=!message;
      if (selected) {
        selectedName.textContent=selected.name;
        selectedId.textContent=selected.id;
        lender.textContent='出借社团：'+selected.club;
      }
      for (const [id,button] of buttons) {
        button.classList.toggle('active',id===selected?.id);
        button.setAttribute('aria-pressed',String(id===selected?.id));
      }
    }
    function setStatus(message='',failed=false) {
      status.textContent=message;
      status.hidden=!message;
      status.classList.toggle('text-danger',failed);
      status.classList.toggle('text-secondary',!failed);
      retry.hidden=!failed;
    }
    function resetResults() {
      list.replaceChildren();
      buttons.clear();
      nextOffset=0;more=false;moreButton.hidden=true;
    }
    function addResult(item) {
      if (buttons.has(item.id)) return;
      const button=action('','list-group-item list-group-item-action d-flex flex-wrap align-items-baseline gap-2 text-start');
      button.append(create('span','fw-semibold',item.name),create('span','small',item.club),
        create('span','small font-monospace ms-sm-auto',item.id));
      button.setAttribute('aria-pressed',String(item.id===selected?.id));
      button.classList.toggle('active',item.id===selected?.id);
      button.addEventListener('click',()=>{selected=item;renderSelection();});
      buttons.set(item.id,button);list.append(button);
    }
    async function load(query) {
      clearTimeout(searchTimer);
      controller?.abort();
      const request=new AbortController();
      controller=request;lastQuery=query;
      moreButton.disabled=true;
      const {scope,asset,append,term}=query;
      if (!append) resetResults();
      setStatus(asset?'正在核对所选资产…':'正在查询物品…');
      try {
        const filters=asset?{asset}:{q:term,offset:String(nextOffset)};
        const result=await fetchLoanStock(type,scope,filters,request.signal);
        if (request.signal.aborted) return;
        if (asset) {
          selected=result.rows.find(item=>item.id===asset);
          renderSelection(selected?'':unavailable);
          setStatus();
          return;
        }
        nextOffset+=result.rows.length;
        more=result.more && result.rows.length>0;
        result.rows.forEach(addResult);
        setStatus(buttons.size?'':'暂无符合条件的可用物品。');
      } catch {
        if (!request.signal.aborted) setStatus('库存查询失败，请重试。',true);
      } finally {
        if (!request.signal.aborted) {
          moreButton.disabled=false;
          moreButton.hidden=!more || !retry.hidden;
        }
      }
    }
    const search=(append=false)=>load({scope:scopeInput.value,term:searchInput.value.trim(),append});
    searchInput.addEventListener('input',()=>{
      clearTimeout(searchTimer);
      controller?.abort();
      resetResults();setStatus();
      searchTimer=setTimeout(()=>void search(),300);
    });
    searchInput.addEventListener('keydown',event=>{
      if (event.key==='Enter') {event.preventDefault();void search();}
    });
    scopeInput.addEventListener('change',()=>{
      selected=null;renderSelection();void search();
    });
    searchButton.addEventListener('click',()=>void search());
    moreButton.addEventListener('click',()=>void search(true));
    retry.addEventListener('click',()=>void load(lastQuery));
    renderSelection();resetResults();setStatus();
    return {
      element,
      get selected(){return selected;},
      focus:()=>searchInput.focus(),
      start:()=>requestedAsset?load({scope:initialScope,asset:requestedAsset}):search(),
      async stillAvailable(item) {
        const result=await fetchLoanStock(type,item.scope,{asset:item.id});
        return result.rows.some(row=>row.id===item.id);
      },
      markUnavailable(item) {
        buttons.get(item.id)?.remove();
        buttons.delete(item.id);
        if (selected?.id===item.id) {selected=null;renderSelection(unavailable);}
      },
    };
  }
  function canViewRecord(record) {
    if(!fields[record.type])return false;
    if(record.type==='repair')return record.club===club && role==='inventory';
    if(record.type==='fund')return record.club===club && ['leader','finance'].includes(role);
    if(record.type==='damage')return (record.club===club && ['leader','inventory'].includes(role)) || (isActor(record) && reporterClubOf(record)===club) ||
      relatedLoans(record).some(loan=>isActor(loan) && loan.club===club);
    if(isLoan(record)) {
      const owner=(record.lender || record.club)===club,own=record.club===club && isActor(record);
      if(record.document==='application')return own || (role==='leader' && owner);
      if(role==='leader')return own;
      if(role==='inventory')return own || owner;
      return own;
    }
    return record.club===club && (isActor(record) || role==='leader' ||
      (role==='inventory' && ['purchase','receipt','sale'].includes(record.type)) ||
      (role==='finance' && ['purchase','reimburse'].includes(record.type)));
  }
  const recordStatus=record=>record.status || (isLoan(record) || record.type==='purchase-request'?'待审批':record.type==='reimburse'?'待审核':'已登记');
  const ownsRecord=record=>isActor(record) && record.club===club;
  const canReportReturn=record=>record.type==='borrow' && record.document==='execution' &&
    ownsRecord(record) && ['已发放','已报损待确认'].includes(recordStatus(record)) && !record.returnedAtIso && !record.returnedAt;
  const hasOpenLoan=asset=>records.some(loan=>loan.type==='borrow' && loan.document==='execution' && assetOf(loan)===asset &&
    (loan.status==='待归还验收' || (['已发放','已报损待确认'].includes(loan.status) && !loan.returnedAtIso && !loan.returnedAt)));
  const isApplication=record=>(isLoan(record) && record.document==='application') || ['purchase-request','reimburse'].includes(record.type);
  const isPendingApplication=record=>isApplication(record) && recordStatus(record)===(record.type==='reimburse'?'待审核':'待审批');
  const canWithdraw=record=>ownsRecord(record) && isPendingApplication(record);
  const statusColor=status=>['已出售','已撤回'].includes(status)?'secondary':['已损坏','已丢失','已驳回','维修失败'].includes(status)?'red':['已归还','已修复','已通过','已付款','已登记'].includes(status)?'green':'blue';
  function icon(name) {
    const paths={box:'<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>',
      clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5"/>',
      wallet:'<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v12H6a3 3 0 0 1-3-3V6M16 14h4"/>',
      check:'<path d="M5 12l4 4L19 6"/>',tools:'<path d="M14 6a4 4 0 0 0-5 5l-6 6a2 2 0 0 0 4 4l6-6a4 4 0 0 0 5-5l-3 3-4-4z"/>'};
    const node=create('span','d-inline-flex');node.innerHTML='<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name] || paths.file)+'</svg>';return node;
  }
  function documentHref(record) {
    const file=isLoan(record)?'requests':['purchase-request','purchase','receipt'].includes(record.type)?'purchase':record.type==='reimburse'?'reimbursement':record.type==='fund'?'funds':'asset-service';
    const query=new URLSearchParams(location.search);query.delete('create');query.set('document',record.id);return workspaceHref(file,query);
  }
  function currentTodoActions() {
    const tasks=[];
    const add=(record,label,href=documentHref(record))=>tasks.push({record,label,href});
    for(const record of records) {
      const own=ownsRecord(record);
      const lender=(record.lender || record.club)===club;
      if(role==='leader' && isPendingApplication(record) && ((isLoan(record) && lender) ||
          (record.type==='purchase-request' && record.club===club)))add(record,'审批申请');
      if(role==='inventory') {
        if(isLoan(record) && record.document==='execution' && lender && record.status==='待发放')add(record,'确认发放');
        if(record.type==='borrow' && record.document==='execution' && lender && record.status==='待归还验收')add(record,'归还验收');
        if(record.type==='damage' && record.club===club && ['待处理','已报损待确认'].includes(record.status))add(record,'处理报损');
        if(record.type==='repair' && record.club===club && record.status==='维修中')add(record,'登记维修结果');
      }
      if(role==='finance' && record.type==='reimburse' && record.club===club && validReimbursement(record)) {
        if(isPendingApplication(record))add(record,'审核报销');
        if(record.status==='待付款')add(record,'确认付款');
      }
      if(!own || !canViewRecord(record))continue;
      if(canReportReturn(record))add(record,'申请归还');
      if(record.type==='purchase-request' && role!=='leader' && record.status==='已通过' && !records.some(order=>order.type==='purchase' && order.requestId===record.id)) {
        const query=new URLSearchParams(location.search);query.delete('document');query.set('create','purchase');query.set('request',record.id);add(record,'实际采购登记',workspaceHref('purchase',query));
      }
      if(record.type==='purchase' && availableReimbursementOrders().some(order=>order.id===record.id)) {
        const query=new URLSearchParams(location.search);query.delete('document');query.set('create','reimburse');query.set('order',record.id);add(record,'提交报销',workspaceHref('reimbursement',query));
      }
    }
    for(const application of pendingJoinApplications) {
      const query=new URLSearchParams(location.search);query.delete('create');query.delete('document');
      add({id:'JOIN-'+application.application_id,type:'join',actor:application.full_name,status:'待审批',rows:[]},'审核入社申请',workspaceHref('members',query));
    }
    return tasks;
  }
  function overdueLoans() {
    return records.filter(record=>{
      if(record.type!=='borrow' || record.document!=='execution' || record.status!=='已发放' || record.returnedAtIso || record.returnedAt)return false;
      const due=dateTime(rowValue(record,'计划归还时间'));
      return due && due.getTime()<Date.now() && ((isActor(record) && record.club===club && canViewRecord(record)) || (role==='inventory' && (record.lender || record.club)===club));
    });
  }
  function updateTitle(event) {
    if(['borrow','issue'].includes(event.type)) {
      if(event.document==='application')return ({'已通过':'申请已通过','已驳回':'申请已驳回'})[event.status];
      if(event.damageId && ['已归还','已损坏','丢失','已报损待确认'].includes(event.status))return null;
      return ({'已发放':'物品已发放','已领用':'耗材已领用','已归还':'归还验收已完成'})[event.status];
    }
    if(event.type==='purchase-request')return ({'已通过':'采购申请已通过','已驳回':'采购申请已驳回'})[event.status];
    if(event.type==='reimburse')return ({'待付款':'报销审核已通过','已付款':'报销款已支付','已驳回':'报销申请已退回'})[event.status];
    if(event.type==='damage')return ({'已报损待确认':'报损记录待确认','维修中':'报损物品已转维修','已修复':'报损物品已修复','已损坏':'报损物品确认不可维修','已丢失':'物品已登记丢失'})[event.status];
    return null;
  }
  function notificationState() {serverInbox.messages ||= [];serverInbox.states ||= {};return serverInbox;}
  function persistInbox(state) {
    serverInbox=state;clearTimeout(inboxSaveTimer);
    inboxSaveTimer=setTimeout(()=>void businessRequest('inbox',{state}).catch(error=>console.error('Inbox save:',error)),400);
  }
  function renderNotifications(markRead=false) {
    const placeholder=document.querySelector('[data-live-notifications]');
    const menu=placeholder?.parentElement || document.querySelector('[data-notification-menu]');
    if(!menu)return;
    menu.dataset.notificationMenu='';
    const bell=menu.previousElementSibling;
    if (requestsPage && !documentGeneration) {
      if (!bell.dataset.notificationLoadBound) {
        bell.dataset.notificationLoadBound='1';
        bell.addEventListener('click',()=>{
          if (documentGeneration || bell.getAttribute('aria-expanded')==='true') return;
          menu.replaceChildren(create('span','dropdown-item-text text-secondary','正在载入消息…'));
          void loadRequestDocuments().then(()=>{
            renderNotifications();renderToolbar();
          }).catch(()=>{
            menu.replaceChildren(create('span','dropdown-item-text text-danger','消息加载失败，请重新打开通知。'));
          });
        });
      }
      return;
    }
    let dot=bell.querySelector('[data-notification-dot]');
    if(!dot){dot=create('span','badge bg-red');dot.dataset.notificationDot='';dot.setAttribute('aria-label','有新提醒');bell.append(dot);}
    const state=notificationState();const history=serverEvents;
    const append=event=>{
      const title=updateTitle(event);if(!title || state.messages.some(message=>message.id===event.id))return;
      if(isActor({actor:event.by,actorId:event.byId}) && event.byClub===club)return;
      const observed=state.messages.find(message=>message.recordId===event.recordId && message.status===event.status && message.id.startsWith('observed:'));
      if(observed && !event.id.startsWith('observed:')){observed.id=event.id;observed.at=event.at;return;}
      state.messages.push({id:event.id,recordId:event.recordId,title,status:event.status,asset:event.asset,at:event.at,read:false});
    };
    for(const event of history)if(event.targets?.some(target=>isActor(target) && target.club===club))append(event);
    const latest={};
    for(const record of records) {
      const relevant=(isActor(record) && (record.type==='damage'?reporterClubOf(record):record.club)===club) || (record.type==='damage' && relatedLoans(record).some(loan=>isActor(loan) && loan.club===club));
      if(!relevant || !['borrow','issue','purchase-request','reimburse','damage'].includes(record.type))continue;
      const status=recordStatus(record);latest[record.id]=status;
      const changed=state.states[record.id]!==status;
      const logged=history.some(event=>event.recordId===record.id && event.status===status && event.targets?.some(target=>isActor(target) && target.club===club));
      if(changed && !logged)append({id:'observed:'+record.id+':'+status+':'+Date.now(),recordId:record.id,type:record.type,document:record.document,status,asset:assetOf(record),damageId:record.damageId,by:record.updatedByActor,byId:record.updatedByActorId,byClub:record.updatedByClub,at:record.updatedAtIso || record.date});
    }
    state.states=latest;state.messages=state.messages.slice(-60);
    if(markRead || bell.getAttribute('aria-expanded')==='true')for(const message of state.messages)message.read=true;
    persistInbox(state);
    const tasks=currentTodoActions(),overdue=overdueLoans(),unread=state.messages.filter(message=>!message.read).length;
    dot.hidden=tasks.length===0 && overdue.length===0 && unread===0;
    bell.dataset.todoCount=String(tasks.length);bell.dataset.unreadCount=String(unread);bell.dataset.overdueCount=String(overdue.length);
    menu.style.width='min(27rem, calc(100vw - 16px))';menu.replaceChildren(create('h6','dropdown-header','消息通知'));
    const content=create('div','overflow-auto');content.style.maxHeight='min(60vh, 34rem)';
    const title=create('div','px-3 py-2 fw-medium border-bottom','你有 '+tasks.length+' 条待办事项');content.append(title);
    const row=(heading,detail,danger=false)=>{
      const item=create('div','dropdown-item-text text-wrap py-2 border-bottom');item.append(create('div',danger?'fw-medium text-red':'fw-medium',heading),create('div','text-secondary text-break',detail));content.append(item);
    };
    const stockById=new Map(inventory().map(item=>[item.id,item]));
    for(const task of tasks){const item=stockById.get(assetOf(task.record));row(task.label,task.record.id+(item?' · '+item.name:'')+' · '+task.record.actor);}
    if(overdue.length){content.append(create('div','dropdown-header text-red','逾期未归还 ('+overdue.length+')'));for(const loan of overdue){const item=stockById.get(assetOf(loan));row(loan.id+(item?' · '+item.name:''),'借用人：'+loan.actor+' · 计划归还时间：'+displayTime(rowValue(loan,'计划归还时间')),true);}}
    if(state.messages.length){content.append(create('div','dropdown-header','单据状态消息'));for(const message of state.messages.toReversed()){const item=stockById.get(message.asset);row(message.title,message.recordId+(item?' · '+item.name:''));}}
    if(!tasks.length && !overdue.length && !state.messages.length)content.append(create('div','dropdown-item-text text-secondary py-3','暂无新消息'));
    menu.append(content);
    if(!bell.dataset.notificationBound){bell.dataset.notificationBound='1';bell.addEventListener('click',()=>{if(bell.getAttribute('aria-expanded')!=='true')renderNotifications(true);});}
  }
  function renderDashboard() {
    const top=create('div','row row-cards mb-4');
    const welcome=create('div','col-12 col-lg-8');
    const welcomeCard=create('div','card card-gradient h-100'),body=create('div','card-body p-4');
    const layout=create('div','row align-items-center g-4'),intro=create('div','col-12');
    intro.append(create('h2','h1 mb-3','今天你要和我们一起创造什么？'));
    const identity=create('div','d-flex align-items-center flex-wrap gap-2 mb-4');
    identity.append(create('span','text-secondary',club),create('span','badge bg-blue-lt',({member:'普通成员',leader:'社长',inventory:'物资负责人',finance:'财务负责人'}[role])));intro.append(identity);
    const browse=create('a','btn btn-primary','查看物品目录');browse.href=workspaceHref('assets');intro.append(browse);
    layout.append(intro);body.append(layout);welcomeCard.append(body);welcome.append(welcomeCard);top.append(welcome);
    const quick=create('div','col-12 col-lg-4'),quickCard=create('div','card h-100'),quickHead=create('div','card-header');quickHead.append(create('h2','card-title','快捷操作'));quickCard.append(quickHead);
    const shortcuts=create('div','list-group list-group-flush');
    const shortcutsData=[[role==='leader'?'实际采购登记':'新建采购申请','purchase',role==='leader'?'purchase':'purchase-request','file','blue'],['提交报销','reimbursement','reimburse','wallet','purple'],['申请借用','requests','borrow','box','teal']];
    if(role==='leader')shortcutsData.push(['快捷加成员','members','add-member','file','blue']);
    for(const [label,file,type,glyph,color] of shortcutsData) {
      const link=create('a','list-group-item list-group-item-action d-flex align-items-center gap-3 py-3');
      const query=new URLSearchParams(location.search);query.delete('document');query.set('create',type);link.href=workspaceHref(file,query);
      const avatar=create('span','avatar avatar-sm bg-'+color+'-lt');avatar.append(icon(glyph));link.append(avatar,create('span','fw-medium',label));shortcuts.append(link);
    }
    quickCard.append(shortcuts);quick.append(quickCard);top.append(quick);recordList.append(top);
    const clubRecords=records.filter(r=>r.club===club),own=clubRecords.filter(isActor),stock=inventory().filter(i=>i.club===club);
    const loanApps=records.filter(r=>isLoan(r) && (r.lender || r.club)===club && isPendingApplication(r));
    const purchaseApps=clubRecords.filter(r=>r.type==='purchase-request' && isPendingApplication(r));
    const handovers=records.filter(r=>isLoan(r) && r.document==='execution' && (r.lender || r.club)===club && r.status==='待发放');
    const inspections=records.filter(r=>r.type==='borrow' && r.document==='execution' && (r.lender || r.club)===club && r.status==='待归还验收');
    const damages=clubRecords.filter(r=>r.type==='damage' && ['待处理','已报损待确认'].includes(r.status));
    const repairs=clubRecords.filter(r=>r.type==='repair' && r.status==='维修中');
    const reviews=clubRecords.filter(r=>r.type==='reimburse' && isPendingApplication(r)),payments=clubRecords.filter(r=>r.type==='reimburse' && r.status==='待付款');
    const transactions=clubRecords.filter(r=>r.type==='fund');
    const amount=r=>Number(rowValue(r,'实际收付金额')) || 0;
    const balance=transactions.reduce((sum,r)=>sum+(rowValue(r,'方向')==='收入'?amount(r):-amount(r)),0);
    const now=new Date(),monthExpense=transactions.filter(r=>{const date=dateTime(r.date);return rowValue(r,'方向')==='支出' && date && date.getFullYear()===now.getFullYear() && date.getMonth()===now.getMonth();}).reduce((sum,r)=>sum+amount(r),0);
    const ownPending=own.filter(isPendingApplication);
    const ownLoans=own.filter(r=>r.type==='borrow' && r.document==='execution' && ['已发放','待归还验收','已报损待确认'].includes(r.status));
    const borrowable = databaseInventory ? (availability?.available ?? '—') : stock.filter(i=>i.status==='可借').length;
    const issuable = databaseInventory ? (availability?.available_for_issue ?? '—') : stock.filter(i=>i.status==='可领用').length;
    const metrics=role==='leader'?[['待审批借领',loanApps.length,'file','blue'],['待审批采购',purchaseApps.length,'clock','orange'],['本社团可借物品',borrowable,'box','teal'],['待确认报损',damages.length,'tools','red']]
      :role==='inventory'?[['待发放',handovers.length,'box','blue'],['待归还验收',inspections.length,'check','teal'],['待确认报损',damages.length,'file','orange'],['维修中',repairs.length,'tools','purple']]
      :role==='finance'?[['当前余额','¥'+balance.toFixed(2),'wallet','blue'],['待审核报销',reviews.length,'file','orange'],['待付款报销',payments.length,'clock','purple'],['本月支出','¥'+monthExpense.toFixed(2),'wallet','teal']]
      :[['我的待审批申请',ownPending.length,'clock','orange'],['借用中物品',ownLoans.length,'file','blue'],['本社团可借物品',borrowable,'box','teal'],['本社团可领耗材',issuable,'box','purple']];
    const stats=create('div','row row-cards mb-4');stats.dataset.dashboardMetrics='';
    for(const [label,value,glyph,color] of metrics) {
      const col=create('div','col-6 col-xl-3'),card=create('div','card card-sm h-100'),content=create('div','card-body');
      const row=create('div','row align-items-center g-3'),avatarCol=create('div','col-auto'),avatar=create('span','avatar bg-'+color+'-lt');avatar.append(icon(glyph));avatarCol.append(avatar);
      const detail=create('div','col');detail.append(create('div','text-secondary mb-1',label),create('div','h2 mb-0',String(value)));row.append(avatarCol,detail);content.append(row);card.append(content);col.append(card);stats.append(col);
    }
    recordList.append(stats);
    const todos=currentTodoActions();
    const recent=records.filter(canViewRecord).toReversed().slice(0,6);
    const activity=create('div','card'),header=create('div','card-header'),tabs=create('div','nav nav-tabs card-header-tabs');tabs.setAttribute('role','tablist');
    const panels=create('div');
    for(const [index,[title,items]] of [['待办事项',todos.slice(0,6)],['最近单据',recent]].entries()) {
      const tab=action(title,'nav-link'+(index===0?' active':''));tab.id='dashboard-tab-'+index;tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(index===0));tab.setAttribute('aria-controls','dashboard-panel-'+index);
      tab.append(create('span','badge bg-blue-lt ms-2',String(index===0?todos.length:recent.length)));tabs.append(tab);
      const panel=create('div');panel.id='dashboard-panel-'+index;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);panel.hidden=index!==0;
      if(!items.length)panel.append(create('div','empty py-5',index===0?'暂无待办事项':'暂无单据'));
      else {
        const responsive=create('div','table-responsive'),table=create('table','table table-vcenter card-table');const head=create('thead'),labels=create('tr');
        for(const label of ['单据编号','单据类型','提交人','状态',''])labels.append(create('th','',label));head.append(labels);table.append(head);const rows=create('tbody');
        for(const entry of items) {
          const item=index===0?entry.record:entry;
          const href=index===0?entry.href:documentHref(item);
          const row=create('tr'),number=create('td'),link=create('a','fw-medium',item.id);link.href=href;number.append(link);
          const state=create('td');state.append(create('span','badge bg-'+statusColor(recordStatus(item))+'-lt',recordStatus(item)));
          const cell=create('td','text-end'),view=create('a','btn btn-outline-primary btn-sm',index===0?entry.label:'查看单据');view.href=href;cell.append(view);
          row.append(number,create('td','',labelFor(item)),create('td','',item.actor),state,cell);rows.append(row);
        }
        table.append(rows);responsive.append(table);panel.append(responsive);
      }
      tab.addEventListener('click',()=>{for(const button of tabs.children){button.classList.toggle('active',button===tab);button.setAttribute('aria-selected',String(button===tab));}for(const child of panels.children)child.hidden=child!==panel;});panels.append(panel);
    }
    header.append(tabs);activity.append(header,panels);recordList.append(activity);
  }
  function renderRecords() {
    renderNotifications();
    if (requestsPage && currentRequestTab!=='records') return;
    recordList.replaceChildren();
    if (catalogPage) {
      if (sharedCatalog && !catalog) {
        recordList.append(create('p',inventoryError?'alert alert-danger':'text-secondary',inventoryError || '正在读取物品目录…'));
        return;
      }
      const grid=create('div','card card-body');
      const query=new URLSearchParams(location.search);
      const cross=query.get('catalog')==='cross';
      const canSeeArchive=['leader','inventory'].includes(role);
      const archive=canSeeArchive && query.get('catalog')==='archive';
      const sold=query.get('catalog')==='sold';
      const stateChoices=[['available','可用'],['unavailable','不可用']];
      if (canSeeArchive && !cross) {
        stateChoices.push(...(sharedCatalog
          ? Object.entries(databaseStatuses).map(([key,label])=>[key==='available'?'available_only':key,label])
          : ['可借','可领用','已发放','待归还验收','已报损待确认','维修中','已损坏','已丢失','已领用','已出售'].map(state=>[state,state])));
      }
      const search=(query.get('q') || '').trim();
      const kindFilter=['非消耗品','消耗品'].includes(query.get('kind'))?query.get('kind'):'';
      const stateFilter=stateChoices.some(([value])=>value===query.get('status'))?query.get('status'):'';
      const selected=query.get('asset');
      const keyword=search.normalize('NFKC').toLowerCase();
      const visible=sharedCatalog ? inventory(catalog.items) : inventory().filter(item=>{
        const inCatalog=sold ? item.club===club && item.status==='已出售' : archive ? item.club===club && ['已损坏','已丢失'].includes(item.status) :
          (cross ? item.club!==club : item.club===club);
        if (!inCatalog || (item.status==='已出售' && !(sold || (canSeeArchive && !cross && stateFilter==='已出售')))) return false;
        if (selected) return item.id===selected;
        const matchesSearch=!keyword || [item.id,item.name,window.clubI18n.text(item.name)].some(value=>value.normalize('NFKC').toLowerCase().includes(keyword));
        const available=['可借','可领用'].includes(item.status);
        const matchesState=!stateFilter || (stateFilter==='available'?available:stateFilter==='unavailable'?!available:item.status===stateFilter);
        return matchesSearch && (!kindFilter || item.kind===kindFilter) && matchesState;
      });
      grid.append(create('h2','card-title mb-3',selected?'物品详情':'实物库存'));
      if (selected) {
        const back=create('a','btn btn-outline-secondary mb-3 align-self-start','返回物品目录');
        const params=new URLSearchParams(query);params.delete('asset');
        back.href=workspaceHref('assets',params);grid.append(back);
      } else {
        const links=create('div','btn-list mb-3');
        const filters=[['本社团','own'],['跨社团借领','cross'],['已出售','sold']];
        if (canSeeArchive) filters.push([databaseInventory?'报废档案':'损坏与丢失档案','archive']);
        for (const [text,value] of filters) {
          const link=create('a',value===(localCatalog?'local':sold?'sold':archive?'archive':cross?'cross':'own')?'btn btn-primary':'btn',text);
          const params=new URLSearchParams(query);params.set('catalog',value);params.delete('asset');params.delete('offset');params.delete('status');
          link.href=workspaceHref('assets',params);links.append(link);
        }
        grid.append(links);
        const filtersForm=create('form','row g-3 align-items-end mb-4');filtersForm.setAttribute('aria-label','物品筛选');
        const [searchBox,searchInput]=field('搜索物品','search');searchInput.required=false;searchInput.value=search;searchInput.placeholder='名称或资产编号';
        if (sharedCatalog) searchInput.maxLength=150;
        const [kindBox,kindInput]=field('消耗属性','kind',[['非消耗品','非消耗品'],['消耗品','消耗品']]);kindInput.required=false;kindInput.options[0].text='全部类型';kindInput.value=kindFilter;
        const [stateBox,stateInput]=field('状态','direction',stateChoices);stateInput.required=false;stateInput.options[0].text='全部状态';stateInput.value=stateFilter;
        for(const [box,size] of [[searchBox,'col-md-4'],[kindBox,'col-md-3'],[stateBox,'col-md-3']]){box.classList.add(size,'mb-0');box.classList.remove('mb-3');}
        const controls=create('div','col-md-2 d-flex gap-2');const apply=create('button','btn btn-primary','筛选');apply.type='submit';
        const reset=create('a','btn btn-outline-secondary','重置');const resetQuery=new URLSearchParams(query);for(const key of ['q','kind','status','asset','offset'])resetQuery.delete(key);reset.href=workspaceHref('assets',resetQuery);
        controls.append(apply,reset);filtersForm.append(searchBox,kindBox,stateBox,controls);grid.append(filtersForm);
        filtersForm.addEventListener('submit',event=>{
          event.preventDefault();const params=new URLSearchParams(location.search);params.delete('asset');params.delete('offset');
          for(const [key,value] of [['q',searchInput.value.trim()],['kind',kindInput.value],['status',stateInput.value]]){if(value)params.set(key,value);else params.delete(key);}
          location.href=workspaceHref('assets',params);
        });
      }
      if (!visible.length) grid.append(create('div','empty',search || kindFilter || stateFilter?'没有符合条件的物品':'暂无物品'));
      const responsive=create('div','table-responsive');
      const table=create('table','table table-vcenter');
      const head=create('thead'),titles=create('tr');
      const showLocation=['leader','inventory','finance'].includes(role) && !cross;
      for(const label of ['物品名称','资产编号','消耗属性','所属社团',...(showLocation?['存放位置']:[]),'状态'])titles.append(create('th','',label));
      head.append(titles);table.append(head);const rows=create('tbody');
      for(const item of visible) {
        const line=create('tr'),nameCell=create('td');
        const link=create('a','fw-medium',item.name);
        const query=new URLSearchParams(location.search);query.set('asset',item.id);
        link.href=workspaceHref('assets',query);
        const available=['可借','可领用'].includes(item.status);
        const simplified=role==='member' || (!['leader','inventory'].includes(role) && ['已损坏','已丢失','已出售','已报废'].includes(item.status));
        const status=item.status==='已出售' ? (['leader','inventory'].includes(role)?'已出售':'不可用') : simplified ? (available?'可用':'不可用') : item.status;
        nameCell.append(link);line.append(nameCell,create('td','text-secondary font-monospace',item.id),create('td','',item.kind),create('td','',item.club));
        if(showLocation)line.append(create('td','text-secondary',item.club===club?item.location:'—'));
        const state=create('td'),statusActions=create('span','d-inline-flex align-items-center');state.append(statusActions);statusActions.append(create('span','badge '+(available?'bg-green-lt':item.status==='已出售'?'bg-secondary-lt':'bg-red-lt'),status));
        if(selected && available) {
          const acting=create('a','btn btn-sm btn-outline-primary ms-2',item.kind==='消耗品'?'新建领用':'新建借用');
          const type=item.kind==='消耗品'?'issue':'borrow';
          const target=new URL(requestTabHref(type));
          target.searchParams.set('asset',item.id);
          target.searchParams.set('catalog',cross?'cross':'own');
          acting.href=target.href;
          statusActions.append(acting);
        }
        line.append(state);rows.append(line);
      }
      if(visible.length){table.append(rows);responsive.append(table);grid.append(responsive);}
      if (sharedCatalog && !selected) {
        const pageSize=25;
        const offset=Math.max(0,Math.min(1000000,Number.parseInt(query.get('offset'),10) || 0));
        const total=Number.isFinite(catalog.total)?catalog.total:null;
        const pages=total===null?null:Math.max(1,Math.ceil(total/pageSize));
        const current=pages===null?Math.floor(offset/pageSize)+1:Math.min(pages,Math.floor(offset/pageSize)+1);
        const pageHref=next=>{const params=new URLSearchParams(query);if(next>0)params.set('offset',String(next));else params.delete('offset');return workspaceHref('assets',params);};
        const pagerLink=(label,href)=>{const link=create('a','btn btn-outline-secondary',label);link.href=href;return link;};
        if (offset>0 || catalog.more || (pages!==null && pages>1)) {
          const pager=create('nav','d-flex flex-wrap align-items-center justify-content-center gap-3 mt-3');
          pager.setAttribute('aria-label','库存分页');
          if(offset>0)pager.append(pagerLink('上一页',pageHref(Math.max(0,offset-pageSize))));
          if(pages!==null){
            pager.append(create('span','text-secondary','页码'),create('span','fw-medium',current+' / '+pages));
          }
          if(catalog.more)pager.append(pagerLink('下一页',pageHref(offset+pageSize)));
          if(pages!==null && pages>1){
            const jumpForm=create('form','d-flex align-items-center gap-2 ms-2');
            const jumpInput=create('input','form-control form-control-sm');
            jumpInput.type='number';jumpInput.min='1';jumpInput.max=String(pages);jumpInput.value=String(current);
            jumpInput.style.maxWidth='5.5rem';jumpInput.required=true;jumpInput.setAttribute('aria-label','页码');
            const jumpButton=create('button','btn btn-sm btn-outline-secondary','跳转');jumpButton.type='submit';
            jumpForm.append(jumpInput,jumpButton);
            jumpForm.addEventListener('submit',event=>{
              event.preventDefault();
              const wanted=Math.min(pages,Math.max(1,Number.parseInt(jumpInput.value,10)||1));
              location.href=pageHref((wanted-1)*pageSize);
            });
            pager.append(jumpForm);
          }
          grid.append(pager);
        }
      }
      recordList.append(grid);
      return;
    }
    const mine=records.filter(r=>categories[page.dataset.page]?.includes(r.type) && canViewRecord(r));
    if(page.dataset.page==='dashboard'){renderDashboard();return;}
    if (page.dataset.page === 'funds') {
      const sum=direction=>mine.filter(r=>r.rows.some(([k,v])=>k==='方向' && v===direction))
        .reduce((value,r)=>value+Number(r.rows.find(([k])=>k==='实际收付金额')?.[1] || 0),0);
      const card=create('div','card card-body mb-3');
      card.append(create('div','subheader','当前余额'),create('div','h1','¥'+(sum('收入')-sum('支出')).toFixed(2)),
        create('p','text-secondary mb-0','累计收入 ¥'+sum('收入').toFixed(2)+' · 累计支出 ¥'+sum('支出').toFixed(2)));
      recordList.append(card);
    }
    if (!mine.length) {
      const empty=create('div','card');empty.append(create('div','empty', '暂无单据'));recordList.append(empty);return;
    }
    const groups=page.dataset.page==='requests'
      ? [['借领申请单',mine.filter(r=>r.document==='application')],
        ['借领单',mine.filter(r=>r.document==='execution')]]
      : page.dataset.page==='asset-service'
        ? [['报损记录',mine.filter(r=>r.type==='damage')],['维修工单',mine.filter(r=>r.type==='repair')],['出售记录',mine.filter(r=>r.type==='sale')]]
        : page.dataset.page==='purchase'
          ? [['采购申请单',mine.filter(r=>r.type==='purchase-request')],['采购单',mine.filter(r=>r.type==='purchase')],['入库单',mine.filter(r=>r.type==='receipt')]]
        : [[page.dataset.page==='reimbursement'?'报销单':page.dataset.page==='funds'?'经费流水':'单据',mine]];
    for (const [heading,items] of groups) {
     if (!items.length) continue;
     const group=create('div','card mb-4');
     const head=create('div','card-header');head.append(create('h2','card-title',heading));group.append(head);
     const responsive=create('div','table-responsive');
     const list=create('table','table table-vcenter card-table');
     const columns=create('thead'),titles=create('tr');
     for(const label of ['单据编号','提交人','创建时间','状态'])titles.append(create('th','',label));
     columns.append(titles);list.append(columns);const rows=create('tbody');
     for (const record of items.toReversed()) {
      const line=create('tr'),documentCell=create('td');
      const b = action(record.id,'btn btn-link p-0 text-start fw-medium');
      b.setAttribute('aria-label',record.id+' · '+labelFor(record)+' · '+record.actor);
      documentCell.append(b);
      if (record.type==='borrow' && record.status?.startsWith('已归还')) {
        const returned=record.returnedAtIso || record.returnedAt;
        documentCell.append(create('span','d-block text-secondary','实际归还时间：'+(returned ? displayTime(returned) : '未记录')));
      }
      b.addEventListener('click',() => showRecord(record));
      const state=recordStatus(record);
      const stateCell=create('td');
      const color=statusColor(state);
      stateCell.append(create('span','badge bg-'+color+'-lt',state));
      line.append(documentCell,create('td','',record.actor),create('td','text-secondary',displayTime(record.date)),stateCell);rows.append(line);
     }
     list.append(rows);responsive.append(list);group.append(responsive);recordList.append(group);
    }
  }
  function showUpdatedRecord(record) {
    renderRecords();renderToolbar();
    if (record) showRecord(records.find(current=>current.id===record.id) || record);
  }
  async function changeRecord(record, allowed, change) {
    try {
      await withLatestRecords(async()=>{
        const current=records.find(r=>r.id===record.id);
        if (!current || !allowed(current)) {
          showUpdatedRecord(current);
          notify('单据状态已更新，本次操作未执行。');
          return;
        }
        change(current);
        await save();showUpdatedRecord(current);
      });
    } catch(error) { notify(error.message || '本次状态未写入数据库。'); }
  }
  function showRecord(record, review) {
    if (!review && !canViewRecord(record)) return;
    const card=create('article','card card-lg mb-4');
    card.id=review?'club-record-review':'printable-record';
    if (!review) card.dataset.recordId=record.id;
    const body = create('div','card-body p-4');
    const heading=create('div','row align-items-start g-3 mb-4'),title=create('div','col-sm-8');
    title.append(create('h2','h1 mb-2',review?'核对单据信息':labelFor(record)));
    if (!review) title.append(create('p','text-secondary font-monospace mb-0',record.id));
    const stateCol=create('div','col-sm-4 text-sm-end'),stateLine=create('p','mb-0');
    const state=review?'待确认':recordStatus(record);
    stateLine.append(create('span','badge bg-'+statusColor(state)+'-lt',state));stateCol.append(stateLine);heading.append(title,stateCol);body.append(heading);
    const metadata=create('div','row g-4 mb-4 pb-4 border-bottom');
    const metadataFields=[['所属社团',record.club],['提交人',record.actor],['单据类型',labelFor(record)]];
    if (!review) metadataFields.splice(2,0,['创建时间',displayTime(record.date)]);
    for(const [label,value] of metadataFields) {
      const col=create('div','col-6 col-lg-3');col.append(create('p','text-secondary mb-1',label),create('p','fw-medium mb-0',value));metadata.append(col);
    }
    body.append(metadata,create('h3','h3 mb-3','单据内容'));
    if (!review && canWithdraw(record)) {
      const withdraw=action('撤回申请','btn btn-outline-danger d-print-none');
      withdraw.addEventListener('click',async()=>{
        const result=await confirmDetails('撤回申请',[
          ['单据编号',record.id],['单据类型',labelFor(record)]
        ],{button:'确认撤回',withdraw:true});
        if (!result) return;
        await changeRecord(record,canWithdraw,current=>{
          current.status='已撤回';
          current.withdrawnBy=actor;
          current.withdrawnAt=new Date().toISOString();
          if (result.reason) current.withdrawalReason=result.reason;
        });
      });
      body.append(withdraw);
    }
    if (!review && ['已撤回','已驳回'].includes(record.status) && ownsRecord(record) && isApplication(record) &&
        (record.type!=='reimburse' || availableReimbursementOrders().some(order=>order.id===record.order))) {
      const resubmit=action('重新申请','btn btn-outline-primary d-print-none');
      resubmit.addEventListener('click',()=>{
        if (requestsPage && isLoan(record)) selectRequestTab(record.type,{source:record,updateUrl:true});
        else void open(record.type,null,record);
      });
      body.append(resubmit);
    }
    const table = create('table','table table-vcenter table-bordered mb-4');
    const widths=create('colgroup'),labelColumn=create('col'),valueColumn=create('col');labelColumn.style.width='34%';valueColumn.style.width='66%';widths.append(labelColumn,valueColumn);table.append(widths);
    const rows = create('tbody');
    const appendActualReturn = () => {
      const returned=record.returnedAtIso || record.returnedAt;
      const row=create('tr');
      row.append(create('th','','实际归还时间'),create('td','',returned ? displayTime(returned) : '未记录'));
      rows.append(row);
    };
    const returnedLoan=record.type==='borrow' && (record.returnedAtIso || record.returnedAt || record.status?.startsWith('已归还'));
    for (const [label,value] of record.rows) {
      if(record.type==='purchase' && label==='采购总额')continue;
      if (record.type==='purchase' && /^采购明细 \d+$/.test(label)) {
        const match=value.match(/^(.*) × (\d+) @ ¥([\d.]+) · (.*)$/s);
        if (match) {
          const [,name,quantity,price,kind]=match;
          const heading=create('th','table-active',label);
          heading.colSpan=2;
          const group=create('tr');group.append(heading);rows.append(group);
          const details=[
            ['品目',name],['采购数量',quantity],['单价','¥'+Number(price).toFixed(2)],
            ['消耗属性',kind],['小计','¥'+(Number(quantity)*Number(price)).toFixed(2)]
          ];
          for (const [key,detail] of details) {
            const line=create('tr');
            const title=create('th','',key);title.scope='row';
            line.append(title,create('td','',detail));rows.append(line);
          }
          continue;
        }
      }
      const row = create('tr');
      const valueCell=create('td','',['计划归还时间','出售时间'].includes(label) ? displayTime(value) : value || '—');
      if (freeTextFields.has(label)) valueCell.dataset.i18nIgnore='';
      row.append(create('th','',label),valueCell); rows.append(row);
      if (label==='资产编号' && !rowValue(record,'物品名称')) {
        const name=inventory().find(item=>item.id===value)?.name;
        if (name) {
          const itemRow=create('tr');itemRow.append(create('th','','物品名称'),create('td','',name));rows.append(itemRow);
        }
      }
      if (label==='计划归还时间' && returnedLoan) appendActualReturn();
    }
    if (returnedLoan && !record.rows.some(([label])=>label==='计划归还时间')) appendActualReturn();
    if (record.applicationId) {
      const row=create('tr');row.append(create('th','','关联申请单'),create('td','',record.applicationId));rows.append(row);
    }
    if (record.status==='已撤回') {
      for (const [label,value] of [['撤回人',record.withdrawnBy],['撤回时间',displayTime(record.withdrawnAt)],['撤回原因',record.withdrawalReason]]) {
        if (!value) continue;
        const row=create('tr'),cell=create('td','text-break',value);
        if (label==='撤回原因') cell.dataset.i18nIgnore='';
        row.append(create('th','',label),cell);rows.append(row);
      }
    }
    if (record.type==='reimburse') {
      const order=records.find(r=>r.type==='purchase' && r.id===record.order && r.club===record.club);
      if (order?.lines?.length) {
        const row=create('tr');row.append(create('th','','采购物品'),create('td','',order.lines.map(line=>line.name).join('、')));rows.append(row);
      }
      if (order && Number.isFinite(order.total)) {
        const row=create('tr');row.append(create('th','','采购单总额'),create('td','','¥'+order.total.toFixed(2)));rows.append(row);
      }
    }
    table.append(rows);const details=create('div','table-responsive');details.append(table);body.append(details);
    const amount=record.type==='purchase'?record.total:record.type==='reimburse'?Number(rowValue(record,'申请金额')):record.type==='fund'?Number(rowValue(record,'实际收付金额')):null;
    if(amount!==null && Number.isFinite(amount)) {
      const summary=create('div','row justify-content-end mb-4'),col=create('div','col-sm-6 col-lg-4');
      col.append(create('p','text-secondary mb-1',record.type==='purchase'?'采购总额':record.type==='reimburse'?'申请金额':'实际收付金额'),create('p','h1 mb-0','¥'+amount.toFixed(2)));summary.append(col);body.append(summary);
    }
    if (review && isLoan(record)) {
      body.append(create('p','text-secondary',(record.type==='issue'?'发放社团':'出借社团')+'：'+record.lender));
    }
    if (!review && isLoan(record)) {
      const status=record.status || '待审批';
      const lender=record.lender || record.club;
      body.append(create('p','text-secondary','申请社团：'+record.club+' · '+(record.type==='issue'?'发放社团':'出借社团')+'：'+lender));
      const state=create('p','text-secondary','状态：'+status);
      body.append(state);
      const next=[];
      if (record.document==='application' && role==='leader' && lender===club && status==='待审批') next.push(['通过','已通过'],['驳回','已驳回']);
      if (record.document==='execution' && role==='inventory' && lender===club && status==='待发放') next.push(['确认发放',record.type==='issue'?'已领用':'已发放']);
      if (canReportReturn(record)) next.push(['申请归还','待归还验收']);
      if (record.document==='execution' && record.type==='borrow' && role==='inventory' && lender===club &&
          status==='待归还验收') {
        next.push(['验收归还','inspect-return']);
      }
      if (record.inspector) body.append(create('p','text-secondary','归还验收人：'+record.inspector));
      for (const [label,nextValue] of next) {
        const button=action(label,'btn btn-outline-primary me-2 d-print-none');
        button.addEventListener('click',async()=>{
          let value=nextValue;
          body.querySelector('[data-loan-feedback]')?.remove();
          const feedback=message=>{
            const notice=create('div','alert alert-danger mt-3',message);
            notice.dataset.loanFeedback='';notice.setAttribute('role','alert');
            body.append(notice);notice.scrollIntoView({block:'nearest'});
          };
          const itemName=inventory().find(i=>i.id===assetOf(record))?.name || rowValue(record,'物品名称');
          const details=[['关联单号',record.id],['资产编号',assetOf(record)],['物品名称',itemName]];
          if (record.document==='application' && value==='已通过' &&
              !await confirmDetails('确认生成借领单',[
                ...details,['提交人',record.actor],['用途',rowValue(record,'用途')],
                ...(record.type==='borrow'?[['计划归还时间',displayTime(rowValue(record,'计划归还时间'))]]:[])
              ])) return;
          let returnReport,returnInspection;
          if(value==='待归还验收') {
            returnReport=await confirmDetails('申报归还状态',details,{conditionLabel:'物品状态',conditionValue:'intact',reasonLabel:'归还说明（可选）'});if(!returnReport)return;
          }
          if(value==='inspect-return') {
            returnInspection=await confirmDetails('验收归还',[...details,['成员申报状态',({intact:'完好',damaged:'损坏',lost:'丢失'})[record.reportedReturnCondition]||'历史记录未申报']],{conditionLabel:'验收确认状态',conditionValue:record.reportedReturnCondition||'intact',reasonLabel:'验收说明（可选）'});if(!returnInspection)return;
            value=({intact:'已归还',damaged:'已归还 · 损坏',lost:'丢失'})[returnInspection.condition];
          }
          let rejectionReason;
          if(value==='已驳回') {
            const result=await confirmDetails('驳回申请',details,{reasonLabel:'驳回理由',reasonRequired:true});
            if(!result)return;rejectionReason=result.reason;
          }
          const kind=value==='丢失'?'丢失':value==='已归还 · 损坏'?'损坏':null;
          const reason=kind?(returnInspection.reason||record.returnNotes||('归还验收确认：'+kind)):null;
          try {
            await withLatestRecords(async()=>{
              // A document opened directly has not loaded the form's inventory yet.
              // Reload inside the shared lock before approving or handing over stock.
              if (databaseInventory && ['已通过','已发放','已领用'].includes(value)) {
                try { await loadFormStock(); }
                catch (error) {
                  feedback('无法读取最新库存，本次操作未执行。'+error.message);return;
                }
              }
              const current=records.find(r=>r.id===record.id);
              if (!current || recordStatus(current)!==status) {
                showUpdatedRecord(current);
                notify('单据状态已更新，本次操作未执行。');
                return;
              }
              record=current;
              if (['已发放','已领用'].includes(value) && !assetOptions(record.type,club,false,record).some(i=>i.id===assetOf(record))) {
                const item=inventory().find(i=>i.id===assetOf(record));
                const occupied=records.filter(r=>isLoan(r) && r.document==='execution' &&
                  assetOf(r)===assetOf(record) && ['已发放','待归还验收','已领用'].includes(r.status));
                const reports=records.filter(r=>r.type==='damage' && assetOf(r)===assetOf(record) &&
                  !['已修复','已确认报损'].includes(r.status));
                feedback('无法发放：'+(item ? item.name+'（'+item.id+'）当前状态为“'+item.status+'”。' : '未找到这件实物。')+
                  (occupied.length?'占用单据：'+occupied.map(r=>r.id+'（'+r.actor+'，'+r.status+'）').join('、')+'。':'')+
                  (reports.length?'关联报损记录：'+reports.map(r=>r.id).join('、')+'。':'')+
                  '请先处理相关记录，再确认发放。');return;
              }
              if(record.document==='application' && value==='已通过' && !assetOptions(record.type,club,false,record).some(item=>item.id===assetOf(record))) {
                feedback('该物品已被其他单据占用，不能批准本申请。');return;
              }
              if(returnReport){record.reportedReturnCondition=returnReport.condition;record.returnNotes=returnReport.reason||'';record.rows.push(['归还申报状态',({intact:'完好',damaged:'损坏',lost:'丢失'})[returnReport.condition]]);if(record.returnNotes)record.rows.push(['归还说明',record.returnNotes]);}
              if(returnInspection){record.confirmedReturnCondition=returnInspection.condition;record.returnInspectionNotes=returnInspection.reason||'';record.rows.push(['验收确认状态',({intact:'完好',damaged:'损坏',lost:'丢失'})[returnInspection.condition]],['申报是否一致',record.reportedReturnCondition===returnInspection.condition?'一致':'已更正']);}
              if (kind) record.damageId=recordDamage(record,kind,reason);
              if (returnInspection) record.inspector=actor;
              if (value.startsWith('已归还')) record.returnedAtIso=new Date().toISOString();
              if(value==='已驳回')record.rejectionReason=rejectionReason;
              record.status=value;
              if (record.document==='application' && value==='已通过' &&
                  !records.some(r=>r.applicationId===record.id)) records.push(makeOrder(record));
              await save();showUpdatedRecord(record);
            });
          } catch(error) {
            feedback(error.message || '发放或状态变更未写入数据库，请重试。');
          }
        });body.append(button);
      }
    }
    if (record.damageId && isLoan(record)) body.append(create('p','text-secondary','关联报损记录：'+record.damageId));
    if (!review && record.type==='damage') {
      const status=record.status || '已报损待确认';
      body.append(create('p','text-secondary','报损状态：'+status));
      const repair=records.find(r=>r.type==='repair' && r.damageId===record.id);
      if (repair && role==='inventory') {
        const view=action('查看维修工单：'+repair.id,'btn btn-outline-primary mb-3 d-print-none');
        view.addEventListener('click',()=>showRecord(repair));body.append(view);
      }
      if (role==='inventory' && record.club===club && ['待处理','已报损待确认'].includes(status)) {
        if (pendingReports().some(r=>r.id===record.id)) {
          const forward=action('转维修','btn btn-outline-primary me-2 d-print-none');
          forward.addEventListener('click',()=>open('repair',record));body.append(forward);
        }
        const writeOff=action('损坏不可维修','btn btn-outline-danger me-2 d-print-none');
        writeOff.addEventListener('click',async()=>{
          if (hasOpenLoan(assetOf(record))) {
            notify('这件物品还有未结借用，请先完成归还验收。');return;
          }
          const result=await confirmDetails('损坏不可维修',[['关联单号',record.id]],{
            reasonLabel:'确认原因',reasonRequired:true
          });
          if (!result) return;
          const {reason}=result;
          await changeRecord(record,current=>current.type==='damage' && current.club===club &&
            ['待处理','已报损待确认'].includes(recordStatus(current)) &&
            !hasOpenLoan(assetOf(current)),current=>{
            const now=new Date().toISOString();
            current.status='已损坏';current.resolvedAt=now;
            current.rows.push(['确认原因',reason],['确认人',actor],['确认时间',displayTime(now)]);
          });
        });body.append(writeOff);
      }
    }
    if (!review && record.type==='repair') {
      const status=record.status || '维修中';
      body.append(create('p','text-secondary','维修状态：'+status));
      body.append(create('p','fw-medium','维修价格：'+(Number.isFinite(record.repairCost)?'¥'+record.repairCost.toFixed(2):'待登记')));
      if (role==='inventory' && record.club===club && status==='维修中') {
        const finishForm=create('form','border rounded p-3 mb-3 d-print-none');
        finishForm.noValidate=true;
        const [resultBox,resultInput]=field('维修结果');
        const [costBox,costInput]=field('维修价格（元）','money');
        finishForm.append(resultBox,costBox,create('p','text-secondary small','填写实际已支付的维修费用，提交后自动生成支出流水；免费维修填 0。'));
        const message=create('p','text-danger');message.setAttribute('role','alert');
        for (const [label,value] of [['完成维修','success'],['登记维修失败','failure']]) {
          const finish=action(label,'btn btn-outline-primary me-2');finish.type='submit';finish.value=value;finishForm.append(finish);
        }
        finishForm.append(message);
        finishForm.addEventListener('submit',async event=>{
          event.preventDefault();message.textContent='';
          if (!validateForm(finishForm,message)) return;
          const result=resultInput.value.trim();
          const cost=Number(costInput.value);
          if (!result || !Number.isFinite(cost) || cost<0 || Math.abs(cost*100-Math.round(cost*100))>0.000001) {
            message.textContent='请填写维修结果及有效金额，金额最多保留两位小数。';return;
          }
          const success=event.submitter?.value==='success';
          if (cost>0 && !await confirmDetails('确认维修结果',[
            ['关联维修工单',record.id],['维修结果',result],['状态',success?'已修复':'维修失败'],['维修价格','¥'+cost.toFixed(2)]
          ])) return;
          try {
            await withLatestRecords(async()=>{
              const current=records.find(r=>r.id===record.id && r.type==='repair' && r.club===club);
              const report=records.find(r=>r.type==='damage' && r.id===current?.damageId);
              if (!current || (current.status || '维修中')!=='维修中') throw Error('维修工单已更新，请重新打开。');
              if (!report || rowValue(report,'问题类型')==='丢失') throw Error('无法核对损坏记录，丢失物品不能维修。');
              current.status=success?'已修复':'维修失败';current.repairCost=cost;
              current.rows.push(['维修结果',result],['维修价格','¥'+cost.toFixed(2)],['完成时间',displayTime(new Date().toISOString())]);
              report.status=success?'已修复':'已损坏';report.resolvedAt=new Date().toISOString();
              const existing=records.filter(r=>r.type==='fund' && (r.repairId===current.id || rowValue(r,'关联维修工单')===current.id));
              if (cost>0 && !existing.length) records.push({id:'FT-'+current.id,actor,actorId,club,type:'fund',repairId:current.id,date:new Date().toLocaleString('zh-CN'),
                rows:[['方向','支出'],['收支类别','维修支出'],['实际收付金额',cost.toFixed(2)],['摘要','物品维修：'+(inventory().find(i=>i.id===assetOf(current))?.name || assetOf(current))],['关联维修工单',current.id]]});
              if (existing.length) throw Error('该工单已有维修支出，不能重复入账，请先核对原流水。');
              await save();showUpdatedRecord(current);
            });
          } catch(error) { message.textContent=error.message; }
        });body.append(finishForm);
      }
    }
    if (!review && record.type==='purchase-request') {
      body.append(create('p','text-secondary','审核状态：'+(record.status || '待审批')));
      const canDecide=r=>r.type==='purchase-request' && role==='leader' && r.club===club && isPendingApplication(r);
      if (canDecide(record)) {
        for (const status of ['已通过','已驳回']) {
          const decide=action(status==='已通过'?'通过采购申请':'驳回采购申请','btn btn-outline-primary me-2 d-print-none');
          decide.addEventListener('click',async()=>{
            let rejectionReason;
            if(status==='已驳回') {
              const result=await confirmDetails('驳回采购申请',[['单据编号',record.id],['提交人',record.actor]],{reasonLabel:'驳回理由',reasonRequired:true});
              if(!result)return;rejectionReason=result.reason;
            }
            await changeRecord(record,canDecide,current=>{current.status=status;if(rejectionReason)current.rejectionReason=rejectionReason;});
          });
          body.append(decide);
        }
      }
    }
    if (!review && record.type==='reimburse') {
      body.append(create('p','text-secondary','报销状态：'+(record.status || '待审核')));
      const canReview=r=>r.type==='reimburse' && role==='finance' && r.club===club &&
        ['待审核','待付款'].includes(recordStatus(r));
      if(role==='finance' && record.club===club && recordStatus(record)==='待审核') {
        const reject=action('驳回报销','btn btn-outline-danger me-2 d-print-none');
        reject.addEventListener('click',async()=>{
          const result=await confirmDetails('驳回报销',[['报销单号',record.id]],{reasonLabel:'驳回理由',reasonRequired:true});if(!result)return;
          await changeRecord(record,current=>current.type==='reimburse' && current.club===club && recordStatus(current)==='待审核',current=>{current.status='已驳回';current.rejectionReason=result.reason;current.rows=current.rows.filter(([key])=>key!=='驳回理由');current.rows.push(['驳回理由',result.reason]);});
        });body.append(reject);
      }
      const canAdvance=validReimbursement(record)&&record.invoiceReady===true;
      if (canReview(record) && !canAdvance) {
        body.append(create('p','text-danger',validReimbursement(record)
          ?'本次报销的发票或附件不齐，或发票合计与申请金额不符。'
          :'报销金额无效，或无法核对采购单。'));
      }
      if (canReview(record) && canAdvance) {
        const awaiting = record.status === '待付款';
        const advance=action(awaiting?'确认实际付款并记账':'审核通过','btn btn-outline-primary me-2 d-print-none');
        advance.addEventListener('click',async()=>{
          if(advance.disabled)return;
          advance.disabled=true;
          try {
            if (awaiting && !await confirmDetails('确认实际付款并记账',[
              ['报销来源',record.id],['收支类别','采购报销'],['实际收付金额','¥'+Number(rowValue(record,'申请金额')).toFixed(2)]
            ])) return;
            await changeRecord(record,current=>canReview(current) && validReimbursement(current) &&
              current.invoiceReady===true && recordStatus(current)===(awaiting?'待付款':'待审核'),current=>{
              current.status=awaiting?'已付款':'待付款';
              if (awaiting) records.push({id:'FT-'+current.id,actor,actorId,club,type:'fund',date:new Date().toLocaleString('zh-CN'),
                rows:[['方向','支出'],['收支类别','采购报销'],['实际收付金额',rowValue(current,'申请金额')],['报销来源',current.id]]});
            });
          } finally { advance.disabled=false; }
        });
        body.append(advance);
      }
    }
    if (record.images?.length) {
      body.append(create('h3','h3 mt-4 mb-3','发票附件'));
      const attachments=create('div','row g-3');
      for (const [index,data] of record.images.entries()) {
        const col=create('div','col-sm-6 col-lg-4');
        const image=create('img','img-fluid border rounded p-2');
        if(!data){col.append(create('p','text-secondary','该历史附件无法预览'));attachments.append(col);continue;}
        image.src=data;image.alt='发票 '+(index+1);image.width=360;
        const invoice=record.invoices?.[index];if(invoice)col.append(create('p','fw-medium mb-1','发票 '+(index+1)+'：'+invoice.invoiceNumber),create('p','text-secondary small',invoice.invoicedOn+' · ¥'+Number(invoice.amount).toFixed(2)));
        if (review && record.imageNames?.[index]) {
          const filename=create('p','text-secondary text-break mb-1',record.imageNames[index]);
          filename.dataset.i18nIgnore='';col.append(filename);
        }
        col.append(image);attachments.append(col);
      }
      body.append(attachments);
    }
    if (review) {
      const footer=create('div','card-footer d-print-none');
      const buttons=create('div','btn-list justify-content-end');
      const message=create('p','text-danger mb-2');message.setAttribute('role','alert');message.hidden=true;
      const back=action('返回修改','btn btn-outline-secondary');
      const confirm=action('确认提交');
      back.addEventListener('click',review.back);
      confirm.addEventListener('click',async()=>{
        back.disabled=confirm.disabled=true;message.hidden=true;
        try { await review.submit(card); }
        catch(error) { message.textContent=error.message;message.hidden=false; }
        finally { back.disabled=confirm.disabled=false; }
      });
      buttons.append(back,confirm);footer.append(message,buttons);card.append(body,footer);
      displayCard(card);
      return;
    }
    const download = action('下载单据','btn btn-outline-primary d-print-none');
    download.addEventListener('click',async () => {
      download.disabled=true;
      try { await window.clubDownloadDocx(card,window.clubI18n.text(labelFor(record))+'-'+record.id); }
      catch { notify('单据下载失败，请确认发票图片可以正常显示后重试。'); }
      finally { download.disabled=false; }
    });
    body.append(download);
    for(const node of [...body.children])if(node.tagName==='P' && /^(状态|审核状态|报销状态|报损状态|维修状态)：/.test(node.textContent))node.remove();
    const footer=create('div','card-footer d-print-none'),buttons=create('div','btn-list justify-content-end');
    for(const button of [...body.children].filter(node=>node.tagName==='BUTTON')) {
      button.classList.remove('me-2','mb-3');buttons.append(button);
    }
    const primary=[...buttons.children].find(button=>button!==download && !button.classList.contains('btn-outline-danger'));
    if(primary){primary.classList.remove('btn-outline-primary');primary.classList.add('btn-primary');}
    footer.append(buttons);card.append(body,footer);displayCard(card);
  }
  const freeTextFields=new Set(['用途','拟采购内容','入库位置','故障描述','处理说明','损坏或丢失说明','维修结果','摘要','买方备注','确认原因','验收补充说明','审批意见','审核意见','归还说明','验收说明','驳回理由','撤回原因','发票附件']);
  function confirmDetails(heading,details,{button='确认提交',withdraw=false,reasonLabel,reasonRequired=false,conditionLabel,conditionValue='intact'}={}) {
    const card=recordPanel.querySelector('#printable-record');
    if (!card) return Promise.resolve(null);
    dismissActionReview?.();
    if (withdraw) reasonLabel='撤回原因（可选）';
    const original=card.querySelector('.card-footer');
    const review=create('form','card-footer d-print-none');
    review.noValidate=true;
    const title=create('h3','h3 mb-3',heading);
    review.append(title);
    const list=create('dl','row mb-3');
    for (const [key,value] of details) {
      const term=create('dt','col-sm-4',key);
      const detail=create('dd','col-sm-8 text-break',value || '—');
      detail.style.whiteSpace='pre-wrap';
      if (freeTextFields.has(key)) detail.dataset.i18nIgnore='';
      list.append(term,detail);
    }
    review.append(list);
    let conditionInput;
    if(conditionLabel){const label=create('label','form-label',conditionLabel);conditionInput=create('select','form-select mb-3');for(const [value,text]of [['intact','完好'],['damaged','损坏'],['lost','丢失']])conditionInput.add(new Option(text,value));conditionInput.value=conditionValue;label.append(conditionInput);review.append(label);}

    let reason;
    const message=create('p','text-danger mb-2');message.setAttribute('role','alert');message.hidden=true;
    if (withdraw) review.append(create('p','text-secondary','撤回后将停止审批，原单据会保留。'));
    if (reasonLabel) {
      const label=create('label','form-label d-block mb-3',reasonLabel);
      reason=create('textarea','form-control mt-1');
      reason.rows=2;reason.maxLength=300;reason.required=reasonRequired;
      label.append(reason);review.append(label);
      reason.addEventListener('input',()=>{message.hidden=true;});
    }
    const buttons=create('div','btn-list justify-content-end');
    const cancel=action('取消','btn btn-outline-secondary');
    const confirm=action(button,withdraw?'btn btn-danger':'btn btn-primary');confirm.type='submit';
    buttons.append(cancel,confirm);review.append(message,buttons);
    const previousFocus=document.activeElement;
    original.hidden=true;card.append(review);
    if (reason) reason.focus({preventScroll:true});
    else { title.tabIndex=-1;title.focus({preventScroll:true}); }
    review.scrollIntoView({block:'nearest'});
    return new Promise(resolve=>{
      const finish=result=>{
        dismissActionReview=undefined;review.remove();original.hidden=false;resolve(result);
      };
      dismissActionReview=()=>finish(null);
      cancel.addEventListener('click',()=>{
        finish(null);
        const current=records.find(r=>r.id===card.dataset.recordId);
        if (current) showRecord(current);
        else previousFocus?.focus();
      });
      review.addEventListener('submit',event=>{
        event.preventDefault();
        const value=reason?.value.trim();
        if (reasonRequired && !value) {
          message.textContent='请填写：'+reasonLabel;
          message.hidden=false;reason.focus();return;
        }
        finish({reason:value,condition:conditionInput?.value});
      });
    });
  }
  function refreshSaleForm() {
    const select=recordPanel.querySelector('[data-sale-stock]');if(!select)return;
    const previous=select.value,choices=saleOptions();
    select.replaceChildren(new Option(choices.length?'请选择':'暂无可出售物品',''));
    for(const item of choices)select.add(new Option(item.name+' · '+item.id+' · '+item.kind,item.id));
    select.value=choices.some(item=>item.id===previous)?previous:'';
    const submit=select.form.querySelector('button[type="submit"]');if(submit)submit.disabled=!choices.length;
  }
  function openInvoiceForm(source=null) {
    const editor=create('article','card card-lg mb-4');editor.id='club-record-form';const header=create('div','card-header');header.append(create('h2','card-title','新建报销'));editor.append(header);
    const form=create('form'),body=create('div','card-body p-4');form.noValidate=true;form.append(body);editor.append(form);
    const [orderBox,orderInput]=field('采购单号','orders',availableReimbursementOrders().map(r=>[r.id,r.id+' · '+r.actor]));
    const [amountBox,amountInput]=field('申请金额','money');amountInput.readOnly=true;amountInput.value='0.00';
    const hint=create('p','text-secondary small');body.append(orderBox,amountBox,hint,create('p','text-secondary','申请金额按发票明细自动合计，不能超过采购单总额。每张发票填写真实号码、开票日期和金额，并上传对应图片。最多 10 张，每张图片不超过 1 MB，总计不超过 8 MB。'));
    const lineHead=create('div','d-flex align-items-center justify-content-between mb-3'),add=action('添加发票','btn btn-outline-primary');lineHead.append(create('h3','h3 mb-0','发票明细'),add);body.append(lineHead);
    const linesBox=create('div');body.append(linesBox);const entries=[];
    const message=create('p','text-danger');message.setAttribute('role','alert');body.append(message);
    const refresh=()=>{let total=0;entries.forEach((entry,index)=>{entry.heading.textContent='发票 '+(index+1);entry.remove.disabled=entries.length===1;const value=Number(entry.amount.value);if(Number.isFinite(value))total+=cents(value);});amountInput.value=(total/100).toFixed(2);const order=orders('reimburse').find(r=>r.id===orderInput.value);hint.textContent=order?'采购单总额：¥'+order.total.toFixed(2):'请选择采购单';add.disabled=entries.length>=10;};
    function addInvoice(metadata={},image=null){
      if(entries.length>=10)return;const section=create('section','border rounded p-3 mb-3'),heading=create('h4','h4');section.append(heading);const grid=create('div','row g-3');section.append(grid);
      const controls=[['发票号码','text'],['开票日期','date'],['发票金额','money'],['发票图片','image']].map(([key,kind])=>{const [box,input]=field(key,kind);box.classList.add('col-md-6');grid.append(box);return input;});
      const [number,date,amount,file]=controls;number.maxLength=64;file.multiple=false;file.required=!image;number.value=metadata.invoiceNumber||'';date.value=metadata.invoicedOn||new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);amount.value=metadata.amount!==undefined?Number(metadata.amount).toFixed(2):'';
      if(image){const preview=create('img','img-fluid rounded border mb-2');preview.src=image;preview.alt='原发票图片';preview.style.maxHeight='160px';section.append(preview,create('p','text-secondary small','保留原图片，也可选择新图片替换。'));}
      const remove=action('删除此发票','btn btn-outline-danger btn-sm');section.append(remove);const entry={section,heading,remove,number,date,amount,file,image};entries.push(entry);
      remove.addEventListener('click',()=>{if(entries.length===1)return;entries.splice(entries.indexOf(entry),1);section.remove();refresh();});for(const input of controls)input.addEventListener('input',refresh);linesBox.append(section);refresh();
    }
    add.addEventListener('click',()=>addInvoice());orderInput.addEventListener('change',refresh);
    if(source?.invoices?.length)source.invoices.forEach((invoice,index)=>addInvoice(invoice,source.images?.[index]));else addInvoice();
    const requested=source?.order||new URLSearchParams(location.search).get('order');if(requested)orderInput.value=requested;refresh();
    const footer=create('div','card-footer btn-list justify-content-end'),cancel=action('取消','btn btn-outline-secondary'),submit=action('核对报销单','btn btn-primary');submit.type='submit';cancel.addEventListener('click',()=>displayCard());footer.append(cancel,submit);form.append(footer);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(submit.disabled)return;message.textContent='';refresh();if(!validateForm(form,message))return;submit.disabled=true;
      try{
        const invoices=[],images=[],seen=new Set();let bytes=0,totalCents=0;
        for(const entry of entries){const invoiceNumber=entry.number.value.trim(),invoicedOn=entry.date.value,amount=Number(entry.amount.value);if(!invoiceNumber||!invoicedOn||!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-cents(amount))>0.000001)throw Error('请完整填写每张发票，金额须大于 0，最多两位小数。');const key=invoiceNumber.toLowerCase();if(seen.has(key))throw Error('同一报销单不能重复填写相同发票号码。');seen.add(key);
          const file=entry.file.files?.[0];if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>1000000))throw Error('发票图片须为 PNG、JPEG 或 WebP，每张不超过 1 MB。');
          const image=file?await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('无法读取发票图片。'));reader.readAsDataURL(file);}):entry.image;
          if(!image)throw Error('每张发票都需要对应图片。');bytes+=file?file.size:Math.ceil((image.split(',')[1]||'').length*3/4);totalCents+=cents(amount);invoices.push({invoiceNumber,invoicedOn,amount});images.push(image);
        }
        if(bytes>8000000)throw Error('全部发票图片总计不能超过 8 MB。');await reloadDocuments();const order=availableReimbursementOrders().find(r=>r.id===orderInput.value);if(!order)throw Error('该采购单已有有效报销单或已不可用，请重新选择。');if(totalCents>cents(order.total))throw Error('发票合计金额不能超过采购单总额。');
        const draft={type:'reimburse',actor,actorId,club,order:order.id,invoices,images,rows:[['采购单号',order.id],['申请金额',(totalCents/100).toFixed(2)],...invoices.map((invoice,index)=>['发票 '+(index+1),invoice.invoiceNumber+' · '+invoice.invoicedOn+' · ¥'+invoice.amount.toFixed(2)])]};
        showRecord(draft,{back:()=>displayCard(editor),submit:card=>withLatestRecords(async()=>{if(!card.isConnected)return;const current=availableReimbursementOrders().find(r=>r.id===draft.order);if(!current||totalCents>cents(current.total))throw Error('采购单或报销状态已更新，请返回重新核对。');let stamp=Date.now(),id;do{id='RE-'+(stamp++).toString(36).toUpperCase();}while(records.some(r=>r.id===id));const record={...draft,id,date:new Date().toLocaleString('zh-CN')};records.push(record);await save();showUpdatedRecord(records.find(r=>r.id===id)||record);})});
      }catch(error){message.textContent=error.message;}finally{submit.disabled=false;}
    });displayCard(editor);
  }

  function openBatchReceipt() {
    const editor=create('article','card card-lg mb-4');editor.id='club-record-form';
    const header=create('div','card-header');header.append(create('h2','card-title','新建入库'));editor.append(header);
    const form=create('form'),body=create('div','card-body p-4');form.append(body);editor.append(form);

    const choices=orders('receipt'),checks=[];
    const allLabel=create('label','form-check mb-3'),all=create('input','form-check-input');all.type='checkbox';allLabel.append(all,create('span','form-check-label','全选待入库明细'));body.append(allLabel);
    const refresh=()=>{const n=checks.filter(c=>c.input.checked).length;all.checked=checks.length>0&&n===checks.length;all.indeterminate=n>0&&n<checks.length;};
    for(const order of choices){
      const section=create('section','border rounded p-3 mb-3');section.append(create('h3','h4 mb-3',order.id+' · '+order.actor));
      order.lines.forEach((line,index)=>{const remaining=remainingUnits(order,index);if(!remaining)return;
        const label=create('label','form-check border rounded p-3 ps-5 mb-2'),input=create('input','form-check-input');input.type='checkbox';input.value=order.id+':'+index;
        const content=create('span','form-check-label d-block');content.append(create('strong','d-block',line.name),create('span','text-secondary small',line.kind+' · × '+remaining));
        label.append(input,content);section.append(label);checks.push({input,order,lineIndex:index,remaining});input.addEventListener('change',refresh);
      });body.append(section);
    }
    all.addEventListener('change',()=>{for(const c of checks)c.input.checked=all.checked;refresh();});
    const requested=new URLSearchParams(location.search).get('order');for(const c of checks)c.input.checked=c.order.id===requested;refresh();
    const [locationBox,locationInput]=field('入库位置');locationInput.maxLength=150;body.append(locationBox);
    const message=create('p','text-danger mt-3');message.setAttribute('role','alert');body.append(message);
    const footer=create('div','card-footer btn-list justify-content-end'),cancel=action('取消','btn btn-outline-secondary'),submit=action('核对入库单','btn btn-primary');submit.type='submit';submit.disabled=!choices.length;
    cancel.addEventListener('click',()=>displayCard());footer.append(cancel,submit);form.append(footer);
    form.addEventListener('submit',event=>{
      event.preventDefault();const selectedChecks=checks.filter(c=>c.input.checked),selected=[...new Set(selectedChecks.map(c=>c.order.id))];message.textContent='';
      if(!selected.length){message.textContent='请至少勾选一条入库明细。';return;}
      if(selected.length>50){message.textContent='每次最多入库 50 个采购单。';return;}
      if(!locationInput.value.trim()){message.textContent='请填写入库位置。';locationInput.focus();return;}
      const location=locationInput.value.trim();
      function prepare(){
        const ids=new Set([...inventory().map(i=>i.id),...records.flatMap(r=>(r.stock||[]).map(i=>i.id))]);let sequence=1,stamp=Date.now();
        return selected.map(orderId=>{
          const order=orders('receipt').find(r=>r.id===orderId);if(!order)throw Error('采购单 '+orderId+' 已入库或已更新，请重新选择。');
          const chosen=selectedChecks.filter(c=>c.order.id===orderId),selectedLineIndexes=chosen.map(c=>c.lineIndex);const receiptLines=[],stock=[],rows=[['采购单号',orderId],['入库位置',location]];let units=0;
          order.lines.forEach((line,index)=>{if(!selectedLineIndexes.includes(index))return;const count=remainingUnits(order,index);if(!count||count!==chosen.find(c=>c.lineIndex===index).remaining)throw Error('所选明细已更新，请返回重新选择。');units+=count;receiptLines.push({lineIndex:index,units:count});rows.push(['入库明细 '+(index+1),line.name+' × '+count]);
            for(let i=0;i<count;i++){let id;do{id=clubId+assetSuffix(sequence++);}while(ids.has(id));ids.add(id);stock.push({id,club,name:line.name,kind:line.kind,location,lineIndex:index});}
          });
          let id;do{id='IN-'+(stamp++).toString(36).toUpperCase();}while(records.some(r=>r.id===id));
          return{id,type:'receipt',actor,actorId,club,order:orderId,fullOrder:true,selectedLineIndexes,receiptLines,lines:receiptLines,units,stock,rows,status:'已登记',date:new Date().toLocaleString('zh-CN')};
        });
      }
      const review=create('article','card card-lg mb-4');review.id='club-record-review';const reviewBody=create('div','card-body p-4');reviewBody.append(create('h2','h2','核对入库单'),create('p','text-secondary','将分别生成 '+selected.length+' 张入库单。'));
      try{for(const draft of prepare()){const section=create('section','border rounded p-3 mb-3');section.append(create('h3','h3',draft.order));for(const [key,value]of draft.rows)section.append(create('p','mb-1',key+'：'+value));reviewBody.append(section);}}catch(error){message.textContent=error.message;return;}
      const errorBox=create('p','text-danger');errorBox.setAttribute('role','alert');reviewBody.append(errorBox);review.append(reviewBody);
      const buttons=create('div','card-footer btn-list justify-content-end'),back=action('返回修改','btn btn-outline-secondary'),confirm=action('确认入库（'+selected.length+' 张）','btn btn-primary');buttons.append(back,confirm);review.append(buttons);
      back.addEventListener('click',()=>displayCard(editor));confirm.addEventListener('click',async()=>{
        if(confirm.disabled)return;confirm.disabled=true;back.disabled=true;errorBox.textContent='';
        try{await withLatestRecords(async()=>{await loadFormStock();const drafts=prepare();records.push(...drafts);await save();renderRecords();renderToolbar();displayCard();notify('入库成功，已分别生成 '+drafts.length+' 张入库单。');feedback.classList.remove('alert-danger');feedback.classList.add('alert-success');});}
        catch(error){errorBox.textContent=error.message;confirm.disabled=false;back.disabled=false;}
      });displayCard(review);
    });displayCard(editor);
  }

  async function submitLoanDraft(draft,item,picker,editor,card) {
    if (!card.isConnected) return;
    const prefix=draft.direct?(draft.type==='borrow'?'LO':'IO'):fields[draft.type][1];
    const stamp=Date.now().toString(36).toUpperCase();
    const suffix=crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();
    const record={...draft,id:prefix+'-'+stamp+'-'+suffix,date:new Date().toLocaleString('zh-CN')};
    try {
      applyServer(await businessRequest('commit',{changes:[{document:record}]}));
    } catch (error) {
      let unavailable=false;
      if ([404,409,422].includes(error.status)) {
        try { unavailable=!(await picker.stillAvailable(item)); }
        catch { /* Keep the server error if the current availability cannot be checked. */ }
      }
      if (!unavailable) throw error;
      picker.markUnavailable(item);
      if (card.isConnected) displayCard(editor);
      return;
    }
    if (requestEditors.get(draft.type)===editor) requestEditors.delete(draft.type);
    if (card.isConnected) selectRequestTab('records',{saved:record,updateUrl:true});
    else renderRecords();
  }
  async function open(type,linked=null,source=null,requestedAsset=null,requestedScope='cross') {
    if(type==='damage'&&!['leader','inventory'].includes(role))return;
    if (databaseInventory && ['damage','repair','sale','receipt'].includes(type)) {
      try { await loadFormStock(); }
      catch (error) { notify(error.message || '无法读取数据库库存。'); return; }
    }
    if (type==='repair' && (role!=='inventory' || !linked || !pendingReports().some(r=>r.id===linked.id))) return;
    if(type==='sale' && role!=='leader')return;
    const [,prefix,def] = fields[type];
    if(type==='receipt')return openBatchReceipt();
    if(type==='reimburse')return openInvoiceForm(source);
    const formTitle=title[type];
    const editor=create('article','card card-lg mb-4');
    editor.id='club-record-form';
    const head=create('div','card-header px-4 py-3');
    head.append(create('h2','card-title h2 mb-0',formTitle));
    const form=create('form');
    form.noValidate=true;
    const formContent=create('div','card-body p-4');form.append(formContent);
    const sourceAsset=source && assetOf(source);
    const sourceScope=source && (source._ownerClubId?source._ownerClubId===clubId:source.lender===club)?'own':'cross';
    const picker=['borrow','issue'].includes(type)?createLoanPicker(type,requestedAsset || sourceAsset,
      requestedAsset?requestedScope:sourceAsset?sourceScope:'own'):null;
    const definitions = [...def];
    if (linked && type==='repair') definitions.shift();
    if (linked) formContent.append(create('p','text-secondary',
      '关联单号：'+linked.id+' · '+(inventory().find(i=>i.id===assetOf(linked))?.name || assetOf(linked) || '')));
    if (type === 'purchase' && role !== 'leader') definitions.unshift(['已通过的本人采购申请','request']);
    const fieldContainer=picker?create('div','col-12 col-lg-5'):type==='purchase'?create('div','row g-3 mb-4'):formContent;
    if(type==='purchase')formContent.append(create('h3','h3 mb-3','采购信息'),fieldContainer);
    if (picker) {
      const columns=create('div','row g-4');
      fieldContainer.append(create('h3','h3 mb-3','申请信息'));
      columns.append(fieldContainer,picker.element);formContent.append(columns);
    }
    const inputs = definitions.map(([key,kind]) => {
      const choices = kind==='orders' ? (type==='reimburse'?availableReimbursementOrders():orders(type)).map(r => [r.id,r.id+' · '+r.actor]) :
        kind==='direction' ? [['收入','收入'],['支出','支出']] :
        kind==='request' ? [
          ...approvedRequests()
            .map(r=>[r.id,r.id+' · 已通过 · '+r.actor])
        ] :
        kind==='sale-stock' ? saleOptions().map(i=>[i.id,i.name+' · '+i.id+' · '+i.kind]) :
        kind==='damage-stock' ? damageOptions().map(i=>[i.id,i.name+' · '+i.id]) :
        kind==='damage-kind' ? [['损坏','损坏'],['丢失','丢失']] :
        kind==='damage-report' ? pendingReports().map(r=>[r.id,r.id+' · '+(inventory().find(i=>i.id===assetOf(r))?.name || assetOf(r))]) : [];
      const [box,input] = field(key,kind,choices);
      if(kind==='sale-stock')input.dataset.saleStock='';
      if(type==='sale' && kind==='datetime-local')input.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
      if(type==='borrow' && kind==='datetime-local')input.min=new Date(Date.now()+60000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
      if(type==='sale' && key==='买方备注'){input.required=false;input.placeholder='可选';}
      if(type==='purchase'){box.classList.add('col-md-6');box.classList.remove('mb-3');if(kind==='date')input.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);}
      fieldContainer.append(box);return [key,kind,input];
    });
    if (picker && ['leader','inventory'].includes(role)) fieldContainer.append(create('p','text-secondary small','本社物资免审批；跨社团物资由所属社团社长审批后发放。'));
    if (type==='reimburse') {
      const orderInput=inputs.find(([key])=>key==='采购单号')[2];
      const amountInput=inputs.find(([key])=>key==='申请金额')[2];
      const hint=create('p','text-secondary small');
      amountInput.parentElement.after(hint);
      orderInput.addEventListener('change',()=>{
        const order=orders(type).find(r=>r.id===orderInput.value);
        if (Number.isFinite(order?.total)) {
          amountInput.max=order.total.toFixed(2);
          hint.textContent='采购单总额：¥'+amountInput.max;
        } else { amountInput.removeAttribute('max');hint.textContent=''; }
      });
    }
    const items = [];
    if(type==='fund'){
      formContent.append(create('p','text-secondary small','采购报销请在对应报销单确认付款。'));
    }
    if (type === 'purchase') {
      const lineHeader=create('div','d-flex align-items-center justify-content-between gap-3 mb-3');
      lineHeader.append(create('h3','h3 mb-0','采购明细列表'));
      const add=action('添加明细','btn btn-outline-primary btn-sm');lineHeader.append(add);formContent.append(lineHeader);
      const responsive=create('div','table-responsive border rounded');
      const table=create('table','table table-vcenter mb-0');table.style.minWidth='900px';
      const head=create('thead'),titles=create('tr');
      for(const label of ['#','品目','消耗属性','数量','实际单价（元）','小计',''])titles.append(create('th','',label));
      head.append(titles);table.append(head);const rows=create('tbody');table.append(rows);responsive.append(table);formContent.append(responsive);
      const totalBox=create('div','d-flex flex-wrap justify-content-between align-items-center gap-3 border rounded bg-surface-secondary p-3 mt-3');
      const count=create('span','text-secondary');count.append(create('span','','明细数量'),document.createTextNode('：'));
      const countValue=create('span');count.append(countValue);
      const total=create('div','text-end');total.append(create('div','text-secondary mb-1','采购总额'));
      const totalValue=create('div','h2 mb-0','¥0.00');totalValue.dataset.purchaseTotal='';total.append(totalValue);totalBox.append(count,total);formContent.append(totalBox);
      const refresh=()=>{
        let sum=0;
        items.forEach((item,index)=>{
          const [name,quantity,price,kind]=item;
          const row=name.closest('tr');row.querySelector('[data-line-number]').textContent=String(index+1);
          for(const [input,label] of [[name,'品目'],[quantity,'数量'],[price,'实际单价（元）'],[kind,'消耗属性']])input.setAttribute('aria-label',label+' '+(index+1));
          const subtotal=Number(quantity.value)*cents(price.value);
          const value=Number.isFinite(subtotal)?subtotal:0;sum+=value;
          row.querySelector('[data-line-subtotal]').textContent='¥'+(value/100).toFixed(2);
          row.querySelector('[data-remove-line]').disabled=items.length===1;
        });
        add.disabled=items.length>=100;
        countValue.textContent=String(items.length);totalValue.textContent='¥'+(sum/100).toFixed(2);
      };
      const addLine = () => {
        const row=create('tr'),number=create('td','text-secondary');number.dataset.lineNumber='';row.append(number);
        const [name,quantity,price,kind]=[['品目','text'],['数量','quantity'],['实际单价（元）','money'],['消耗属性','kind']].map(([key,kind]) => {
          const [,input] = field(key,kind,kind==='kind'?[['非消耗品','非消耗品'],['消耗品','消耗品']]:[]);input.classList.remove('mt-1');return input;
        });
        name.placeholder='品目';name.style.minWidth='180px';kind.style.minWidth='165px';quantity.style.width='90px';price.style.width='125px';
        quantity.max='9999';quantity.value='1';price.value='0.00';kind.value='非消耗品';
        for(const input of [name,kind,quantity,price]){const cell=create('td');cell.append(input);row.append(cell);input.addEventListener('input',refresh);input.addEventListener('change',refresh);}
        const subtotal=create('td','fw-medium text-nowrap');subtotal.dataset.lineSubtotal='';row.append(subtotal);
        const cell=create('td'),remove=action('','btn btn-ghost-danger btn-icon');remove.dataset.removeLine='';remove.setAttribute('aria-label','删除明细');
        remove.innerHTML='<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/></svg>';
        const item=[name,quantity,price,kind];
        remove.addEventListener('click',()=>{if(items.length===1)return;items.splice(items.indexOf(item),1);row.remove();refresh();});cell.append(remove);row.append(cell);rows.append(row);items.push(item);refresh();
      };
      add.addEventListener('click',addLine);addLine();
    }
    const message = create('p','text-danger mt-3 mb-0');message.setAttribute('role','status');message.hidden=true;
    const submit = create('button','btn btn-primary','核对单据信息');submit.type='submit';
    if(type==='sale' && !saleOptions().length){submit.disabled=true;inputs.find(([,kind])=>kind==='sale-stock')[2].options[0].text='暂无可出售物品';}
    formContent.append(message);
    const footer=create('div','card-footer');
    const buttons=create('div','btn-list justify-content-end');
    const cancel=action('取消','btn btn-outline-secondary');
    cancel.addEventListener('click',()=>{
      const previous=linked || source;
      const current=previous && records.find(r=>r.id===previous.id);
      if (picker) {
        requestEditors.delete(type);
        if (current) selectRequestTab('records',{saved:current,updateUrl:true});
        else selectRequestTab(type,{updateUrl:true});
      } else if (current) showRecord(current);
      else displayCard();
    });
    buttons.append(cancel,submit);footer.append(buttons);form.append(footer);editor.append(head,form);
    const invoiceInput=inputs.find(([,kind])=>kind==='image')?.[2];
    if (invoiceInput && source?.images?.length) {
      invoiceInput.required=false;
      invoiceInput.parentElement.after(create('p','text-secondary small','将沿用原发票附件，也可选择新图片替换。'));
    }
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (submit.disabled) return;
      message.textContent='';message.hidden=true;
      if (!validateForm(form,message)) return;
      const selectedItem=picker?.selected;
      if (picker && !selectedItem) {
        message.textContent='请选择物品。';message.hidden=false;
        picker.focus();return;
      }
      submit.disabled=true;
      const values=new Map(selectedItem?[['资产编号',selectedItem.id]]:[]);
      for (const [key,kind,input] of inputs) if (kind!=='image') values.set(key,input.value);
      const purchaseItems=items.map(line=>line.map(input=>input.value));
      const files=Array.from(invoiceInput?.files || []);
      const imageNames=files.length?files.map(file=>file.name):(source?.imageNames || []);
      const order=values.get('采购单号');
      const requestId=values.get('已通过的本人采购申请');
      function prepareRecord(allocateStock=false) {
        if(type==='fund'&&['采购支出','采购报销'].includes(values.get('收支类别')?.trim())){
          throw Error('采购报销请在对应报销单确认付款。');
        }
        const rows=Array.from(values,([key,value])=>[key,value]);
        let units=0, total=0, lineIndex=null;
        const lines=[];
        const stock=[];
        let asset=values.get('资产编号');
        let damageId;
        let report;
        if (type==='repair') {
          damageId=linked?.id || values.get('关联报损记录');
          report=pendingReports().find(r=>r.id===damageId);
          if (!report) throw Error('请选择本社团待处理的损坏记录。');
          asset=assetOf(report);
          if (hasOpenLoan(asset)) {
            throw Error('该物品尚未完成归还验收。');
          }
          if (linked) rows.unshift(['关联报损记录',damageId]);
          rows.unshift(['资产编号',asset]);
        }
        const selectedAsset=selectedItem || (type==='sale'?saleOptions():type==='damage'?damageOptions():[]).find(i=>i.id===asset);
        if (type==='damage' && !selectedAsset) throw Error('该物品不可报损，或已有待处理报损记录。');
        if (type==='sale' && !selectedAsset) {
          refreshSaleForm();throw Error('该物品当前不可出售，请重新选择可用物品。');
        }
        const lender=selectedAsset?.club;
        if (['borrow','issue'].includes(type) && !lender) throw Error('所选物品不可办理该申请。');
        if (selectedAsset) rows.splice(1,0,['物品名称',selectedAsset.name]);
        if (picker) rows.splice(2,0,['出借社团',lender]);
        if (type==='purchase') {
          if (role!=='leader' && !approvedRequests().some(r=>r.id===requestId)) throw Error('需要本人已获批且尚未登记的采购申请。');
          if(!purchaseItems.length || purchaseItems.length>100)throw Error('采购单须有 1 至 100 条明细。');
          let totalCents=0;
          for (const [i,[name,quantity,price,kind]] of purchaseItems.entries()) {
            const count=Number(quantity),unitPrice=Number(price);
            if(!name.trim() || !Number.isSafeInteger(count) || count<1 || count>9999 || !Number.isFinite(unitPrice) || unitPrice<0 || Math.abs(unitPrice*100-cents(unitPrice))>0.000001)throw Error('请检查采购明细。每行数量须为 1 至 9999 的整数，单价须为非负金额。');
            units+=count;totalCents+=count*cents(unitPrice);
            lines.push({name:name.trim(),units:count,kind,unitPrice,lineTotal:count*cents(unitPrice)/100});
            rows.push(['采购明细 '+(i+1),name.trim()+' × '+quantity+' @ ¥'+unitPrice.toFixed(2)+' · '+kind]);
          }
          total=totalCents/100;
          rows.push(['采购总额','¥'+total.toFixed(2)]);
        }
        if (type==='receipt') {
          const chosen=orders(type).find(r=>r.id===order);if(!chosen)throw Error('请选择有效的采购单。');
          const ids=new Set([...inventory().map(item=>item.id),...records.flatMap(record=>(record.stock||[]).map(item=>item.id))]);let sequence=1;
          chosen.lines.forEach((line,index)=>{
            const count=Math.max(0,line.units-receivedUnits(order,index));if(!count)return;
            units+=count;lines.push({lineIndex:index,units:count});rows.push(['入库明细 '+(index+1),line.name+' × '+count]);
            if(allocateStock)for(let i=0;i<count;i++){
              let id;do{id=clubId+assetSuffix(sequence++);}while(ids.has(id));ids.add(id);
              stock.push({id,club,name:line.name,kind:line.kind,location:values.get('入库位置'),lineIndex:index});
            }
          });if(!units)throw Error('该订单已全部入库。');
        }
        if (type==='reimburse' && !availableReimbursementOrders().some(r=>r.id===order)) {
          throw Error('该采购单已有报销单，或已不可用。');
        }
        const draft={actor,actorId,club,type,order,requestId,units,total,lines,lineIndex,stock,asset,lender,rows};
        if(type==='receipt'){draft.fullOrder=true;draft.receiptLines=lines;}
        if (type==='sale') {
          const saleTime=dateTime(values.get('出售时间'));
          if (!saleTime) throw Error('请填写有效的出售时间。');
          const price=Number(values.get('售价（元）'));if(!Number.isFinite(price)||price<=0)throw Error('请填写大于 0 的售价。');
          draft.salePrice=price;draft.status='已出售';draft.saleAtIso=saleTime.toISOString();
        }
        if (type==='damage') {
          draft.reporterClub=club;
          draft.status=values.get('问题类型')==='丢失'?'已丢失':'已报损待确认';
          draft.club=selectedAsset.club;
          if (draft.status==='已丢失' && (hasOpenLoan(asset) || ['已发放','待归还验收'].includes(selectedAsset.status))) {
            throw Error('物品正在借用，请由借用人申报归还，再由物资负责人验收确认丢失。');
          }
          const loan=records.find(r=>r.type==='borrow' && r.document==='execution' && assetOf(r)===asset &&
            ['已发放','待归还验收'].includes(r.status));
          if (loan) { draft.loanId=loan.id;rows.push(['关联借用单',loan.id]); }
        }
        if (type==='repair') {
          draft.status='维修中';draft.damageId=damageId;
        }
        if (type==='reimburse' && !validReimbursement(draft)) throw Error('申请金额不得超过采购单总额。');
        if (isLoan(draft)) {
          const skipApproval=['leader','inventory'].includes(role)&&selectedAsset.clubId===clubId;
          draft.document=skipApproval?'execution':'application';
          if (skipApproval) {
            draft.direct=true;
            draft.status=type==='borrow'?'已发放':'已领用';
          }
        }
        return {draft,report};
      }
      try {
        if (!picker) await reloadDocuments();
        const {draft}=prepareRecord();
        if (files.some(file=>!['image/png','image/jpeg','image/webp'].includes(file.type) || !file.size || file.size>1000000)) {
          throw Error('发票请上传 PNG、JPEG 或 WebP 图片，每张不超过 1 MB。');
        }
        const images=files.length?await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(Error('无法读取发票图片。'));
          reader.readAsDataURL(file);
        }))):(source?.images || []);
        if (!editor.isConnected) return;
        draft.images=images;draft.imageNames=imageNames;
        showRecord(draft,{
          back:()=>{
            displayCard(editor);refreshSaleForm();
          },
          submit:card=>picker?queueWorkflow(()=>submitLoanDraft(draft,selectedItem,picker,editor,card)):withLatestRecords(async()=>{
            if (!card.isConnected) return;
            if(databaseInventory && type==='receipt')await loadFormStock();
            const {draft:record,report}=prepareRecord(true);
            if (record.loanId!==draft.loanId) throw Error('关联借用单已更新，请重新核对单据信息。');
            const idPrefix=record.direct?(type==='borrow'?'LO':'IO'):prefix;
            let stamp=Date.now();
            do { record.id=idPrefix+'-'+(stamp++).toString(36).toUpperCase(); }
            while (records.some(existing=>existing.id===record.id));
            record.date=new Date().toLocaleString('zh-CN');
            record.images=images;
            if (imageNames.length) record.imageNames=imageNames;
            if (type==='sale') record.rows.unshift(['出售编号',record.id]);
            if (type==='receipt') record.rows.push(['新建资产编号',record.stock.map(i=>i.id).join('、')]);
            if (report) report.status='维修中';

            records.push(record);
            try { await save(); }
            catch(error) { throw Error(error.message || '本次单据未写入数据库，请重试。'); }
            showUpdatedRecord(record);
          })
        });
      } catch(error) { message.textContent=error.message;message.hidden=false; }
      finally { submit.disabled=type==='sale' && !saleOptions().length; }
    });
    const query=new URLSearchParams(location.search);
    for(const [,kind,input] of inputs) {
      const requested=kind==='request'?query.get('request'):kind==='orders'?query.get('order'):null;
      if(requested && [...input.options].some(option=>option.value===requested)){input.value=requested;input.dispatchEvent(new Event('change'));}
    }
    if (source) {
      for (const [key,kind,input] of inputs) {
        if (kind==='image') continue;
        const value=rowValue(source,key) || '';
        if (input.tagName==='SELECT' && ![...input.options].some(option=>option.value===value)) continue;
        input.value=value;input.dispatchEvent(new Event('change'));
      }
    }
    if (picker) {
      requestEditors.set(type,editor);
      displayCard(editor,false);
      void picker.start();
    } else displayCard(editor);
  }
  function renderToolbar() {
    for (const link of document.querySelectorAll('[data-create-action]')) {
      const type=link.dataset.createAction;
      const disabled=(type==='purchase' && role!=='leader' && !approvedRequests().length) ||
        (type==='reimburse' && !availableReimbursementOrders().length) ||
        (type==='receipt' && !orders('receipt').length);
      link.classList.toggle('disabled',disabled);link.setAttribute('aria-disabled',String(disabled));
      link.tabIndex=disabled?-1:0;
    }
  }
  const pageParams=new URLSearchParams(location.search);
  if (requestsPage) {
    setupRequestTabs(pageParams);
    renderNotifications();
  } else {
    renderRecords();
    if(catalogPage || page.dataset.page==='dashboard')void loadDatabaseInventory();
    renderToolbar();
    const requestedDocument=pageParams.get('document');
    if(requestedDocument){const record=records.find(r=>r.id===requestedDocument && categories[page.dataset.page]?.includes(r.type) && canViewRecord(r));if(record)showRecord(record);}
    const requestedAction=pageParams.get('create');
    if (requestedAction && fields[requestedAction]) {
      if (menuTypes().includes(requestedAction) &&
          (requestedAction!=='reimburse' || availableReimbursementOrders().length)) {
        void open(requestedAction);
      } else if (requestedAction==='reimburse') {
        recordList.append(create('div','alert alert-info','目前没有可提交报销的采购单。'));
      }
    }
  }
  async function refreshDatabaseView() {
    if(workflowBusy || document.hidden || document.querySelector('#club-record-form,#club-record-review') ||
        (requestsPage && (currentRequestTab!=='records' || !documentGeneration || requestDocumentLoad)))return;
    const openedId=document.querySelector('#printable-record')?.dataset.recordId;
    const view=requestView;
    try {
      const old=JSON.stringify(serverSnapshot);
      if (requestsPage) await loadRequestDocuments();
      else await reloadDocuments();
      if (requestsPage && view!==requestView) return;
      if(old!==JSON.stringify(serverSnapshot)) {
        renderRecords();renderToolbar();refreshSaleForm();
        if(openedId && !dismissActionReview && document.querySelector('#printable-record')?.dataset.recordId===openedId) {
          const opened=records.find(record=>record.id===openedId);if(opened)showRecord(opened);
        }
        if(catalogPage || page.dataset.page==='dashboard')await loadDatabaseInventory();
      }else renderNotifications();
    }catch(error){console.error('Database refresh:',error);}
  }
  setInterval(()=>void refreshDatabaseView(),10000);
  window.addEventListener('focus',()=>void refreshDatabaseView());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshDatabaseView();});
  async function refreshJoinApplications() {
    if(role!=='leader' || !databaseInventory || document.hidden)return;
    try {
      const endpoint=new URL('../api/discovery.php',assetRoot);endpoint.searchParams.set('action','applications');endpoint.searchParams.set('club',clubId);
      const response=await fetch(endpoint,{cache:'no-store'});const data=await response.json();if(!response.ok)return;
      const next=data.rows.filter(r=>r.status==='pending');
      if(JSON.stringify(next)!==JSON.stringify(pendingJoinApplications)) {
        pendingJoinApplications=next;
        if(page.dataset.page==='dashboard')renderRecords();
        renderNotifications();
      }
    }catch(error){console.error('Join application reminders:',error);}
  }
  void refreshJoinApplications();
  setInterval(()=>void refreshJoinApplications(),15000);
  window.addEventListener('focus',()=>void refreshJoinApplications());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshJoinApplications();});
  setInterval(()=>renderNotifications(),60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderNotifications();});
})().catch(error=>{console.error(error);const page=document.querySelector('main[data-page]');if(page){const box=document.createElement('div');box.className='alert alert-danger';box.textContent=error.message;page.prepend(box);}});
