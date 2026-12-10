(async () => {
  const page = document.querySelector('main[data-page]');
  if (!page || page.dataset.page==='members') return;
  const { actor, actorId, club, clubId, role } = page.dataset;
  const recordStorage = 'club-user-created-records-v2';
  const clubStorage = recordStorage+':'+clubId;
  const databaseInventory = true;
  const catalogPage = ['assets','asset-detail'].includes(page.dataset.page);
  const dashboardPage = page.dataset.page==='dashboard';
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
  const pageParams=new URLSearchParams(location.search);
  const purchasePage=page.dataset.page==='purchase';
  const initialAction=pageParams.get('create');
  const loanFormTypes=['borrow','issue'];
  const initialLoanForm=page.dataset.page==='requests' && (initialAction==='loan' || loanFormTypes.includes(initialAction));
  const needsOwnStock=['damage','repair-request','repair','sale'];
  const businessTimeout=20000;
  let serverSnapshot=[],serverEvents=[],serverInbox={messages:[],states:{}},workflowBusy=false;
  let workflowQueue=Promise.resolve(),inboxSaveTimer,documentsLoaded=false,documentLoad;
  let businessCsrf, documentGeneration=0, documentRefreshTimer;
  async function businessRequest(action, data, {signal,receiptSubmit=false,documentId,refreshAuth=true}={}) {
    const endpoint=new URL('../api/workflows.php',assetRoot);endpoint.searchParams.set('action',action);
    const options={cache:'no-store',signal};
    if (action==='list' || action==='commit') endpoint.searchParams.set('view','compact');
    if (purchasePage && (action==='list' || action==='commit')) endpoint.searchParams.set('purchase_progress','1');
    if (documentId) endpoint.searchParams.set('document',documentId);
    if (receiptSubmit) endpoint.searchParams.set('receipt_submit','1');
    else if (action==='commit') endpoint.searchParams.set('result','changes');
    let sentCsrf;
    if(data) {
      if (!businessCsrf) {
        const authResponse=await fetch(new URL('../api/auth.php?action=me',assetRoot),{cache:'no-store',signal});
        const session=await authResponse.json();
        if(!authResponse.ok || !session?.user)throw Object.assign(Error(session?.error || 'Please sign in again.'),{httpStatus:authResponse.ok?401:authResponse.status});
        businessCsrf=session.csrf;
      }
      sentCsrf=businessCsrf;
      options.method='POST';options.headers={'Content-Type':'application/json','X-CSRF-Token':sentCsrf};options.body=JSON.stringify({club:clubId,...data});
    }else endpoint.searchParams.set('club',clubId);
    const response=await fetch(endpoint,options);let result;
    try { result=await response.json(); }
    catch (error) { if (signal?.aborted) throw error;throw Error('The business service returned an invalid response.'); }
    if (data && response.status===403 && result?.code==='csrf' && refreshAuth) {
      if (businessCsrf===sentCsrf) businessCsrf=undefined;
      return businessRequest(action,data,{signal,receiptSubmit,documentId,refreshAuth:false});
    }
    if(!response.ok || result?.ok!==true)throw Object.assign(Error(result?.error || 'The database request failed.'),{httpStatus:response.status});
    if ((action==='list' || (action==='commit' && !receiptSubmit)) && !Array.isArray(result.records)) {
      throw Error('The business service returned an invalid response.');
    }
    if (typeof result.csrf==='string') businessCsrf=result.csrf;
    return result;
  }
  function applyServer(result) {
    records=readRecords(JSON.stringify(result.records));serverSnapshot=structuredClone(records);serverEvents=result.events || [];
    serverInbox=result.inbox || {messages:[],states:{}};
    documentsLoaded=true;
  }
  function reloadDocuments() {
    const generation=documentGeneration;
    if (!documentLoad || documentLoad.generation!==generation) {
      const signal=AbortSignal.timeout(businessTimeout);
      const request=businessRequest('list',undefined,{signal}).then(result=>{
        if (generation!==documentGeneration) return;
        applyServer(result);
        cacheDocuments(result.records);
      }).finally(()=>{if(documentLoad?.request===request) documentLoad=null;});
      documentLoad={generation,request};
    }
    return documentLoad.request;
  }
  function refreshSubmittedDocuments(type) {
    clearTimeout(documentRefreshTimer);
    documentRefreshTimer=setTimeout(()=>{
      if(workflowBusy) return;
      renderRecords(type);
      renderToolbar();
      void reloadDocuments().then(()=>{
        if(!workflowBusy) {renderRecords();renderToolbar();}
      },error=>console.error('Document refresh:',error));
    },0);
  }

  function workspaceHref(section, params = location.search) {
    const url = new URL('../club.php', assetRoot);
    url.search = new URLSearchParams(params);
    url.searchParams.set('club', clubId);
    url.searchParams.set('page', section);
    return url.href;
  }
  window.clubI18n?.register({
    '报修单':'Repair Request',
    '报修记录':'Repair Requests',
    '处理报修':'Handle Repair Request',
    '本社团暂无可报修物品':'No equipment is available to report for repair',
    '没有匹配的可报修物品，请更换关键词。':'No matching equipment. Try another keyword.',
    '该物品不可报修，或已有待处理记录。':'This item cannot be reported for repair or already has an open report.',
    '请填写故障描述。':'Describe the fault.',
    '待处理报损与报修':'Open Damage and Repair Reports',
    '报修已转维修':'Repair Is in Progress',
    '报修物品已修复':'Reported Item Repaired',
    '报修物品确认不可维修':'Reported Item Cannot Be Repaired',
    '今天你要和我们一起创造什么？':'What will you build with us today?',
    '此工作台的单据保存在当前浏览器。':'Documents in this workspace are saved in this browser.',
    '正在读取物品目录…':'Loading inventory…',
    '正在加载物品…':'Loading items…',
    '库存刷新失败，当前显示的是缓存。':'Inventory could not be refreshed. Showing cached results.',
    '重试':'Retry',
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
    '确认归还':'Confirm Return',
    '归还结论':'Return Outcome',
    '归还时确认为完好，关闭待确认报损':'Returned intact. The pending damage report was closed.',
    '请选择归还状态。':'Select the return condition.',
    '请选择问题类型。':'Select the issue type.',
    '本社团暂无可报损物品':'No reportable items in this club',
    '没有匹配的可报损物品，请更换关键词。':'No reportable items match. Try a different keyword.',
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
    '正在提交…':'Submitting…',
    '正在核对发票…':'Checking invoices…',
    '正在加载发票附件…':'Loading invoice attachments…',
    '无法读取这张单据的发票附件。':'Unable to load the invoice attachments for this document.',
    '提交结果暂时无法核实，请重试确认。系统将沿用本次提交。':'Unable to verify the result. Confirm again to retry the same submission.',
    '提交结果暂时无法核实，请刷新单据后再试。':'Unable to verify the result. Refresh the document before retrying.',
    '审批提交失败，请重试。':'Approval could not be submitted. Please try again.',
    '入库明细 ':'Receipt Line ',
    '入库提交失败，请重试。':'Stock receipt could not be submitted. Please try again.',
    '入库请求超时，请重试确认。重试会沿用原单号，避免重复入库。':'Receipt request timed out. Confirm again to retry with the same receipt references.',
    '无法核实入库结果，请重试。':'Unable to verify the receipt. Please try again.',
    '正在办理另一张单据，请稍后重试。':'Another document is being processed. Try again shortly.',
    '正在读取单据…':'Loading documents…',
    '无法读取最新单据，请重试。':'Unable to load the latest documents. Please try again.',
    '采购申请':'Purchase Applications',
    '全部':'All',
    '待入库':'Awaiting Receipt',
    '部分入库':'Partially Received',
    '已入库':'Received',
    '已入库 / 总数':'Received / Ordered',
    '状态筛选':'Status Filters',
    '输入采购单号':'Enter purchase order number',
    '没有符合条件的单据':'No matching documents',
    '单据分页':'Document pages',
    '显示范围':'Showing',
    '上一页':'Previous',
    '下一页':'Next',
    '选择物品':'Select Item',
    '更换物品':'Change Item',
    '返回表单':'Back to Form',
    '归还日期':'Return Date',
    '归还时段':'Return Time Window',
    '预计归还时间':'Estimated Return Time',
    '所选归还时段已结束，请重新选择。':'The selected return window has ended. Choose another window.',
    '请选择归还时段':'Select a return time',
    '请先选择归还日期。':'Choose a return date first.',
    '请选择归还日期。':'Choose a return date.',
    '请选择归还时段。':'Choose a return time.',
    '上一月':'Previous month',
    '下一月':'Next month',
    '上一年':'Previous year',
    '下一年':'Next year',
    '周一':'Mon','周二':'Tue','周三':'Wed','周四':'Thu','周五':'Fri','周六':'Sat','周日':'Sun',
    '请选择整点或半点作为计划归还时间。':'Select a return time on the hour or half hour.',
  });
  const databaseStatuses = {
    available:'可借', on_loan:'已发放', available_for_issue:'可领用', issued:'已领用',
    under_repair:'维修中', written_off:'已报废', sold:'已出售',
    reserved_pending:'已申请待审批', reserved_approved:'待发放',
  };
  const workspaceCachePrefix='club-workspace-preload-v1:';
  const workspaceCacheKey=workspaceCachePrefix+JSON.stringify([assetRoot.href,actorId,clubId,role]);
  const firstPageRequests=new Map();
  let cacheGeneration=0, ownStockRequest, cacheEnabled=true;
  let catalog, catalogContent, availability, inventoryError;
  let formStock = [];

  function readWorkspaceCache() {
    try { return JSON.parse(sessionStorage.getItem(workspaceCacheKey)) ?? {}; }
    catch { return {}; }
  }
  function writeWorkspaceCache(values) {
    if (!cacheEnabled) return;
    try { sessionStorage.setItem(workspaceCacheKey,JSON.stringify({...readWorkspaceCache(),...values})); }
    catch {}
  }
  function cacheDocuments(records) {
    writeWorkspaceCache({records:records.map(({images,invoices,...record})=>record)});
  }
  function cachedInventoryPage(section) {
    return readWorkspaceCache().pages?.[section] ?? null;
  }
  function clearInventoryCache() {
    cacheGeneration++;
    firstPageRequests.clear();
    ownStockRequest=null;
    writeWorkspaceCache({pages:{},ownStock:null});
  }
  function stockItems(result) {
    return result.rows.map(item=>({
      id:item.asset_id,clubId:item.club_id ?? item.asset_id.slice(0,6),club:item.club_name,name:item.item_name,
      kind:item.consumption_type==='consumable'?'消耗品':'非消耗品',
      status:databaseStatuses[item.status],location:item.storage_location || '—',
    }));
  }
  async function fetchInventory(params,signal) {
    const endpoint=new URL('../api/management.php',assetRoot);
    endpoint.search=new URLSearchParams({action:'inventory',club:clubId,...params});
    const response=await fetch(endpoint,{cache:'no-store',signal});
    const result=await response.json();
    if (!response.ok) throw Error(result.error || '无法读取数据库库存。');
    return result;
  }
  function fetchLoanOptions(type,filters,signal) {
    return fetchInventory({action:'inventory_options',kind:type,...filters},signal);
  }
  function fetchInventoryFirstPage(section) {
    if (!firstPageRequests.has(section)) {
      const generation=cacheGeneration;
      const request=fetchInventory({catalog:section}).then(result=>{
        if (generation===cacheGeneration) {
          const pages=readWorkspaceCache().pages ?? {};
          const rows=result.rows.map(({asset_id,club_name,item_name,consumption_type,status})=>({
            asset_id,club_name,item_name,consumption_type,status,
          }));
          pages[section]={rows,more:result.more,total:result.total};
          writeWorkspaceCache({pages});
        }
        return result;
      }).finally(()=>{
        if (firstPageRequests.get(section)===request) firstPageRequests.delete(section);
      });
      firstPageRequests.set(section,request);
    }
    return firstPageRequests.get(section);
  }
  function preloadInventory(section) {
    if (!document.hidden && !navigator.connection?.saveData && !cachedInventoryPage(section)) {
      void fetchInventoryFirstPage(section).catch(()=>{});
    }
  }
  const canSeeArchive=['leader','inventory'].includes(role);
  function catalogQuery() {
    const params=new URLSearchParams(location.search);
    const section=params.get('catalog');
    if (section==='sold' || (canSeeArchive && section==='archive')) params.delete('status');
    return params;
  }
  function catalogFirstPage(params) {
    if (['asset','q','kind','status','offset'].some(key=>params.has(key))) return null;
    const section=params.get('catalog') || 'own';
    return ['own','cross'].includes(section)?section:null;
  }
  function preloadWorkspaceForLink(event) {
    const link=event.target.closest('a[href]');
    if (!link) return;
    if (link.hash==='#nav-assets' || link.hash==='#nav-requests') {
      preloadInventory('own');
      return;
    }
    if (link.hash==='#nav-asset-service' && ['leader','inventory'].includes(role)) {
      preloadOwnStock();
      return;
    }
    if (link.origin!==location.origin) return;
    const params=new URL(link.href).searchParams;
    if (params.get('club')!==clubId) return;
    if (params.get('page')==='assets') {
      const section=catalogFirstPage(params);
      if (section) preloadInventory(section);
    } else if (needsOwnStock.includes(params.get('create'))) {
      preloadOwnStock();
    }
  }
  document.addEventListener('pointerover',preloadWorkspaceForLink);
  document.addEventListener('focusin',preloadWorkspaceForLink);
  document.addEventListener('click',event=>{
    if (event.target.closest('[data-logout]')) cacheEnabled=false;
  });

  async function loadStockScope(section) {
    const first=await fetchInventoryFirstPage(section);
    const items=stockItems(first);
    let page=first;
    while (page.more) {
      if (!page.rows.length) throw Error('无法读取数据库库存。');
      page=await fetchInventory({catalog:section,offset:items.length});
      items.push(...stockItems(page));
    }
    return items;
  }
  async function loadFormStock() {
    const [own,cross]=await Promise.all([loadOwnStock(),loadStockScope('cross')]);
    formStock=[...own,...cross];
  }
  function loadOwnStock() {
    if (!ownStockRequest) {
      const generation=cacheGeneration;
      const request=loadStockScope('own').then(items=>{
        if (generation===cacheGeneration) {
          const ownStock=items.map(({location,...item})=>item);
          writeWorkspaceCache({ownStock});
        }
        return items;
      }).finally(()=>{
        if (ownStockRequest===request) ownStockRequest=null;
      });
      ownStockRequest=request;
    }
    return ownStockRequest;
  }
  function preloadOwnStock() {
    if (!document.hidden && !navigator.connection?.saveData && !readWorkspaceCache().ownStock) {
      void loadOwnStock().catch(()=>{});
    }
  }
  function setCatalog(result) {
    catalog={items:stockItems(result),more:result.more,total:result.total};
  }
  const stockCount = status => String(availability?.[status] ?? '—');
  async function loadDashboardAvailability() {
    try {
      const result=await fetchInventory({summary:'1'});
      availability=result.availability;
      for(const count of recordList.querySelectorAll('[data-stock-count]')) {
        const value=stockCount(count.dataset.stockCount);
        if(count.textContent!==value) count.textContent=value;
      }
    } catch(error) {
      console.error('Inventory summary:',error);
    }
  }
  async function loadDatabaseInventory(documentsReady) {
    const filters={};
    const params=catalogQuery();
    const stateFilter=params.get('status');
    for (const key of ['catalog','asset','q','kind','status','offset']) {
      if (params.has(key) && !(stateFilter && (key==='offset' || (key==='status' && stateFilter!=='sold')))) filters[key]=params.get(key);
    }
    try {
      const section=catalogFirstPage(params);
      const result=await (section?fetchInventoryFirstPage(section):fetchInventory(filters));
      if(stateFilter && !params.has('asset')) {
        while(result.more) {
          if (!result.rows.length) throw Error('无法读取数据库库存。');
          const next=await fetchInventory({...filters,offset:result.rows.length});
          if (next.more && !next.rows.length) throw Error('无法读取数据库库存。');
          result.rows.push(...next.rows);result.more=next.more;
        }
      }
      if (stateFilter || params.has('asset')) await documentsReady;
      setCatalog(result);
      if(stateFilter && !params.has('asset')) {
        const matched=inventory(catalog.items).filter(item=>{
          const available=['可借','可领用'].includes(item.status);
          return stateFilter==='available'?available:stateFilter==='unavailable'?!available:item.status===databaseStatuses[stateFilter==='available_only'?'available':stateFilter];
        });
        const offset=Math.max(0,Number.parseInt(params.get('offset'),10)||0);
        catalog={items:matched.slice(offset,offset+25),more:matched.length>offset+25,total:matched.length};
      }
      inventoryError=null;
    } catch (error) {
      inventoryError = error instanceof SyntaxError || error instanceof TypeError ? '无法读取数据库库存。' : error.message;
    }
    renderRecords();
  }
  const region = document.querySelector('#club-records');
  const fields = {
    borrow: ['借用申请单', 'BR', [['资产编号','stock'], ['用途'], ['计划归还时间', 'loan-return']]],
    issue: ['耗材领用申请单', 'IS', [['资产编号','stock'], ['用途']]],
    'purchase-request': ['采购申请单', 'PR', [['拟采购内容'], ['用途'], ['预计金额', 'money']]],
    purchase: ['采购单', 'PO', [['采购日期', 'purchase-date']]],
    receipt: ['入库单', 'IN', [['采购单号', 'orders'], ['入库位置']]],
    reimburse: ['报销单', 'RE', [['采购单号', 'orders'], ['申请金额', 'money'], ['发票号码'], ['发票图片', 'image']]],
    damage: ['报损记录', 'DM', [['资产编号','stock'], ['问题类型','damage-kind'], ['损坏或丢失说明','textarea']]],
    'repair-request': ['报修单', 'MR', [['资产编号','stock'], ['故障描述','textarea']]],
    repair: ['维修工单', 'RP', [['关联报损记录','damage-report'], ['故障描述','textarea'], ['处理说明']]],
    sale: ['出售记录', 'SA', [['资产编号','sale-stock'], ['出售时间', 'datetime-local'], ['售价（元）','money'], ['买方备注']]],
    fund: ['经费流水', 'FT', [['方向', 'direction'], ['收支类别'], ['实际收付金额', 'money'], ['摘要']]]
  };
  const title = {
    'purchase-request':'新建采购申请',purchase:'实际采购登记',
    receipt:'新建入库',reimburse:'新建报销',damage:'新建报损','repair-request':'新建报修',
    repair:'转维修',sale:'登记出售',fund:'登记收支'
  };
  const categories = {
    'asset-request':['borrow','issue'], requests:['borrow','issue'], purchase:['purchase-request','purchase','receipt'],
    reimbursement:['reimburse'],'asset-service':['damage','repair','sale'],funds:['fund']
  };
  let records = [];
  const isLoan = r => ['borrow','issue'].includes(r.type);
  const orderLabel = type => type==='borrow' ? '借用单' : '领用单';
  const isRepairRequest = r => r.type==='damage' && r.repairRequest===true;
  const labelFor = r => r.type==='join' ? '入社申请' : r.document==='execution' ? orderLabel(r.type) : fields[isRepairRequest(r)?'repair-request':r.type][0];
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
      (r.id===loanId || r.damageId===report.id || r.loanItems?.some(line=>line.damageId===report.id)));
  }
  function reporterClubOf(report,data=records) { return report.reporterClub || relatedLoans(report,data).find(loan=>sameActor(loan,report))?.club || report.club; }
  function syncDamageLoans(data) {
    for (const report of data.filter(r=>r.type==='damage')) {
      for (const loan of relatedLoans(report,data)) {
        if (loan.loanItems) continue;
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
  const cachedRecords=readWorkspaceCache().records;
  if (Array.isArray(cachedRecords)) records=readRecords(JSON.stringify(cachedRecords));
  const initialDocuments=reloadDocuments();
  if (!catalogPage && !initialLoanForm && !cachedRecords) {
    try { await initialDocuments; }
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
  recordList.id='club-record-list';
  const feedback=create('div','alert alert-danger mb-3');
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
  function displayCard(card,keepScroll=false) {
    dismissActionReview?.();
    feedback.hidden=true;
    recordPanel.replaceChildren(...(card?[card]:[]));
    if (!card) return;
    const heading=card.querySelector('h2');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    if(!keepScroll)card.scrollIntoView({block:'start'});
  }
  function assetSuffix(number){if(!Number.isSafeInteger(number)||number<1||number>6759999)throw Error('资产编号容量不足。');const letters=Math.floor(number/10000);return String.fromCharCode(65+Math.floor(letters/26),65+letters%26)+String(number%10000).padStart(4,'0');}
  function receivedUnits(order,index){return records.filter(r=>r.type==='receipt'&&r.order===order).reduce((sum,r)=>sum+(r.fullOrder?(r.receiptLines||[]).filter(line=>line.lineIndex===index).reduce((n,line)=>n+line.units,0):(r.lineIndex===index?r.units:0)),0);}
  function remainingReceiptUnits(order,index) {
    const line=order.lines[index];
    return line.remainingUnits ?? Math.max(0,line.units-receivedUnits(order.id,index));
  }
  function orders(type) {
    return records.filter(r => r.type === 'purchase')
      .filter(r => r.club === club && (type !== 'reimburse' || isActor(r)))
      .filter(r=>type!=='receipt'||r.lines?.some((_,index)=>remainingReceiptUnits(r,index)>0));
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
  function assetReservation(asset, all) {
    return all.find(record=>{
      if(!isLoan(record) || !loanLines(record).some(line=>assetOf(line)===asset))return false;
      if(record.document==='execution')return record.status==='待发放';
      if(record.document!=='application' || ['已驳回','已撤回'].includes(record.status))return false;
      if(!record.status || record.status==='待审批')return true;
      if(record.status!=='已通过')return false;
      const order=all.find(order=>order.document==='execution' && order.applicationId===record.id);
      return !order || order.status==='待发放';
    });
  }
  function inventory(initialStock=null) {
    const all=inventoryRecords();
    const combined = new Map([...(initialStock ?? (databaseInventory ? formStock : legacyStorage ? starterStock : [])),...(initialStock===null && !databaseInventory?all.flatMap(r => r.stock || []):[])].map(item=>[item.id,item]));
    return [...combined.values()].map(item => {
      // The catalog knows the actual availability even when this role cannot see prior loan orders.
      if (['可借','可领用'].includes(item.status)) return item;
      const used=findLoanLine(all,item.id,line=>['已发放','待归还验收','已领用'].includes(line.status));
      const reservation=item.status ? null : assetReservation(item.id,all);
      const reports=all.filter(r=>r.type==='damage' && r.club===item.club && assetOf(r)===item.id);
      const sold=all.some(r=>r.type==='sale' && r.club===item.club && assetOf(r)===item.id);
      const status=sold?'已出售':reports.some(r=>r.status==='已丢失' || rowValue(r,'问题类型')==='丢失')?'已丢失'
        :reports.some(r=>['已确认报损','已损坏'].includes(r.status))?'已损坏'
        :reports.some(r=>r.status==='维修中')?'维修中'
        :reports.some(r=>!['已修复','已确认报损','已损坏','已丢失'].includes(r.status))?'已报损待确认'
        :used?.status || (reservation?(reservation.document==='execution' || reservation.status==='已通过'?'待发放':'已申请待审批'):null) || item.status || (item.kind==='消耗品'?'可领用':'可借');
      return {...item,status};
    });
  }
  function assetOf(record) { return record.asset || rowValue(record,'资产编号'); }
  function loanLines(record) {
    return record.loanItems?.map(line=>({...record,...line})) ?? [record];
  }
  function findLoanLine(documents,asset,matches) {
    for (const record of documents) {
      if (!isLoan(record) || record.document!=='execution') continue;
      const line=loanLines(record).find(line=>assetOf(line)===asset && matches(line));
      if (line) return line;
    }
  }
  function saleOptions() { return inventory().filter(item=>item.club===club && ['可借','可领用'].includes(item.status)); }
  function pendingReports() {
    return records.filter(r=>r.type==='damage' && r.club===club && (!r.status || ['待处理','已报损待确认'].includes(r.status)) &&
      rowValue(r,'问题类型')!=='丢失');
  }
  function reportableAssets() {
    return inventory().filter(item=>item.club===club && !['已报损','已报废','已损坏','已丢失','待处理','已报损待确认','维修中','已出售'].includes(item.status));
  }
  function repairRequestOptions() {
    return inventory().filter(item=>item.club===club && item.kind==='非消耗品' && item.status==='可借');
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
    let stamp=Date.now(),id;
    do { id='DM-'+(stamp++).toString(36).toUpperCase(); } while(records.some(record=>record.id===id));
    records.push({id,actor,actorId,club:loan.lender || loan.club,reporterClub:club,type:'damage',asset:assetOf(loan),loanId:loan.id,status:kind==='丢失'?'已丢失':'已报损待确认',date:new Date().toLocaleString('zh-CN'),
      rows:[['资产编号',loan.asset],['关联借用单',loan.id],['问题类型',kind],['损坏或丢失说明',reason]]});
    return id;
  }
  async function save(retainedSubmission) {
    const submission=retainedSubmission ?? {};
    if (!submission.request) {
      const previous=new Map(serverSnapshot.map(record=>[record.id,record]));
      const changes=[];
      for(const record of records) {
        const old=previous.get(record.id);
        if(!old || JSON.stringify(old)!==JSON.stringify(record))changes.push({document:record,...(old?{expected_revision:old._revision}:{})});
      }
      if(!changes.length)return;
      const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
      submission.request={changes:structuredClone(changes),submission_id:id};
    }
    const {changes}=submission.request;
    const send=()=>businessRequest('commit',submission.request,{signal:AbortSignal.timeout(businessTimeout)});
    const uncertain=error=>!error.httpStatus || error.httpStatus<400 || error.httpStatus===408 || error.httpStatus>=500;
    let result;
    try {
      try { result=await send(); }
      catch(error) {
        if (!uncertain(error)) throw error;
        result=await send();
      }
    } catch(error) {
      records=structuredClone(serverSnapshot);
      if (uncertain(error)) {
        throw Error(retainedSubmission
          ?'提交结果暂时无法核实，请重试确认。系统将沿用本次提交。'
          :'提交结果暂时无法核实，请刷新单据后再试。',{cause:error});
      }
      delete submission.request;
      throw error;
    }
    documentGeneration++;
    if (result.partial) {
      const patches=new Map(result.records.map(record=>[record.id,record]));
      const previous=new Map(records.map(record=>[record.id,record]));
      const committed=new Map(serverSnapshot.map(record=>[record.id,record]));
      for(const [id,record] of patches) committed.set(id,record);
      const submitted=new Set(changes.map(({document})=>document.id));
      serverSnapshot=[...committed.values()];
      records=serverSnapshot.map(record=>patches.has(record.id)||submitted.has(record.id)
        ?structuredClone(record):previous.get(record.id)??structuredClone(record));
    } else applyServer(result);
    delete submission.request;
    if (changes.some(({document})=>document.type==='receipt' || loanFormTypes.includes(document.type) || needsOwnStock.includes(document.type))) {
      clearInventoryCache();
    }
  }
  function queueWorkflow(callback) {
    const run=async()=>{
      workflowBusy=true;
      try { return await callback(); }
      finally {workflowBusy=false;}
    };
    const pending=workflowQueue.then(run,run);workflowQueue=pending.catch(()=>{});return pending;
  }
  function withLatestRecords(callback,submission) {
    return queueWorkflow(async()=>{
      try {
        if (!submission?.request && !documentsLoaded) await reloadDocuments();
        return await callback();
      } catch(error) {
        if (!submission?.request) refreshSubmittedDocuments();
        throw error;
      }
    });
  }
  function receiptBatchExists(result,drafts) {
    const returned=result.receipts ?? result.records;
    if (!Array.isArray(returned)) return false;
    const receipts=new Map(returned.filter(record=>record.type==='receipt').map(record=>[record.id,record]));
    return drafts.every(draft=>{
      const receipt=receipts.get(draft.id);
      return receipt?.order===draft.order && rowValue(receipt,'入库位置')===rowValue(draft,'入库位置') &&
        receipt.receiptLines?.length===draft.receiptLines.length &&
        draft.receiptLines.every(line=>receipt.receiptLines.some(saved=>saved.lineIndex===line.lineIndex && saved.units===line.units));
    });
  }
  function applyReceiptResult(result) {
    documentGeneration++;
    if (result.records) {
      applyServer(result);
    } else {
      const replacements=new Map(result.receipts.map(receipt=>[receipt.id,receipt]));
      const receivedLines=new Map();
      for (const receipt of result.receipts) {
        const indexes=receivedLines.get(receipt.order) || new Set();
        for (const {lineIndex} of receipt.receiptLines) indexes.add(lineIndex);
        receivedLines.set(receipt.order,indexes);
      }
      const updated=serverSnapshot.map(record=>{
        if (replacements.has(record.id)) {
          const receipt=replacements.get(record.id);
          replacements.delete(record.id);
          return receipt;
        }
        const receiptProgress=record.type==='purchase' && result.purchaseProgress?.[record._entityId];
        if (!receiptProgress) return record;
        const indexes=receivedLines.get(record.id);
        const lines=record.lines.map((line,index)=>indexes?.has(index) ? {...line,remainingUnits:0} : line);
        return {...record,receiptProgress,lines};
      });
      applyServer({records:[...updated,...replacements.values()],events:serverEvents,inbox:serverInbox});
    }
    clearInventoryCache();
    cacheDocuments(records);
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
  const loanClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  const loanNow = () => loanClock.format().replace(' ','T');
  const returnWindows=[['08:00','12:00'],['12:00','17:00'],['17:00','22:00']];
  function returnWindowLabel(start,cutoff) {
    const lastHour=String(Number(cutoff.slice(0,2))-1).padStart(2,'0');
    return `${start}–${lastHour}:59`;
  }
  const plannedReturnPattern=/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?$/;
  function displayPlannedReturn(record) {
    const value=rowValue(record,'计划归还时间');
    const parts=plannedReturnPattern.exec(value);
    if (!parts) return displayTime(value);
    const [,date,end]=parts;
    const [year,month,day]=date.split('-');
    const time=record.plannedReturnStart ? returnWindowLabel(record.plannedReturnStart,end) : end;
    return `${year} 年 ${month} 月 ${day} 日 ${time}`;
  }
  function approvedRequests() {
    const registered = new Set(records.filter(r=>r.type==='purchase').map(r=>r.requestId));
    return records.filter(r=>r.type==='purchase-request' && r.club===club && isActor(r) &&
      r.status==='已通过' && !registered.has(r.id));
  }
  function menuTypes() {
    const list = page.dataset.create.split(',').filter(Boolean);
    if (page.dataset.page === 'purchase' && !list.includes('purchase')) list.push('purchase');
    if (page.dataset.page === 'reimbursement' && availableReimbursementOrders().length && !list.includes('reimburse') &&
        ['leader','member','finance','inventory'].includes(role)) list.push('reimburse');
    return list;
  }
  function field(label, type = 'text', choices = []) {
    const box = create('label','form-label d-block mb-3',label);
    const isSelect = ['orders','direction','request','order-line','kind','damage-report','sale-stock'].includes(type);
    const input = create(isSelect ? 'select' : type==='textarea' ? 'textarea' : 'input', isSelect ? 'form-select mt-1' : 'form-control mt-1');
    input.required = true;
    input.setAttribute('aria-label',label);
    if (isSelect) {
      input.add(new Option('请选择', ''));
      for (const [key, text] of choices) input.add(new Option(text,key));
    } else if (type==='textarea') {
      input.rows=3;
    } else {
      input.type = type === 'image' ? 'file' : ['money','quantity'].includes(type) ? 'number' : type;
      if (type === 'image') { input.accept = 'image/png,image/jpeg,image/webp'; input.multiple = true; }
      if (type === 'money' || type === 'quantity') { input.min = type === 'money' ? '0' : '1'; input.step = type === 'money' ? '0.01' : '1'; }
    }
    box.append(input);
    return [box,input];
  }
  function choiceGroup(label,name,choices) {
    const box=create('fieldset','mb-3');
    box.append(create('legend','form-label mb-2',label));
    const options=create('div','form-selectgroup');
    for(const [value,caption] of choices) {
      const option=create('label','form-selectgroup-item');
      const input=create('input','form-selectgroup-input');
      input.type='radio';
      input.name=name;
      input.value=value;
      option.append(input,create('span','form-selectgroup-label px-4',caption));
      options.append(option);
    }
    box.append(options);
    return box;
  }
  const returnConditions={intact:'完好',damaged:'损坏',lost:'丢失'};
  const returnStatuses={intact:'已归还',damaged:'已归还 · 损坏',lost:'丢失'};
  function stockPickerField() {
    const input=create('input');
    input.type='hidden';
    const box=create('div','mb-3');
    const heading=create('div','form-label mb-1','物品名称');
    const row=create('div','d-flex flex-wrap align-items-center gap-3');
    const chosen=create('span','loan-stock-summary');
    chosen.hidden=true;
    const choose=action('选择物品','btn btn-outline-primary');
    const note=create('p','text-secondary small mt-2 mb-0');
    note.setAttribute('role','status');
    note.hidden=true;
    row.append(chosen,choose);
    box.append(heading,row,note,input);
    function setNote(message,isError=false) {
      note.hidden=!message;
      note.classList.toggle('text-danger',isError);
      note.textContent=message;
    }
    function setItem(item) {
      input.value=item?.id || '';
      chosen.hidden=!item;
      chosen.textContent=item ? item.name+' · '+item.id+' · '+item.club : '';
      choose.textContent=item?'更换物品':'选择物品';
      setNote('');
    }
    return {box,input,choose,setNote,setItem};
  }
  const isoDate=date=>date.toISOString().slice(0,10);
  const parseCalendarDate=date=>new Date(date+'T00:00:00Z');
  const firstCalendarDate='0001-01-01';
  function shiftCalendarDay(date,days) {
    const result=parseCalendarDate(date);
    result.setUTCDate(result.getUTCDate()+days);
    return result;
  }
  const arrowOffset=(key,columns)=>({ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns})[key];
  function setFocused(buttons,target) {
    for(const button of buttons) button.tabIndex=button===target?0:-1;
  }
  function showSelection(buttons,value) {
    const selected=buttons.find(button=>!button.disabled && button.value===value);
    for(const button of buttons) button.setAttribute('aria-pressed',String(button===selected));
    setFocused(buttons,selected || buttons.find(button=>!button.disabled));
  }
  function calendarField(label,value,minimum=()=>firstCalendarDate) {
    const box=create('fieldset','loan-return-panel');
    box.append(create('legend','form-label mb-2',label));
    const calendarNav=create('div','loan-return-nav');
    const monthLabel=create('span','fw-medium text-center');
    monthLabel.setAttribute('aria-live','polite');
    const weekdays=create('div','loan-return-days loan-return-weekdays');
    weekdays.setAttribute('aria-hidden','true');
    for(const day of ['周一','周二','周三','周四','周五','周六','周日']) weekdays.append(create('span','',day));
    const calendar=create('div','loan-return-days');
    const input=create('input');
    input.type='hidden';
    box.append(calendarNav,weekdays,calendar,input);
    const earliest=minimum();
    const initial=parseCalendarDate(value);
    if(value>=earliest && !Number.isNaN(initial.getTime()) && isoDate(initial)===value) {
      input.value=value;
    }
    const monthOf=date=>parseCalendarDate(date.slice(0,7)+'-01');
    let visibleMonth=monthOf(input.value || earliest), dayButtons=[];
    const shiftMonth=(offset,day=1)=>{
      const result=new Date(visibleMonth);
      result.setUTCMonth(result.getUTCMonth()+offset,day);
      return result;
    };
    const monthButtons=[];
    for(const [offset,symbol,caption] of [[-12,'«','上一年'],[-1,'‹','上一月'],[1,'›','下一月'],[12,'»','下一年']]) {
      const button=action(symbol,'loan-return-pick');
      button.setAttribute('aria-label',caption);
      button.title=caption;
      button.addEventListener('click',()=>{
        visibleMonth=shiftMonth(offset);
        paintCalendar();
        if(button.disabled) calendar.querySelector('button[tabindex="0"]')?.focus();
      });
      monthButtons.push([button,offset]);
    }
    calendarNav.append(monthButtons[0][0],monthButtons[1][0],monthLabel,monthButtons[2][0],monthButtons[3][0]);
    function paintCalendar() {
      const first=minimum();
      const month=isoDate(visibleMonth).slice(0,7);
      monthLabel.textContent=month;
      for(const [button,offset] of monthButtons) {
        const target=shiftMonth(offset);
        button.disabled=target.getUTCFullYear()>9999 || target<monthOf(first);
      }
      calendar.replaceChildren();
      for(let blank=0;blank<(visibleMonth.getUTCDay()+6)%7;blank++) {
        const space=create('span');
        space.setAttribute('aria-hidden','true');
        calendar.append(space);
      }
      dayButtons=[];
      const end=shiftMonth(1,0).getUTCDate();
      for(let day=1;day<=end;day++) {
        const iso=month+'-'+String(day).padStart(2,'0');
        const button=action(String(day),'loan-return-pick');
        button.value=iso;
        button.setAttribute('aria-label',iso);
        button.disabled=iso<first;
        button.addEventListener('click',()=>{
          if(iso<minimum()) {paintCalendar();return;}
          input.value=iso;
          showSelection(dayButtons,input.value);
          input.dispatchEvent(new Event('change'));
        });
        calendar.append(button);
        dayButtons.push(button);
      }
      showSelection(dayButtons,input.value);
    }
    calendar.addEventListener('keydown',event=>{
      const offset=arrowOffset(event.key,7);
      if (!offset || !dayButtons.includes(event.target)) return;
      event.preventDefault();
      const date=shiftCalendarDay(event.target.value,offset);
      if(date.getUTCFullYear()>9999) return;
      const target=isoDate(date);
      if(target<minimum()) return;
      if(!target.startsWith(isoDate(visibleMonth).slice(0,7))) {
        visibleMonth=monthOf(target);
        paintCalendar();
      }
      const next=dayButtons.find(button=>button.value===target);
      setFocused(dayButtons,next);
      next?.focus();
    });
    function refreshExpiredDates() {
      const first=minimum();
      if(input.value && input.value<first) {
        input.value='';
        visibleMonth=monthOf(first);
        paintCalendar();
      } else if(!input.value && !dayButtons.some(button=>button.value>=first && !button.disabled)) {
        visibleMonth=monthOf(first);
        paintCalendar();
      }
    }
    paintCalendar();
    return {box,input,refreshExpiredDates,focus:()=>dayButtons.find(button=>!button.disabled)?.focus()};
  }
  function loanReturnField(label,value) {
    const box=create('fieldset','mb-3');
    box.append(create('legend','form-label mb-2',label));
    const layout=create('div','loan-return-layout');
    const timeBox=create('fieldset','loan-return-panel');
    timeBox.append(create('legend','form-label mb-2','归还时段'));
    const slotGrid=create('div','loan-return-slots');
    const timeHint=create('p','text-secondary mb-0','请先选择归还日期。');
    timeHint.setAttribute('aria-live','polite');
    const saved=plannedReturnPattern.exec(value || '');
    const date=calendarField('归还日期',saved?.[1],()=>{
      const now=loanNow(), day=now.slice(0,10);
      return now.slice(11)>=returnWindows.at(-1)[1] ? isoDate(shiftCalendarDay(day,1)) : day;
    });
    timeBox.append(timeHint,slotGrid);
    layout.append(date.box,timeBox);
    const combined=create('input');
    combined.type='hidden';
    box.append(layout,combined);
    const slots=returnWindows.map(([start,end])=>{
      const button=action(returnWindowLabel(start,end),'loan-return-pick');
      button.value=end;
      slotGrid.append(button);
      return button;
    });
    let selectedSlot=date.input.value ? saved?.[2] || '' : '';
    function refreshSlots() {
      const now=loanNow();
      const selectedDay=date.input.value;
      slotGrid.hidden=!selectedDay;
      timeHint.textContent=selectedDay || '请先选择归还日期。';
      for(const button of slots) button.disabled=!selectedDay || selectedDay+'T'+button.value<=now;
      if (!slots.some(button=>button.value===selectedSlot && !button.disabled)) selectedSlot='';
      combined.value=selectedDay && selectedSlot?selectedDay+'T'+selectedSlot:'';
      showSelection(slots,selectedSlot);
    }
    for(const button of slots) button.addEventListener('click',()=>{
      selectedSlot=button.value;
      refreshSlots();
    });
    date.input.addEventListener('change',refreshSlots);
    slotGrid.addEventListener('keydown',event=>{
      const columns=getComputedStyle(slotGrid).gridTemplateColumns.split(' ').length;
      const offset=arrowOffset(event.key,columns);
      if (!offset || !slots.includes(event.target)) return;
      event.preventDefault();
      const next=slots[slots.indexOf(event.target)+offset];
      if (!next || next.disabled) return;
      setFocused(slots,next);
      next.focus();
    });
    const validate=message=>{
      date.refreshExpiredDates();
      const wasSelected=Boolean(selectedSlot);
      refreshSlots();
      if (combined.value) return true;
      const selectedDay=date.input.value;
      message.textContent=wasSelected?'所选归还时段已结束，请重新选择。'
        :selectedDay?'请选择归还时段。':'请选择归还日期。';
      message.hidden=false;
      if (selectedDay) slots.find(button=>!button.disabled)?.focus();
      else date.focus();
      return false;
    };
    refreshSlots();
    return [box,combined,validate];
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
  const displayRecordStatus=record=>isRepairRequest(record) && recordStatus(record)==='已报损待确认' ? '待处理' : recordStatus(record);
  const ownsRecord=record=>isActor(record) && record.club===club;
  const isBorrowOrder=record=>record.type==='borrow' && record.document==='execution';
  const isOwnOutstandingLoan=record=>isBorrowOrder(record) && ownsRecord(record) && !record.returnedAtIso && !record.returnedAt;
  const canReportReturn=record=>isOwnOutstandingLoan(record) && ['已发放','已报损待确认'].includes(recordStatus(record));
  const canReturnDirectly=record=>role==='inventory' && (record.lender || record.club)===club &&
    isOwnOutstandingLoan(record) && ['已发放','已报损待确认','待归还验收'].includes(recordStatus(record));
  const canInspectReturn=record=>role==='inventory' && isBorrowOrder(record) && (record.lender || record.club)===club &&
    recordStatus(record)==='待归还验收' && !canReturnDirectly(record);
  const hasOpenLoan=asset=>Boolean(findLoanLine(records,asset,line=>line.type==='borrow' &&
    (line.status==='待归还验收' || (['已发放','已报损待确认'].includes(line.status) && !line.returnedAtIso && !line.returnedAt))));
  const isApplication=record=>(isLoan(record) && record.document==='application') || ['purchase-request','reimburse'].includes(record.type);
  const isPendingApplication=record=>isApplication(record) && recordStatus(record)===(record.type==='reimburse'?'待审核':'待审批');
  const canWithdraw=record=>ownsRecord(record) && isPendingApplication(record);
  const statusColor=status=>['已出售','已撤回'].includes(status)?'secondary':['已损坏','已丢失','已驳回','维修失败'].includes(status)?'red':['已归还','已修复','已通过','已付款','已登记','已入库'].includes(status)?'green':status==='部分入库'?'yellow':'blue';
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
        if(loanLines(record).some(canInspectReturn))add(record,'归还验收');
        if(record.type==='damage' && record.club===club && ['待处理','已报损待确认'].includes(record.status))add(record,isRepairRequest(record)?'处理报修':'处理报损');
        if(record.type==='repair' && record.club===club && record.status==='维修中')add(record,'登记维修结果');
      }
      if(role==='finance' && record.type==='reimburse' && record.club===club && validReimbursement(record)) {
        if(isPendingApplication(record))add(record,'审核报销');
        if(record.status==='待付款')add(record,'确认付款');
      }
      if(!own || !canViewRecord(record))continue;
      if(loanLines(record).some(canReturnDirectly))add(record,'直接归还');
      else if(loanLines(record).some(canReportReturn))add(record,'申请归还');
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
  function updateTitle(event,repairRequest) {
    if(['borrow','issue'].includes(event.type)) {
      if(event.document==='application')return ({'已通过':'申请已通过','已驳回':'申请已驳回'})[event.status];
      if(event.damageId && ['已归还','已损坏','丢失','已报损待确认'].includes(event.status))return null;
      return ({'已发放':'物品已发放','已领用':'耗材已领用','已归还':'归还验收已完成'})[event.status];
    }
    if(event.type==='purchase-request')return ({'已通过':'采购申请已通过','已驳回':'采购申请已驳回'})[event.status];
    if(event.type==='reimburse')return ({'待付款':'报销审核已通过','已付款':'报销款已支付','已驳回':'报销申请已退回'})[event.status];
    if(event.type==='damage'){
      if(repairRequest)return ({'维修中':'报修已转维修','已修复':'报修物品已修复','已损坏':'报修物品确认不可维修','已丢失':'物品已登记丢失'})[event.status];
      return ({'已报损待确认':'报损记录待确认','维修中':'报损物品已转维修','已修复':'报损物品已修复','已损坏':'报损物品确认不可维修','已丢失':'物品已登记丢失'})[event.status];
    }
    return null;
  }
  function notificationState() {serverInbox.messages ||= [];serverInbox.states ||= {};return serverInbox;}
  function persistInbox(state) {
    serverInbox=state;clearTimeout(inboxSaveTimer);
    inboxSaveTimer=setTimeout(()=>void businessRequest('inbox',{state}).catch(error=>console.error('Inbox save:',error)),400);
  }
  function renderNotifications(markRead=false) {
    if (!documentsLoaded) return;
    const placeholder=document.querySelector('[data-live-notifications]');
    const menu=placeholder?.parentElement || document.querySelector('[data-notification-menu]');
    if(!menu)return;
    menu.dataset.notificationMenu='';
    const bell=menu.previousElementSibling;
    let dot=bell.querySelector('[data-notification-dot]');
    if(!dot){dot=create('span','badge bg-red');dot.dataset.notificationDot='';dot.setAttribute('aria-label','有新提醒');bell.append(dot);}
    const state=notificationState();const history=serverEvents;
    const repairRequestIds=new Set(records.filter(isRepairRequest).map(record=>record.id));
    const append=event=>{
      const title=updateTitle(event,repairRequestIds.has(event.recordId));if(!title || state.messages.some(message=>message.id===event.id))return;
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
    const tasks=currentTodoActions(),unread=state.messages.filter(message=>!message.read).length;
    dot.hidden=tasks.length===0 && unread===0;
    bell.dataset.todoCount=String(tasks.length);bell.dataset.unreadCount=String(unread);
    menu.style.width='min(27rem, calc(100vw - 16px))';menu.replaceChildren(create('h6','dropdown-header','消息通知'));
    const content=create('div','overflow-auto');content.style.maxHeight='min(60vh, 34rem)';
    const title=create('div','px-3 py-2 fw-medium border-bottom','你有 '+tasks.length+' 条待办事项');content.append(title);
    const row=(heading,detail)=>{
      const item=create('div','dropdown-item-text text-wrap py-2 border-bottom');item.append(create('div','fw-medium',heading),create('div','text-secondary text-break',detail));content.append(item);
    };
    const stockById=new Map(inventory().map(item=>[item.id,item]));
    for(const task of tasks){const item=stockById.get(assetOf(task.record));row(task.label,task.record.id+(item?' · '+item.name:'')+' · '+task.record.actor);}
    if(state.messages.length){content.append(create('div','dropdown-header','单据状态消息'));for(const message of state.messages.toReversed()){const item=stockById.get(message.asset);row(message.title,message.recordId+(item?' · '+item.name:''));}}
    if(!tasks.length && !state.messages.length)content.append(create('div','dropdown-item-text text-secondary py-3','暂无新消息'));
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
    const shortcutsData=[[role==='leader'?'实际采购登记':'新建采购申请','purchase',role==='leader'?'purchase':'purchase-request','file','blue'],['提交报销','reimbursement','reimburse','wallet','purple'],['新建借领','requests','loan','box','teal']];
    if(role==='leader')shortcutsData.push(['快捷加成员','members','add-member','file','blue']);
    for(const [label,file,type,glyph,color] of shortcutsData) {
      const link=create('a','list-group-item list-group-item-action d-flex align-items-center gap-3 py-3');
      const query=new URLSearchParams(location.search);query.delete('document');query.set('create',type);link.href=workspaceHref(file,query);
      const avatar=create('span','avatar avatar-sm bg-'+color+'-lt');avatar.append(icon(glyph));link.append(avatar,create('span','fw-medium',label));shortcuts.append(link);
    }
    quickCard.append(shortcuts);quick.append(quickCard);top.append(quick);recordList.append(top);
    const clubRecords=records.filter(r=>r.club===club),own=clubRecords.filter(isActor);
    const loanApps=records.filter(r=>isLoan(r) && (r.lender || r.club)===club && isPendingApplication(r));
    const purchaseApps=clubRecords.filter(r=>r.type==='purchase-request' && isPendingApplication(r));
    const handovers=records.filter(r=>isLoan(r) && r.document==='execution' && (r.lender || r.club)===club && r.status==='待发放');
    const inspections=records.filter(canInspectReturn);
    const damages=clubRecords.filter(r=>r.type==='damage' && ['待处理','已报损待确认'].includes(r.status));
    const repairs=clubRecords.filter(r=>r.type==='repair' && r.status==='维修中');
    const reviews=clubRecords.filter(r=>r.type==='reimburse' && isPendingApplication(r)),payments=clubRecords.filter(r=>r.type==='reimburse' && r.status==='待付款');
    const transactions=clubRecords.filter(r=>r.type==='fund');
    const amount=r=>Number(rowValue(r,'实际收付金额')) || 0;
    const balance=transactions.reduce((sum,r)=>sum+(rowValue(r,'方向')==='收入'?amount(r):-amount(r)),0);
    const now=new Date(),monthExpense=transactions.filter(r=>{const date=dateTime(r.date);return rowValue(r,'方向')==='支出' && date && date.getFullYear()===now.getFullYear() && date.getMonth()===now.getMonth();}).reduce((sum,r)=>sum+amount(r),0);
    const ownPending=own.filter(isPendingApplication);
    const ownLoans=own.filter(r=>r.type==='borrow' && r.document==='execution' && ['已发放','待归还验收','已报损待确认'].includes(r.status));
    const borrowable=['本社团可借物品',stockCount('available'),'box','teal','available'];
    const issuable=['本社团可领耗材',stockCount('available_for_issue'),'box','purple','available_for_issue'];
    const metrics=role==='leader'?[['待审批借领',loanApps.length,'file','blue'],['待审批采购',purchaseApps.length,'clock','orange'],borrowable,['待处理报损与报修',damages.length,'tools','red']]
      :role==='inventory'?[['待发放',handovers.length,'box','blue'],['待归还验收',inspections.length,'check','teal'],['待处理报损与报修',damages.length,'file','orange'],['维修中',repairs.length,'tools','purple']]
      :role==='finance'?[['当前余额','¥'+balance.toFixed(2),'wallet','blue'],['待审核报销',reviews.length,'file','orange'],['待付款报销',payments.length,'clock','purple'],['本月支出','¥'+monthExpense.toFixed(2),'wallet','teal']]
      :[['我的待审批申请',ownPending.length,'clock','orange'],['借用中物品',ownLoans.length,'file','blue'],borrowable,issuable];
    const stats=create('div','row row-cards mb-4');stats.dataset.dashboardMetrics='';
    for(const [label,value,glyph,color,stockStatus] of metrics) {
      const col=create('div','col-6 col-xl-3'),card=create(stockStatus?'a':'div','card card-sm h-100'),content=create('div','card-body');
      const caption=create('div','text-secondary mb-1',label),count=create('div','h2 mb-0',String(value));
      if(stockStatus) {
        const kind=stockStatus==='available'?'非消耗品':'消耗品';
        card.href=workspaceHref('assets',{catalog:'own',kind,status:'available'});
        caption.classList.add('text-decoration-underline');
        count.dataset.stockCount=stockStatus;
      }
      const row=create('div','row align-items-center g-3'),avatarCol=create('div','col-auto'),avatar=create('span','avatar bg-'+color+'-lt');avatar.append(icon(glyph));avatarCol.append(avatar);
      const detail=create('div','col');detail.append(caption,count);row.append(avatarCol,detail);content.append(row);card.append(content);col.append(card);stats.append(col);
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
          const state=create('td');state.append(create('span','badge bg-'+statusColor(displayRecordStatus(item))+'-lt',displayRecordStatus(item)));
          const cell=create('td','text-end'),view=create('a','btn btn-outline-primary btn-sm',index===0?entry.label:'查看单据');view.href=href;cell.append(view);
          row.append(number,create('td','',labelFor(item)),create('td','',item.actor),state,cell);rows.append(row);
        }
        table.append(rows);responsive.append(table);panel.append(responsive);
      }
      tab.addEventListener('click',()=>{for(const button of tabs.children){button.classList.toggle('active',button===tab);button.setAttribute('aria-selected',String(button===tab));}for(const child of panels.children)child.hidden=child!==panel;});panels.append(panel);
    }
    header.append(tabs);activity.append(header,panels);recordList.append(activity);
  }
  function purchaseRecordStatus(record) {
    const progress=record.receiptProgress;
    if (record.type!=='purchase' || !progress) return displayRecordStatus(record);
    if (progress.received===0) return '待入库';
    return progress.received<progress.ordered ? '部分入库' : '已入库';
  }
  function recordTable(items, type) {
    const responsive=create('div','table-responsive');
    const table=create('table','table table-vcenter card-table');
    const head=create('thead'),titles=create('tr');
    const labels=['单据编号','提交人','创建时间','状态'];
    if (type==='receipt') labels.splice(1,0,'采购单号');
    if (type==='purchase') labels.splice(-1,0,'已入库 / 总数');
    for (const label of labels) {
      const column=create('th','',label);
      column.scope='col';
      titles.append(column);
    }
    head.append(titles);
    const rows=create('tbody');
    for (const record of items) {
      const line=create('tr'),documentCell=create('td');
      const button=action(record.id,'btn btn-link p-0 text-start fw-medium');
      button.setAttribute('aria-label',record.id+' · '+labelFor(record)+' · '+record.actor);
      documentCell.append(button);
      if (record.type==='borrow' && !record.loanItems && record.status?.startsWith('已归还')) {
        const returned=record.returnedAtIso || record.returnedAt;
        documentCell.append(create('span','d-block text-secondary','实际归还时间：'+(returned ? displayTime(returned) : '未记录')));
      }
      button.addEventListener('click',()=>{
        if (documentsLoaded) { showRecord(record);return; }
        void reloadDocuments().then(()=>{
          const current=records.find(item=>item.id===record.id && canViewRecord(item));
          if (current) showRecord(current);
        },error=>notify(error.message));
      });
      line.append(documentCell);
      if (type==='receipt') line.append(create('td','text-nowrap',record.order || '—'));
      line.append(create('td','',record.actor),create('td','text-secondary',displayTime(record.date)));
      if (type==='purchase') {
        const {receiptProgress}=record;
        const quantity=receiptProgress ? receiptProgress.received+' / '+receiptProgress.ordered : '—';
        line.append(create('td','text-nowrap',quantity));
      }
      const state=type==='purchase' ? purchaseRecordStatus(record) : recordStatus(record);
      const stateCell=create('td');
      stateCell.append(create('span','badge bg-'+statusColor(state)+'-lt',state));
      line.append(stateCell);
      rows.append(line);
    }
    table.append(head,rows);
    responsive.append(table);
    return responsive;
  }

  let purchaseList;
  function createPurchaseList() {
    const root=create('div','card mb-4');
    const header=create('div','card-header');
    const tabs=create('div','nav nav-tabs card-header-tabs flex-wrap');
    tabs.setAttribute('role','tablist');
    tabs.setAttribute('aria-label','单据类型');
    const panel=create('section');
    panel.id='purchase-document-panel';
    panel.setAttribute('role','tabpanel');
    const searchWrap=create('div','mb-3');
    const searchLabel=create('label','d-inline-flex align-items-center gap-2 flex-wrap mb-0','采购单号');
    const search=create('input','form-control form-control-sm w-auto');
    search.type='search';search.placeholder='输入采购单号';
    searchLabel.append(search);searchWrap.append(searchLabel);
    const content=create('div');
    const pager=create('nav','d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3');
    pager.setAttribute('aria-label','单据分页');
    const summary=create('span','text-secondary small');
    summary.setAttribute('role','status');
    const controls=create('div','d-flex align-items-center gap-2');
    const previous=action('上一页','btn btn-sm btn-outline-secondary');
    const next=action('下一页','btn btn-sm btn-outline-secondary');
    const pageNumber=create('span','small text-secondary');
    controls.append(previous,pageNumber,next);pager.append(summary,controls);
    const groups=[
      {type:'purchase-request',label:'采购申请',filter:'待审批',statuses:['全部','待审批','已通过','已驳回','已撤回']},
      {type:'purchase',label:'采购单',filter:'全部',statuses:['全部','待入库','部分入库','已入库']},
      {type:'receipt',label:'入库单'},
    ];
    let active=groups.find(group=>group.type===initialAction) || groups[0];
    let items=[],currentPage=1;
    const pageSize=10;

    function refresh() {
      const source=items.filter(record=>record.type===active.type).toReversed();
      const statusCounts=new Map();
      for (const record of source) {
        const status=purchaseRecordStatus(record);
        statusCounts.set(status,(statusCounts.get(status) || 0)+1);
      }
      for (const group of groups) {
        const selected=group===active;
        group.tab.classList.toggle('active',selected);
        group.tab.setAttribute('aria-selected',String(selected));
        group.tab.tabIndex=selected?0:-1;
        if (group.filterWrap) group.filterWrap.hidden=!selected;
      }
      panel.setAttribute('aria-labelledby',active.tab.id);
      searchWrap.hidden=active.type!=='receipt';
      for (const {status,button,count} of active.buttons ?? []) {
        const selected=status===active.filter;
        button.setAttribute('aria-pressed',String(selected));
        button.classList.toggle('btn-primary',selected);
        button.classList.toggle('btn-outline-secondary',!selected);
        count.textContent=String(status==='全部' ? source.length : statusCounts.get(status) || 0);
      }
      const query=search.value.trim().normalize('NFKC').toUpperCase();
      const matches=source.filter(record=>active.type==='receipt'
        ? (record.order || '').toUpperCase().includes(query)
        : active.filter==='全部' || purchaseRecordStatus(record)===active.filter);
      const pages=Math.max(1,Math.ceil(matches.length/pageSize));
      currentPage=Math.min(currentPage,pages);
      const offset=(currentPage-1)*pageSize;
      const displayed=matches.slice(offset,offset+pageSize);
      content.replaceChildren(displayed.length ? recordTable(displayed,active.type)
        : create('div','empty',source.length ? '没有符合条件的单据' : '暂无单据'));
      const range=displayed.length ? (offset+1)+'–'+(offset+displayed.length) : '0';
      summary.replaceChildren(create('span','','显示范围'),' '+range+' / '+matches.length);
      pageNumber.textContent=currentPage+' / '+pages;
      previous.disabled=currentPage===1;
      next.disabled=currentPage===pages;
    }
    for (const [index,group] of groups.entries()) {
      const tab=action(group.label,'nav-link');
      tab.id='purchase-tab-'+group.type;
      tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);
      tab.addEventListener('click',()=>{
        if (active===group) return;
        active=group;currentPage=1;
        if (!workflowBusy && !dismissActionReview && recordPanel.querySelector('#printable-record')) displayCard();
        refresh();
      });
      tab.addEventListener('keydown',event=>{
        const target={ArrowLeft:(index+groups.length-1)%groups.length,ArrowRight:(index+1)%groups.length,Home:0,End:groups.length-1}[event.key];
        if (target===undefined) return;
        event.preventDefault();
        groups[target].tab.click();groups[target].tab.focus();
      });
      group.tab=tab;tabs.append(tab);
      if (!group.statuses) continue;
      const wrap=create('div','mb-3');
      const filters=create('div','d-flex flex-wrap gap-2');
      filters.setAttribute('role','group');filters.setAttribute('aria-label','状态筛选');
      group.filterWrap=wrap;
      group.buttons=group.statuses.map(status=>{
        const button=action(status,'btn btn-sm');
        const count=create('span','ms-1');
        button.append(count);filters.append(button);
        button.addEventListener('click',()=>{group.filter=status;currentPage=1;refresh();});
        return {status,button,count};
      });
      wrap.append(filters);panel.append(wrap);
    }
    search.addEventListener('input',()=>{currentPage=1;refresh();});
    previous.addEventListener('click',()=>{currentPage--;refresh();});
    next.addEventListener('click',()=>{currentPage++;refresh();});
    header.append(tabs);panel.append(searchWrap,content,pager);root.append(header,panel);
    return {root,render(nextItems,type){
      items=nextItems;
      const group=groups.find(group=>group.type===type);
      if (group && group!==active) { active=group;currentPage=1; }
      refresh();
    }};
  }

  function renderRecords(purchaseType) {
    renderNotifications();
    if (catalogPage) {
      if (sharedCatalog && !catalog) {
        recordList.replaceChildren(create('p',inventoryError?'alert alert-danger':'text-secondary',inventoryError || '正在读取物品目录…'));
        return;
      }
      const query=catalogQuery();
      const cross=query.get('catalog')==='cross';
      const archive=canSeeArchive && query.get('catalog')==='archive';
      const sold=query.get('catalog')==='sold';
      const showStatusFilter=!sold && !archive;
      const stateChoices=[['available','可用'],['unavailable','不可用']];
      if (showStatusFilter && canSeeArchive && !cross) {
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
      if (!catalogContent) {
        const grid=create('div','card card-body');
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
          const filterFields=[[searchBox,showStatusFilter?'col-md-4':'col-md-6'],[kindBox,showStatusFilter?'col-md-3':'col-md-4']];
          let stateInput;
          if (showStatusFilter) {
            const [box,input]=field('状态','direction',stateChoices);
            input.required=false;input.options[0].text='全部状态';input.value=stateFilter;
            stateInput=input;
            filterFields.push([box,'col-md-3']);
          }
          for(const [box,size] of filterFields){box.classList.add(size,'mb-0');box.classList.remove('mb-3');filtersForm.append(box);}
          const controls=create('div','col-md-2 d-flex gap-2');const apply=create('button','btn btn-primary','筛选');apply.type='submit';
          const reset=create('a','btn btn-outline-secondary','重置');const resetQuery=new URLSearchParams(query);for(const key of ['q','kind','status','asset','offset'])resetQuery.delete(key);reset.href=workspaceHref('assets',resetQuery);
          controls.append(apply,reset);filtersForm.append(controls);grid.append(filtersForm);
          filtersForm.addEventListener('submit',event=>{
            event.preventDefault();const params=new URLSearchParams(location.search);params.delete('asset');params.delete('offset');
            for(const [key,value] of [['q',searchInput.value.trim()],['kind',kindInput.value],['status',stateInput?.value]]){if(value)params.set(key,value);else params.delete(key);}
            location.href=workspaceHref('assets',params);
          });
        }
        catalogContent=create('div');
        grid.append(catalogContent);
        recordList.replaceChildren(grid);
      }
      catalogContent.replaceChildren();
      if (inventoryError) catalogContent.append(create('p','alert alert-warning','库存刷新失败，当前显示的是缓存。'));
      if (!visible.length) catalogContent.append(create('div','empty',search || kindFilter || stateFilter?'没有符合条件的物品':'暂无物品'));
      const responsive=create('div','table-responsive');
      const table=create('table','table table-vcenter');
      const head=create('thead'),titles=create('tr');
      const showLocation=['leader','inventory','finance'].includes(role) && !cross;
      for(const label of ['物品名称','资产编号','消耗属性','所属社团',...(showLocation?['存放位置']:[]),'状态'])titles.append(create('th','',label));
      head.append(titles);table.append(head);const rows=create('tbody');
      for(const item of visible) {
        const line=create('tr'),nameCell=create('td');
        const link=create('a','fw-medium',item.name);
        const params=new URLSearchParams(query);params.set('asset',item.id);
        link.href=workspaceHref('assets',params);
        const available=['可借','可领用'].includes(item.status);
        const simplified=role==='member' || (!['leader','inventory'].includes(role) && ['已损坏','已丢失','已出售','已报废'].includes(item.status));
        const status=item.status==='已出售' ? (['leader','inventory'].includes(role)?'已出售':'不可用') : simplified ? (available?'可用':'不可用') : item.status;
        nameCell.append(link);line.append(nameCell,create('td','text-secondary font-monospace',item.id),create('td','',item.kind),create('td','',item.club));
        if(showLocation)line.append(create('td','text-secondary',item.club===club?item.location:'—'));
        const state=create('td'),statusActions=create('span','d-inline-flex align-items-center');state.append(statusActions);statusActions.append(create('span','badge '+(available?'bg-green-lt':item.status==='已出售'?'bg-secondary-lt':'bg-red-lt'),status));
        if(selected && available) {
          const acting=create('a','btn btn-sm btn-outline-primary ms-2',item.kind==='消耗品'?'新建领用':'新建借用');
          acting.href=workspaceHref('requests',{create:item.kind==='消耗品'?'issue':'borrow',asset:item.id,catalog:cross?'cross':'own'});
          statusActions.append(acting);
        }
        line.append(state);rows.append(line);
      }
      if(visible.length){table.append(rows);responsive.append(table);catalogContent.append(responsive);}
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
          catalogContent.append(pager);
        }
      }
      return;
    }
    if (!documentsLoaded && !cachedRecords) return;
    const mine=records.filter(r=>categories[page.dataset.page]?.includes(r.type) && canViewRecord(r));
    if (purchasePage) {
      purchaseList ??= createPurchaseList();
      if (!purchaseList.root.isConnected) recordList.replaceChildren(purchaseList.root);
      purchaseList.render(mine,purchaseType);
      return;
    }
    recordList.replaceChildren();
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
        ? [['报修记录',mine.filter(isRepairRequest)],['报损记录',mine.filter(r=>r.type==='damage' && !isRepairRequest(r))],
          ['维修工单',mine.filter(r=>r.type==='repair')],['出售记录',mine.filter(r=>r.type==='sale')]]
        : [[page.dataset.page==='reimbursement'?'报销单':page.dataset.page==='funds'?'经费流水':'单据',mine]];
    for (const [heading,items] of groups) {
      if (!items.length) continue;
      const group=create('div','card mb-4');
      const head=create('div','card-header');
      head.append(create('h2','card-title',heading));
      group.append(head,recordTable(items.toReversed()));
      recordList.append(group);
    }
  }
  function showUpdatedRecord(record) {
    if (record) showRecord(records.find(current=>current.id===record.id) || record);
    refreshSubmittedDocuments(record?.type);
  }
  async function changeRecord(button, label, record, allowed, change) {
    button.disabled=true;
    button.textContent='正在提交…';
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
    finally {
      button.disabled=false;
      button.textContent=label;
    }
  }
  function showRecord(record, review, keepScroll=false) {
    if (!review && !canViewRecord(record)) return;
    const invoiceNeedsDetail=!review && record.type==='reimburse' &&
      (!Array.isArray(record.invoices) || !Array.isArray(record.images));
    const card=create('article','card card-lg mb-4');
    card.id=review?'club-record-review':'printable-record';
    if (review && record.type==='damage') card.classList.add('damage-workflow');
    if (!review) {
      card.dataset.recordId=record.id;
      card.dataset.revision=String(record._revision??'');
      card.dataset.status=recordStatus(record);
    }
    const body = create('div','card-body p-4');
    const heading=create('div','row align-items-start g-3 mb-4'),title=create('div','col-sm-8');
    title.append(create('h2','h1 mb-2',review?'核对单据信息':labelFor(record)));
    if (!review) title.append(create('p','text-secondary font-monospace mb-0',record.id));
    const stateCol=create('div','col-sm-4 text-sm-end'),stateLine=create('p','mb-0');
    const state=review?'待确认':purchaseRecordStatus(record);
    stateLine.append(create('span','badge bg-'+statusColor(state)+'-lt',state));stateCol.append(stateLine);heading.append(title,stateCol);body.append(heading);
    const metadata=create('div','row g-4 mb-4 pb-4 border-bottom');
    const metadataFields=[['所属社团',record.club],['提交人',record.actor],['单据类型',labelFor(record)]];
    if (!review) metadataFields.splice(2,0,['创建时间',displayTime(record.date)]);
    for(const [label,value] of metadataFields) {
      const col=create('div','col-6 col-lg-3');col.append(create('p','text-secondary mb-1',label),create('p','fw-medium mb-0',value));metadata.append(col);
    }
    body.append(metadata,create('h3','h3 mb-3','单据内容'));
    if (!review && !invoiceNeedsDetail && canWithdraw(record)) {
      const withdraw=action('撤回申请','btn btn-outline-danger d-print-none');
      withdraw.addEventListener('click',async()=>{
        const result=await confirmDetails('撤回申请',[
          ['单据编号',record.id],['单据类型',labelFor(record)]
        ],{button:'确认撤回',withdraw:true});
        if (!result) return;
        await changeRecord(withdraw,'撤回申请',record,canWithdraw,current=>{
          current.status='已撤回';
          current.withdrawnBy=actor;
          current.withdrawnAt=new Date().toISOString();
          if (result.reason) current.withdrawalReason=result.reason;
        });
      });
      body.append(withdraw);
    }
    if (!review && !invoiceNeedsDetail && ['已撤回','已驳回'].includes(record.status) && ownsRecord(record) && isApplication(record) &&
        (record.type!=='reimburse' || availableReimbursementOrders().some(order=>order.id===record.order))) {
      const resubmit=action('重新申请','btn btn-outline-primary d-print-none');
      resubmit.addEventListener('click',()=>open(record.type,null,record));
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
    const returnedLoan=record.type==='borrow' && !record.loanItems &&
      (record.returnedAtIso || record.returnedAt || record.status?.startsWith('已归还'));
    for (const [label,value] of record.rows) {
      if(isRepairRequest(record) && label==='问题类型')continue;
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
      const shownValue=label==='计划归还时间' ? displayPlannedReturn(record) : label==='出售时间' ? displayTime(value) : value;
      const valueCell=create('td','',shownValue || '—');
      if (freeTextFields.has(label)) valueCell.dataset.i18nIgnore='';
      if (label==='故障描述') valueCell.style.whiteSpace='pre-wrap';
      row.append(create('th','',label==='计划归还时间'?'预计归还时间':label),valueCell); rows.append(row);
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
    const itemActions=new Map();
    if (record.loanItems) {
      const showStatus=!review && record.document==='execution';
      const wrapper=create('div','table-responsive mb-4');
      const itemTable=create('table','table table-vcenter table-bordered mb-0');
      const head=create('thead'),header=create('tr'),items=create('tbody');
      for (const label of ['资产编号','物品名称',...(showStatus?['状态']:[])]) {
        const cell=create('th','',label);cell.scope='col';header.append(cell);
      }
      head.append(header);
      for (const line of record.loanItems) {
        const row=create('tr');
        row.append(create('td','font-monospace',line.asset),create('td','',line.name));
        if (showStatus) {
          const state=create('td');
          state.append(create('span','badge bg-'+statusColor(line.status)+'-lt',line.status));
          for (const [label,value] of [
            ['归还申报状态',returnConditions[line.reportedReturnCondition]],
            ['验收确认状态',returnConditions[line.confirmedReturnCondition]],
            ['实际归还时间',line.returnedAtIso && displayTime(line.returnedAtIso)],
            ['归还验收人',line.inspector],['归还说明',line.returnNotes],
            ['验收说明',line.returnInspectionNotes],['关联报损记录',line.damageId]
          ]) {
            if (value) state.append(document.createTextNode('\n'),create('p','text-secondary small mb-0',label+'：'+value));
          }
          const actions=create('div','btn-list d-print-none');
          itemActions.set(line.asset,actions);
          state.append(actions);row.append(state);
        }
        items.append(row);
      }
      itemTable.append(head,items);wrapper.append(itemTable);
      body.append(create('h3','h3 mb-3','借用明细'),wrapper);
    }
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
      for (const line of loanLines(record)) {
        const asset=record.loanItems?line.asset:null;
        if (canReturnDirectly(line)) next.push(['直接归还','direct-return',asset]);
        else if (canReportReturn(line)) next.push(['申请归还','待归还验收',asset]);
        if (canInspectReturn(line)) next.push(['验收归还','inspect-return',asset]);
      }
      if (record.inspector) body.append(create('p','text-secondary','归还验收人：'+record.inspector));
      for (const [label,nextValue,asset] of next) {
        const line=asset?loanLines(record).find(item=>item.asset===asset):record;
        const actionStatus=recordStatus(line);
        const button=action(label,'btn btn-outline-primary me-2 d-print-none');
        button.addEventListener('click',async()=>{
          if (button.disabled) return;
          let value=nextValue;
          body.querySelector('[data-loan-feedback]')?.remove();
          const feedback=message=>{
            const notice=create('div','alert alert-danger mt-3',message);
            notice.dataset.loanFeedback='';notice.setAttribute('role','alert');
            body.append(notice);notice.scrollIntoView({block:'nearest'});
          };
          const itemName=line.name || inventory().find(i=>i.id===assetOf(line))?.name || rowValue(line,'物品名称');
          const items=record.loanItems && !asset ? record.loanItems.map(item=>['资产编号',item.asset+' · '+item.name])
            : [['资产编号',assetOf(line)],['物品名称',itemName]];
          const details=[['关联单号',record.id],...items];
          if (record.document==='application' && value==='已通过') {
            const result=await confirmDetails('确认生成借领单',[
              ...details,['提交人',record.actor],['用途',rowValue(record,'用途')],
              ...(record.type==='borrow'?[['预计归还时间',displayPlannedReturn(record)]]:[])
            ],{submit:()=>withLatestRecords(async()=>{
              const current=records.find(r=>r.id===record.id);
              if (!current || recordStatus(current)!==status) return false;
              // The commit checks the asset and saves both documents in one transaction.
              current.status='已通过';
              if (!records.some(r=>r.applicationId===current.id)) records.push(makeOrder(current));
              await save();
              return true;
            })});
            if (!result || !card.isConnected) return;
            const current=records.find(r=>r.id===record.id);
            showUpdatedRecord(current);
            if (!current) displayCard();
            if (!result.submission) notify('单据状态已更新，本次操作未执行。');
            return;
          }
          let returnReport,returnInspection;
          const directReturn=value==='direct-return';
          if(value==='待归还验收' || directReturn) {
            returnReport=await confirmDetails(directReturn?'直接归还':'申报归还状态',details,{
              button:directReturn?'确认归还':'确认提交',conditionLabel:'物品状态',reasonLabel:'归还说明（可选）'
            });
            if(!returnReport)return;
            if(directReturn)value=returnStatuses[returnReport.condition];
          }
          if(value==='inspect-return') {
            returnInspection=await confirmDetails('验收归还',[...details,['成员申报状态',returnConditions[line.reportedReturnCondition]||'历史记录未申报']],{conditionLabel:'验收确认状态',reasonLabel:'验收说明（可选）'});if(!returnInspection)return;
            value=returnStatuses[returnInspection.condition];
          }
          let rejectionReason;
          if(value==='已驳回') {
            const result=await confirmDetails('驳回申请',details,{reasonLabel:'驳回理由',reasonRequired:true});
            if(!result)return;rejectionReason=result.reason;
          }
          const kind=value==='丢失'?'丢失':value==='已归还 · 损坏'?'损坏':null;
          const reason=kind?((returnInspection || returnReport)?.reason||line.returnNotes||(directReturn?'归还确认：':'归还验收确认：')+kind):null;
          button.disabled=true;
          button.textContent='正在提交…';
          try {
            await withLatestRecords(async()=>{
              const current=records.find(r=>r.id===record.id);
              const currentLine=asset&&current ? loanLines(current).find(item=>item.asset===asset) : current;
              if (!currentLine || recordStatus(currentLine)!==actionStatus) {
                showUpdatedRecord(current);
                notify('单据状态已更新，本次操作未执行。');
                return;
              }
              record=current;
              if (asset) {
                const update={asset,status:value};
                if(returnReport)Object.assign(update,{reportedReturnCondition:returnReport.condition,returnNotes:returnReport.reason || '',directReturn});
                if(returnInspection)Object.assign(update,{confirmedReturnCondition:returnInspection.condition,returnInspectionNotes:returnInspection.reason || ''});
                if(kind)update.damageId=recordDamage(currentLine,kind,reason);
                record.loanItemUpdate=update;
                await save();showUpdatedRecord(record);
                return;
              }
              if(returnReport){record.reportedReturnCondition=returnReport.condition;record.returnNotes=returnReport.reason||'';record.rows.push(['归还申报状态',returnConditions[returnReport.condition]]);if(record.returnNotes)record.rows.push(['归还说明',record.returnNotes]);}
              if(returnInspection){record.confirmedReturnCondition=returnInspection.condition;record.returnInspectionNotes=returnInspection.reason||'';record.rows.push(['验收确认状态',returnConditions[returnInspection.condition]],['申报是否一致',record.reportedReturnCondition===returnInspection.condition?'一致':'已更正']);}
              if (directReturn) record.directReturn=true;
              if (kind) record.damageId=recordDamage(record,kind,reason);
              if (returnInspection) record.inspector=actor;
              if (value.startsWith('已归还')) record.returnedAtIso=new Date().toISOString();
              if(value==='已驳回')record.rejectionReason=rejectionReason;
              record.status=value;
              await save();showUpdatedRecord(record);
            });
          } catch(error) {
            if (card.isConnected) feedback(error.message || '发放或状态变更未写入数据库，请重试。');
          } finally {
            if (button.isConnected) {
              button.disabled=false;
              button.textContent=label;
            }
          }
        });(itemActions.get(asset) || body).append(button);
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
      const canHandleDamage=role==='inventory' && record.club===club && ['待处理','已报损待确认'].includes(status);
      const waitingForReturn=canHandleDamage && hasOpenLoan(assetOf(record));
      if (waitingForReturn) body.append(create('p','text-secondary','这件物品还有未结借用，请先完成归还验收。'));
      if (canHandleDamage && !waitingForReturn) {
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
          await changeRecord(writeOff,'损坏不可维修',record,current=>current.type==='damage' && current.club===club &&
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
          event.preventDefault();
          const buttons=[...finishForm.querySelectorAll('button[type="submit"]')];
          if (buttons.some(button=>button.disabled)) return;
          message.textContent='';
          if (!validateForm(finishForm,message)) return;
          const result=resultInput.value.trim();
          const cost=Number(costInput.value);
          if (!result || !Number.isFinite(cost) || cost<0 || Math.abs(cost*100-Math.round(cost*100))>0.000001) {
            message.textContent='请填写维修结果及有效金额，金额最多保留两位小数。';return;
          }
          const submitter=event.submitter ?? buttons[0];
          const success=submitter.value==='success';
          for(const button of buttons) button.disabled=true;
          try {
            if (cost>0 && !await confirmDetails('确认维修结果',[
              ['关联维修工单',record.id],['维修结果',result],['状态',success?'已修复':'维修失败'],['维修价格','¥'+cost.toFixed(2)]
            ])) return;
            submitter.textContent='正在提交…';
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
          finally {
            for(const button of buttons) button.disabled=false;
            submitter.textContent=success?'完成维修':'登记维修失败';
          }
        });body.append(finishForm);
      }
    }
    if (!review && record.type==='purchase-request') {
      body.append(create('p','text-secondary','审核状态：'+(record.status || '待审批')));
      const canDecide=r=>r.type==='purchase-request' && role==='leader' && r.club===club && isPendingApplication(r);
      if (canDecide(record)) {
        for (const status of ['已通过','已驳回']) {
          const label=status==='已通过'?'通过采购申请':'驳回采购申请';
          const decide=action(label,'btn btn-outline-primary me-2 d-print-none');
          decide.addEventListener('click',async()=>{
            let rejectionReason;
            if(status==='已驳回') {
              const result=await confirmDetails('驳回采购申请',[['单据编号',record.id],['提交人',record.actor]],{reasonLabel:'驳回理由',reasonRequired:true});
              if(!result)return;rejectionReason=result.reason;
            }
            await changeRecord(decide,label,record,canDecide,current=>{current.status=status;if(rejectionReason)current.rejectionReason=rejectionReason;});
          });
          body.append(decide);
        }
      }
    }
    if (!review && record.type==='reimburse') {
      body.append(create('p','text-secondary','报销状态：'+(record.status || '待审核')));
      const canReview=r=>r.type==='reimburse' && role==='finance' && r.club===club &&
        ['待审核','待付款'].includes(recordStatus(r));
      if(!invoiceNeedsDetail && role==='finance' && record.club===club && recordStatus(record)==='待审核') {
        const reject=action('驳回报销','btn btn-outline-danger me-2 d-print-none');
        reject.addEventListener('click',async()=>{
          const result=await confirmDetails('驳回报销',[['报销单号',record.id]],{reasonLabel:'驳回理由',reasonRequired:true});if(!result)return;
          await changeRecord(reject,'驳回报销',record,current=>current.type==='reimburse' && current.club===club && recordStatus(current)==='待审核',current=>{current.status='已驳回';current.rejectionReason=result.reason;current.rows=current.rows.filter(([key])=>key!=='驳回理由');current.rows.push(['驳回理由',result.reason]);});
        });body.append(reject);
      }
      const canAdvance=!invoiceNeedsDetail&&validReimbursement(record)&&record.invoiceReady===true;
      if (canReview(record) && !invoiceNeedsDetail && !canAdvance) {
        body.append(create('p','text-danger',validReimbursement(record)
          ?'本次报销的发票或附件不齐，或发票合计与申请金额不符。'
          :'报销金额无效，或无法核对采购单。'));
      }
      if (canReview(record) && canAdvance) {
        const awaiting = record.status === '待付款';
        const label=awaiting?'确认实际付款并记账':'审核通过';
        const advance=action(label,'btn btn-outline-primary me-2 d-print-none');
        advance.addEventListener('click',async()=>{
          if(advance.disabled)return;
          advance.disabled=true;
          try {
            if (awaiting && !await confirmDetails('确认实际付款并记账',[
              ['报销来源',record.id],['收支类别','采购报销'],['实际收付金额','¥'+Number(rowValue(record,'申请金额')).toFixed(2)]
            ])) return;
            await changeRecord(advance,label,record,current=>canReview(current) && validReimbursement(current) &&
              current._revision===record._revision && recordStatus(current)===(awaiting?'待付款':'待审核'),current=>{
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
    if (invoiceNeedsDetail) {
      const attachmentStatus=create('div','d-print-none');
      const message=create('p','text-secondary mb-2');
      message.setAttribute('role','status');
      const retry=action('重试','btn btn-outline-primary btn-sm');
      attachmentStatus.append(message,retry);
      body.append(attachmentStatus);
      const load=async()=>{
        message.textContent='正在加载发票附件…';
        retry.hidden=true;
        try {
          const {record:detail}=await businessRequest('document',undefined,{documentId:record.id,signal:AbortSignal.timeout(businessTimeout)});
          if (!card.isConnected) return;
          if (detail?.id!==record.id || !Array.isArray(detail.invoices) || !Array.isArray(detail.images)) {
            throw Error('无法读取这张单据的发票附件。');
          }
          showRecord(detail,undefined,true);
        } catch(error) {
          if (!card.isConnected) return;
          message.textContent=error.name==='TimeoutError'?'无法读取这张单据的发票附件。':error.message;
          retry.hidden=false;
        }
      };
      retry.addEventListener('click',()=>void load());
      void load();
    }
    if (review) {
      const footer=create('div','card-footer d-print-none');
      const buttons=create('div','btn-list justify-content-end');
      const message=create('p','text-danger mb-2');message.setAttribute('role','alert');message.hidden=true;
      const back=action('返回修改','btn btn-outline-secondary');
      const confirm=action('确认提交');
      const submission={};
      back.addEventListener('click',review.back);
      confirm.addEventListener('click',async()=>{
        if (confirm.disabled) return;
        back.disabled=confirm.disabled=true;message.hidden=true;
        confirm.textContent='正在提交…';
        try { await review.submit(card,submission); }
        catch(error) { message.textContent=error.message;message.hidden=false; }
        finally {
          confirm.disabled=false;
          back.disabled=Boolean(submission.request);
          confirm.textContent='确认提交';
        }
      });
      buttons.append(back,confirm);footer.append(message,buttons);card.append(body,footer);
      displayCard(card);
      return;
    }
    const download = action('下载单据','btn btn-outline-primary d-print-none');
    download.disabled=invoiceNeedsDetail;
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
    footer.append(buttons);card.append(body,footer);displayCard(card,keepScroll);
  }
  const freeTextFields=new Set(['用途','拟采购内容','入库位置','故障描述','处理说明','损坏或丢失说明','维修结果','摘要','买方备注','确认原因','验收补充说明','审批意见','审核意见','归还说明','验收说明','驳回理由','撤回原因','发票附件']);
  function confirmDetails(heading,details,{button='确认提交',withdraw=false,reasonLabel,reasonRequired=false,conditionLabel,submit}={}) {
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
    const message=create('p','text-danger mb-2');message.setAttribute('role','alert');message.hidden=true;
    let conditionInput;
    if (conditionLabel) {
      const group=choiceGroup(conditionLabel,'return-condition',Object.entries(returnConditions));
      group.addEventListener('change',()=>{message.hidden=true;});
      review.append(group);
      conditionInput=review.elements.namedItem('return-condition');
    }

    let reason;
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
    if (conditionInput) conditionInput[0].focus({preventScroll:true});
    else if (reason) reason.focus({preventScroll:true});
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
      review.addEventListener('submit',async event=>{
        event.preventDefault();
        if (confirm.disabled) return;
        if (conditionInput && !conditionInput.value) {
          message.textContent='请选择归还状态。';
          message.hidden=false;conditionInput[0].focus();return;
        }
        const value=reason?.value.trim();
        if (reasonRequired && !value) {
          message.textContent='请填写：'+reasonLabel;
          message.hidden=false;reason.focus();return;
        }
        const result={reason:value,condition:conditionInput?.value};
        if (!submit) { finish(result);return; }
        cancel.disabled=confirm.disabled=true;
        confirm.textContent='正在提交…';
        message.hidden=true;
        try {
          result.submission=await submit();
          if (review.isConnected) finish(result);
        } catch(error) {
          message.textContent=error.message || '审批提交失败，请重试。';
          message.hidden=false;
          confirm.textContent=button;
          cancel.disabled=confirm.disabled=false;
          if (review.isConnected) message.scrollIntoView({block:'nearest'});
        }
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
      event.preventDefault();if(submit.disabled)return;message.textContent='';refresh();if(!validateForm(form,message))return;
      submit.disabled=true;
      submit.textContent='正在核对发票…';
      body.inert=true;
      try{
        const invoices=[],images=[],seen=new Set();let bytes=0,totalCents=0;
        for(const entry of entries){const invoiceNumber=entry.number.value.trim(),invoicedOn=entry.date.value,amount=Number(entry.amount.value);if(!invoiceNumber||!invoicedOn||!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-cents(amount))>0.000001)throw Error('请完整填写每张发票，金额须大于 0，最多两位小数。');const key=invoiceNumber.toLowerCase();if(seen.has(key))throw Error('同一报销单不能重复填写相同发票号码。');seen.add(key);
          const file=entry.file.files?.[0];if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>1000000))throw Error('发票图片须为 PNG、JPEG 或 WebP，每张不超过 1 MB。');
          const image=file?await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('无法读取发票图片。'));reader.readAsDataURL(file);}):entry.image;
          if(!image)throw Error('每张发票都需要对应图片。');bytes+=file?file.size:Math.ceil((image.split(',')[1]||'').length*3/4);totalCents+=cents(amount);invoices.push({invoiceNumber,invoicedOn,amount});images.push(image);
        }
        if(bytes>8000000)throw Error('全部发票图片总计不能超过 8 MB。');
        if (!documentsLoaded) await reloadDocuments();
        if (!editor.isConnected) return;
        const order=availableReimbursementOrders().find(r=>r.id===orderInput.value);
        if(!order)throw Error('该采购单已有有效报销单或已不可用，请重新选择。');
        if(totalCents>cents(order.total))throw Error('发票合计金额不能超过采购单总额。');
        const draft={type:'reimburse',actor,actorId,club,order:order.id,invoices,images,rows:[['采购单号',order.id],['申请金额',(totalCents/100).toFixed(2)],...invoices.map((invoice,index)=>['发票 '+(index+1),invoice.invoiceNumber+' · '+invoice.invoicedOn+' · ¥'+invoice.amount.toFixed(2)])]};
        showRecord(draft,{
          back:()=>displayCard(editor),
          submit:(card,submission)=>withLatestRecords(async()=>{
            if (!card.isConnected) return;
            if (!submission.request) {
              const current=availableReimbursementOrders().find(r=>r.id===draft.order);
              if(!current||totalCents>cents(current.total))throw Error('采购单或报销状态已更新，请返回重新核对。');
              let stamp=Date.now(),id;
              do { id='RE-'+(stamp++).toString(36).toUpperCase(); }
              while(records.some(r=>r.id===id));
              submission.document={...draft,id,date:new Date().toLocaleString('zh-CN')};
              records.push(submission.document);
            }
            await save(submission);
            showUpdatedRecord(submission.document);
          },submission)
        });
      }catch(error){message.textContent=error.message;}
      finally{
        body.inert=false;
        submit.disabled=false;
        submit.textContent='核对报销单';
      }
    });displayCard(editor);
  }

  function openBatchReceipt({selection,storageLocation=''}={}) {
    const editor=create('article','card card-lg mb-4');editor.id='club-record-form';
    const header=create('div','card-header');header.append(create('h2','card-title','新建入库'));editor.append(header);
    const form=create('form'),body=create('div','card-body p-4');form.append(body);editor.append(form);

    const choices=orders('receipt'),checks=[];
    const allLabel=create('label','form-check mb-3'),all=create('input','form-check-input');all.type='checkbox';allLabel.append(all,create('span','form-check-label','全选待入库明细'));body.append(allLabel);
    const refresh=()=>{const n=checks.filter(c=>c.input.checked).length;all.checked=checks.length>0&&n===checks.length;all.indeterminate=n>0&&n<checks.length;};
    for(const order of choices){
      const section=create('section','border rounded p-3 mb-3');section.append(create('h3','h4 mb-3',order.id+' · '+order.actor));
      order.lines.forEach((line,index)=>{const remaining=remainingReceiptUnits(order,index);if(!remaining)return;
        const label=create('label','form-check border rounded p-3 ps-5 mb-2'),input=create('input','form-check-input');input.type='checkbox';input.value=order.id+':'+index;
        const content=create('span','form-check-label d-block');content.append(create('strong','d-block',line.name),create('span','text-secondary small',line.kind+' · × '+remaining));
        label.append(input,content);section.append(label);checks.push({input,order,lineIndex:index,remaining});input.addEventListener('change',refresh);
      });body.append(section);
    }
    all.addEventListener('change',()=>{for(const c of checks)c.input.checked=all.checked;refresh();});
    const requested=pageParams.get('order');
    for(const c of checks) c.input.checked=selection ? selection.has(c.input.value) : c.order.id===requested;
    refresh();
    const [locationBox,locationInput]=field('入库位置');locationInput.maxLength=150;locationInput.value=storageLocation;body.append(locationBox);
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
        const availableOrders=new Map(orders('receipt').map(order=>[order.id,order]));
        return selected.map(orderId=>{
          const order=availableOrders.get(orderId);
          if(!order)throw Error('所选明细已更新，请返回重新选择。');
          const chosen=selectedChecks.filter(c=>c.order.id===orderId);
          const rows=[['采购单号',orderId],['入库位置',location]];
          const receiptLines=[];
          for (const {lineIndex,remaining} of chosen) {
            const line=order.lines[lineIndex];
            if (!line || remainingReceiptUnits(order,lineIndex)!==remaining) throw Error('所选明细已更新，请返回重新选择。');
            rows.push(['入库明细 '+(lineIndex+1),line.name+' × '+remaining]);
            receiptLines.push({lineIndex,units:remaining});
          }
          const suffix=Array.from(crypto.getRandomValues(new Uint32Array(3)),part=>part.toString(36)).join('');
          const id='IN-'+Date.now().toString(36).toUpperCase()+'-'+suffix.toUpperCase();
          return {id,type:'receipt',order:orderId,fullOrder:true,selectedLineIndexes:chosen.map(c=>c.lineIndex),receiptLines,rows};
        });
      }
      const review=create('article','card card-lg mb-4');review.id='club-record-review';const reviewBody=create('div','card-body p-4');reviewBody.append(create('h2','h2','核对入库单'),create('p','text-secondary','将分别生成 '+selected.length+' 张入库单。'));
      let drafts;
      try { drafts=prepare(); }
      catch (error) { message.textContent=error.message;return; }
      for (const draft of drafts) {
        const section=create('section','border rounded p-3 mb-3');
        section.append(create('h3','h3',draft.order));
        for (const [key,value] of draft.rows) section.append(create('p','mb-1',key+'：'+value));
        reviewBody.append(section);
      }
      const errorBox=create('p','text-danger');errorBox.setAttribute('role','alert');reviewBody.append(errorBox);review.append(reviewBody);
      const confirmLabel='确认入库（'+selected.length+' 张）';
      const buttons=create('div','card-footer btn-list justify-content-end'),back=action('返回修改','btn btn-outline-secondary'),confirm=action(confirmLabel,'btn btn-primary');buttons.append(back,confirm);review.append(buttons);
      let retryPending=false,refreshBeforeEdit=false;
      back.addEventListener('click',async()=>{
        if (refreshBeforeEdit || retryPending) {
          confirm.disabled=back.disabled=true;
          back.textContent='正在读取单据…';
          try {
            await reloadDocuments();
            renderRecords('receipt');renderToolbar();
          } catch {
            errorBox.textContent='无法读取最新单据，请重试。';
            return;
          } finally {
            back.textContent='返回修改';confirm.disabled=back.disabled=false;
          }
        }
        if (review.isConnected) openBatchReceipt({
          selection:new Set(selectedChecks.map(c=>c.input.value)),storageLocation:location
        });
      });
      confirm.addEventListener('click',async()=>{
        if (confirm.disabled) return;
        if (workflowBusy) { errorBox.textContent='正在办理另一张单据，请稍后重试。';return; }
        confirm.disabled=back.disabled=true;
        confirm.textContent='正在提交…';
        errorBox.textContent='';
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),businessTimeout);
        try {
          await queueWorkflow(async()=>{
            if (!review.isConnected) return;
            const changes=drafts.map(document=>({document}));
            let result;
            try {
              result=await businessRequest('commit',{changes},{signal:controller.signal,receiptSubmit:true});
            } catch (error) {
              // Older servers reject existing receipt references instead of returning the recorded receipt.
              if (!retryPending || error.httpStatus!==409) throw error;
              result=await businessRequest('list',undefined,{signal:controller.signal});
              if (!receiptBatchExists(result,drafts)) throw error;
            }
            if (!receiptBatchExists(result,drafts)) throw Error('无法核实入库结果，请重试。');
            applyReceiptResult(result);
            if (!review.isConnected) return;
            displayCard();
            notify('入库成功，已分别生成 '+drafts.length+' 张入库单。');
            feedback.classList.remove('alert-danger');feedback.classList.add('alert-success');
            refreshSubmittedDocuments('receipt');
          });
        } catch (error) {
          retryPending ||= controller.signal.aborted || !error.httpStatus || error.httpStatus>=500;
          refreshBeforeEdit=error.httpStatus===409;
          errorBox.textContent=controller.signal.aborted
            ? '入库请求超时，请重试确认。重试会沿用原单号，避免重复入库。'
            : error.message || '入库提交失败，请重试。';
          if (review.isConnected) errorBox.scrollIntoView({block:'nearest'});
        } finally {
          clearTimeout(timeout);
          confirm.textContent=confirmLabel;
          confirm.disabled=back.disabled=false;
        }
      });displayCard(review);
    });displayCard(editor);
  }

  function openItemPicker(selected,loadItems,onReturn,{empty,noMatch,showHeading=true,excluded=[]}) {
    const picker=create('article','card card-lg mb-4 workspace-form-editor');
    picker.id='club-loan-picker';
    const heading=create('h2',showHeading?'card-title':'visually-hidden','选择物品');
    if (showHeading) {
      const header=create('div','card-header');
      header.append(heading);
      picker.append(header);
    } else picker.append(heading);
    const form=create('form');
    const body=create('div','card-body');
    const toolbar=create('div','loan-picker-toolbar mb-3');
    const back=action('返回表单','btn btn-outline-secondary');
    const filter=create('div','d-flex gap-2');
    const search=create('input','form-control');
    search.type='search';
    search.placeholder='名称或资产编号';
    search.setAttribute('aria-label','筛选物品');
    search.maxLength=150;
    const submit=action('筛选','btn btn-primary');
    submit.type='submit';
    filter.append(search,submit);
    toolbar.append(back,filter);
    const note=create('p','text-secondary mb-0');
    note.setAttribute('role','status');
    const list=create('ul','loan-picker-results list-unstyled mb-0');
    const footer=create('div','card-footer btn-list justify-content-end');
    const previous=action('上一页','btn btn-outline-secondary');
    const next=action('下一页','btn btn-outline-secondary');
    footer.append(previous,next);
    body.append(toolbar,note,list);
    form.append(body,footer);
    picker.append(form);

    const limit=20;
    let request, keyword='', offset=0;
    function close(item) {
      request?.abort();
      onReturn(item);
    }
    async function load() {
      request?.abort();
      const pending=new AbortController();
      request=pending;
      list.replaceChildren();
      list.setAttribute('aria-busy','true');
      note.classList.remove('text-danger');
      note.hidden=false;
      note.textContent='正在查找…';
      previous.disabled=next.disabled=true;
      footer.hidden=offset===0;
      try {
        const result=await loadItems({q:keyword,limit,offset},pending.signal);
        if (pending.signal.aborted || !picker.isConnected) return;
        for(const item of result.items) {
          const entry=create('li');
          const choose=action('','loan-picker-item');
          if(item.id===selected) choose.setAttribute('aria-current','true');
          const text=create('span','loan-picker-item-text');
          const id=create('span','font-monospace small',item.id);
          text.append(create('strong','d-block',item.name),create('span','small',item.club));
          if (excluded.includes(item.id)) {
            choose.disabled=true;
            text.append(create('span','small d-block','已选择'));
          }
          choose.append(text,id);
          choose.addEventListener('click',()=>close(item));
          entry.append(choose);
          list.append(entry);
        }
        note.hidden=result.items.length>0;
        note.textContent=keyword?noMatch:empty;
        footer.hidden=offset===0 && !result.more;
        next.disabled=!result.more;
      } catch(error) {
        if (pending.signal.aborted || !picker.isConnected) return;
        note.classList.add('text-danger');
        note.textContent=error.message;
      } finally {
        if (request===pending && !pending.signal.aborted) {
          list.setAttribute('aria-busy','false');
          previous.disabled=offset===0;
        }
      }
    }
    form.addEventListener('submit',event=>{
      event.preventDefault();
      keyword=search.value.trim().normalize('NFKC');
      offset=0;
      void load();
    });
    previous.addEventListener('click',()=>{offset-=limit;void load();});
    next.addEventListener('click',()=>{offset+=limit;void load();});
    back.addEventListener('click',()=>close());
    displayCard(picker);
    void load();
  }

  async function open(type,linked=null,source=null) {
    if(type==='damage'&&!['leader','inventory'].includes(role))return;
    const repairRequest=type==='repair-request';
    const reportForm=type==='damage' || repairRequest;
    const reportOptions=repairRequest?repairRequestOptions:reportableAssets;
    if (databaseInventory && !reportForm && needsOwnStock.includes(type)) {
      const cached=readWorkspaceCache().ownStock;
      if (cached) {
        formStock=cached;
        void loadOwnStock().then(items=>{formStock=items;refreshSaleForm();},()=>{});
      } else {
        try { formStock=await loadOwnStock(); }
        catch (error) { notify(error.message || '无法读取数据库库存。'); return; }
      }
    }
    if (type==='repair' && (role!=='inventory' || !linked || !pendingReports().some(r=>r.id===linked.id))) return;
    if(type==='sale' && role!=='leader')return;
    if(type==='receipt')return openBatchReceipt();
    if(type==='reimburse')return openInvoiceForm(source);
    const loanForm=type==='loan' || loanFormTypes.includes(type);
    const [,,def] = fields[loanForm?'borrow':type];
    let loanType=loanFormTypes.includes(type)?type:'';
    let requireLoanScope, loanReturnBox, validateLoanReturn, startLoanStock, stopLoanStock;
    let itemField, damageKind;
    let loanSelection=[];
    const formTitle=loanForm?'新建借领':title[type];
    const editor=create('article','card card-lg mb-4');
    editor.id='club-record-form';
    editor.classList.toggle('workspace-form-editor',loanForm || reportForm || type==='purchase');
    if (reportForm) editor.classList.add('damage-workflow');
    const head=create('div','card-header px-4 py-3');
    head.append(create('h2','card-title h2 mb-0',formTitle));
    const form=create('form');
    form.noValidate=true;
    const formContent=create('div','card-body p-4');form.append(formContent);
    const message=create('p','text-danger mt-3 mb-0');
    message.setAttribute('role','status');message.hidden=true;
    const definitions = [...def];
    if (linked && type==='repair') definitions.shift();
    if (linked) formContent.append(create('p','text-secondary',
      '关联单号：'+linked.id+' · '+(inventory().find(i=>i.id===assetOf(linked))?.name || assetOf(linked) || '')));
    if (type === 'purchase' && role !== 'leader') definitions.unshift(['已通过的本人采购申请','request']);
    const fieldContainer=loanForm?create('fieldset'):type==='purchase'?create('div','row g-3 mb-4'):formContent;
    if(loanForm) formContent.append(fieldContainer);
    if(type==='purchase')formContent.append(create('h3','h3 mb-3','采购信息'),fieldContainer);
    const inputs = definitions.map(([key,kind]) => {
      if(kind==='loan-return') {
        const [box,input,validate]=loanReturnField('预计归还时间',source && rowValue(source,key));
        loanReturnBox=box;
        validateLoanReturn=validate;
        fieldContainer.append(box);
        return [key,kind,input];
      }
      if(kind==='purchase-date') {
        const now=new Date();
        const today=isoDate(new Date(now.getTime()-now.getTimezoneOffset()*60000));
        const {box,input}=calendarField(key,today);
        const column=create('div','col-md-6');
        const selected=create('output','d-block mt-2 text-secondary text-end',input.value);
        input.addEventListener('change',()=>{selected.value=input.value;});
        box.classList.add('purchase-date-calendar');
        box.append(selected);
        column.append(box);
        fieldContainer.append(column);
        return [key,kind,input];
      }
      if(kind==='stock') {
        itemField=stockPickerField();
        fieldContainer.append(itemField.box);
        return [key,kind,itemField.input];
      }
      if(kind==='damage-kind') {
        const group=choiceGroup(key,'damage-kind',[['损坏','损坏'],['丢失','丢失']]);
        fieldContainer.append(group);
        damageKind=form.elements.namedItem('damage-kind');
        return [key,kind,damageKind];
      }
      const choices = kind==='orders' ? (type==='reimburse'?availableReimbursementOrders():orders(type)).map(r => [r.id,r.id+' · '+r.actor]) :
        kind==='direction' ? [['收入','收入'],['支出','支出']] :
        kind==='request' ? [
          ...approvedRequests()
            .map(r=>[r.id,r.id+' · 已通过 · '+r.actor])
        ] :
        kind==='sale-stock' ? saleOptions().map(i=>[i.id,i.name+' · '+i.id+' · '+i.kind]) :
        kind==='damage-report' ? pendingReports().map(r=>[r.id,r.id+' · '+(inventory().find(i=>i.id===assetOf(r))?.name || assetOf(r))]) : [];
      const [box,input] = field(key,kind,choices);
      if (repairRequest && key==='故障描述') input.maxLength=4000;
      if (type==='repair' && linked && key==='故障描述') input.value=rowValue(linked,'故障描述') || '';
      if(kind==='sale-stock')input.dataset.saleStock='';
      if(type==='sale' && kind==='datetime-local')input.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
      if(type==='sale' && key==='买方备注'){input.required=false;input.placeholder='可选';}
      if(type==='purchase'){box.classList.add('col-md-6');box.classList.remove('mb-3');}
      fieldContainer.append(box);return [key,kind,input];
    });
    const restoreItemForm=item=>{
      if (item) itemField.setItem(item);
      displayCard(editor);
      itemField.choose.focus();
    };
    if (reportForm) {
      const { input,choose }=itemField;
      choose.addEventListener('click',()=>{
        let stock;
        openItemPicker(input.value,async ({q,limit,offset},signal)=>{
          stock ??= loadOwnStock().catch(error=>{stock=undefined;throw error;});
          const items=await stock;
          if (signal.aborted) return;
          formStock=items;
          const keyword=q.toLowerCase();
          const matches=reportOptions().filter(item=>[item.id,item.name].some(value=>value.normalize('NFKC').toLowerCase().includes(keyword)));
          return {items:matches.slice(offset,offset+limit),more:matches.length>offset+limit};
        },restoreItemForm,repairRequest
          ? {empty:'本社团暂无可报修物品',noMatch:'没有匹配的可报修物品，请更换关键词。'}
          : {empty:'本社团暂无可报损物品',noMatch:'没有匹配的可报损物品，请更换关键词。'});
      });
    }
    if(loanForm){
      const {box:stockBox,input:stockInput,choose,setItem,setNote}=itemField;
      const selectedList=create('ul','list-group mt-2');
      stockBox.append(selectedList);
      let request;
      const wanted=source?.loanItems?.map(line=>line.asset) ??
        [source ? assetOf(source) : pageParams.get('asset')].filter(Boolean);
      const word=()=>loanType==='borrow'?'借用':'领用';
      const scopeBox=choiceGroup('选择范围','loan-scope',[['own','本社团'],['cross','跨社团']]);
      stockBox.before(scopeBox);
      const scopeChoices=form.elements.namedItem('loan-scope');
      const setLoanItems=items=>{
        loanSelection=items;
        setItem(loanType==='issue'?items[0]:null);
        if (loanType==='borrow') stockInput.value=items[0]?.id || '';
        selectedList.hidden=loanType!=='borrow'||!items.length;
        selectedList.replaceChildren();
        if (loanType!=='borrow') return;
        choose.textContent=items.length?'添加物品':'选择物品';
        choose.disabled=items.length>=50;
        for (const item of items) {
          const row=create('li','list-group-item d-flex flex-wrap align-items-center gap-3');
          const remove=action('移除','btn btn-outline-secondary btn-sm');
          remove.setAttribute('aria-label','移除 '+item.id);
          remove.addEventListener('click',()=>{
            setLoanItems(loanSelection.filter(selected=>selected.id!==item.id));
            choose.focus();
          });
          row.append(create('span','text-break',item.name+' · '+item.id+' · '+item.club),remove);
          selectedList.append(row);
        }
      };
      requireLoanScope=()=>{
        const value=scopeChoices.value;
        if (!value) {
          setNote('请选择本社团或跨社团',true);
          scopeChoices[0].focus();
        }
        return value;
      };
      startLoanStock=async()=>{
        if (!wanted.length || !loanType) return;
        setNote('正在查找…');
        const pending=request=new AbortController();
        try {
          const owner=source?._ownerClubId ?? wanted[0].slice(0,6);
          const scope=owner===clubId?'own':'cross';
          const result=await fetchLoanOptions(loanType,wanted.length>1?{scope,assets:wanted.join(',')}:{asset:wanted[0]},pending.signal);
          if (pending.signal.aborted || !editor.isConnected) return;
          const items=stockItems(result);
          scopeChoices.value=(items[0]?.clubId ?? owner)===clubId?'own':'cross';
          setLoanItems(items);
          if (items.length!==wanted.length) setNote(wanted.length>1?'部分物品已不可借，请重新选择。':'这件物品当前不可'+word()+'，请重新筛选。',true);
        } catch (error) {
          if (!pending.signal.aborted) setNote(error.message,true);
        }
      };
      choose.addEventListener('click',()=>{
        const loanScope=requireLoanScope();
        if (!loanScope) return;
        openItemPicker(stockInput.value,async (filters,signal)=>{
          const lender=loanType==='borrow' ? loanSelection[0]?.clubId : null;
          const result=await fetchLoanOptions(loanType,{scope:loanScope,...filters,...(lender?{lender}:{})},signal);
          return {items:stockItems(result),more:result.more};
        },item=>{
          if (item) setLoanItems(loanType==='borrow'?[...loanSelection,item]:[item]);
          displayCard(editor);
          choose.focus();
        },{empty:'该范围内没有可用物品',noMatch:'没有匹配的可用物品，请更换关键词。',showHeading:false,
          excluded:loanType==='borrow'?loanSelection.map(item=>item.id):[]});
      });
      scopeBox.addEventListener('change',()=>{
        request?.abort();
        setLoanItems([]);
        message.hidden=true;
      });
      setLoanItems([]);
      stopLoanStock=()=>request?.abort();
      const typeBox=choiceGroup('申请类型','loan-type',[['borrow','借用'],['issue','领用']]);
      fieldContainer.before(typeBox);
      const typeChoices=form.elements.namedItem('loan-type');
      typeChoices.value=loanType;
      const refreshType=()=>{
        fieldContainer.hidden=fieldContainer.disabled=!loanType;
        loanReturnBox.hidden=loanReturnBox.disabled=loanType!=='borrow';
      };
      typeBox.addEventListener('change',()=>{
        stopLoanStock();
        loanType=typeChoices.value;
        setLoanItems([]);
        message.hidden=true;
        refreshType();
      });
      if (['leader','inventory'].includes(role)) {
        fieldContainer.append(create('p','text-secondary small','本社物资免审批；跨社团物资由所属社团社长审批后发放。'));
      }
      refreshType();
    }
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
    const submit = create('button','btn btn-primary','核对单据信息');submit.type='submit';
    if(type==='sale' && !saleOptions().length){submit.disabled=true;inputs.find(([,kind])=>kind==='sale-stock')[2].options[0].text='暂无可出售物品';}
    formContent.append(message);
    const footer=create('div','card-footer');
    const buttons=create('div','btn-list justify-content-end');
    const cancel=action('取消','btn btn-outline-secondary');
    cancel.addEventListener('click',()=>{
      stopLoanStock?.();
      const previous=linked || source;
      const current=previous && records.find(r=>r.id===previous.id);
      if (current) showRecord(current);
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
      if (loanForm && !loanType) {
        message.textContent='请选择借用或领用。';
        message.hidden=false;
        form.querySelector('input[name="loan-type"]').focus();
        return;
      }
      const submittedScope=loanForm?requireLoanScope():null;
      if (loanForm && !submittedScope) return;
      if (reportForm && !itemField.input.value) {
        itemField.setNote('请选择物品',true);
        itemField.choose.focus();
        return;
      }
      if (damageKind && !damageKind.value) {
        message.textContent='请选择问题类型。';
        message.hidden=false;
        damageKind[0].focus();
        return;
      }
      if (!validateForm(form,message)) return;
      const submittedType=loanForm?loanType:type;
      if (submittedType==='borrow' && !validateLoanReturn(message)) return;
      const activeInputs=inputs.filter(([,kind])=>kind!=='image' && (kind!=='loan-return' || submittedType==='borrow'));
      const values=new Map(activeInputs.map(([key,,input])=>[key,input.value]));
      const selectedLoanAssets=loanSelection.map(item=>item.id);
      if (loanForm && !selectedLoanAssets.length) {
        message.textContent='请选择物品';
        message.hidden=false;
        itemField.choose.focus();
        return;
      }
      submit.disabled=true;
      const purchaseItems=items.map(line=>line.map(input=>input.value));
      const files=Array.from(invoiceInput?.files || []);
      const imageNames=files.length?files.map(file=>file.name):(source?.imageNames || []);
      const order=values.get('采购单号');
      const requestId=values.get('已通过的本人采购申请');
      let verifiedLoanStock=null;
      function prepareRecord(allocateStock=false) {
        const type=submittedType;
        if (type==='borrow' && values.get('计划归还时间')<=loanNow()) {
          throw Error('所选归还时段已结束，请重新选择。');
        }
        if(type==='fund'&&['采购支出','采购报销'].includes(values.get('收支类别')?.trim())){
          throw Error('采购报销请在对应报销单确认付款。');
        }
        const groupedLoan=type==='borrow' && selectedLoanAssets.length>1;
        const rows=Array.from(values,([key,value])=>[key,value]).filter(([key])=>!groupedLoan||key!=='资产编号');
        let units=0, total=0, lineIndex=null;
        const lines=[];
        const stock=[];
        let asset=loanForm?selectedLoanAssets[0]:values.get('资产编号');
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
        const stockOptions=type==='sale'?saleOptions():reportForm?reportOptions():verifiedLoanStock || [];
        const selectedAsset=stockOptions.find(i=>i.id===asset);
        if (reportForm && !selectedAsset) throw Error(repairRequest?'该物品不可报修，或已有待处理记录。':'该物品不可报损，或已有待处理报损记录。');
        if (type==='sale' && !selectedAsset) {
          refreshSaleForm();throw Error('该物品当前不可出售，请重新选择可用物品。');
        }
        const lender=selectedAsset?.club;
        if (['borrow','issue'].includes(type) && !lender) throw Error('所选物品不可办理该申请。');
        if (selectedAsset && !groupedLoan) rows.splice(1,0,['物品名称',selectedAsset.name]);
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
        const draft={actor,actorId,club,type,order,requestId,units,total,lines,lineIndex,stock,asset:groupedLoan?undefined:asset,lender,rows};
        if (type==='borrow') {
          const end=values.get('计划归还时间').slice(11);
          draft.plannedReturnStart=returnWindows.find(([,close])=>close===end)[0];
          if (groupedLoan) {
            draft.loanItems=selectedLoanAssets.map(id=>{
              const item=stockOptions.find(candidate=>candidate.id===id);
              if (!item) throw Error('部分物品已不可借，请重新选择。');
              if (item.clubId!==selectedAsset.clubId) throw Error('同一借用单的物品必须来自同一社团。');
              return {asset:item.id,name:item.name};
            });
          }
        }
        if(type==='receipt'){draft.fullOrder=true;draft.receiptLines=lines;}
        if (type==='sale') {
          const saleTime=dateTime(values.get('出售时间'));
          if (!saleTime) throw Error('请填写有效的出售时间。');
          const price=Number(values.get('售价（元）'));if(!Number.isFinite(price)||price<=0)throw Error('请填写大于 0 的售价。');
          draft.salePrice=price;draft.status='已出售';draft.saleAtIso=saleTime.toISOString();
        }
        if (reportForm) {
          if (repairRequest) {
            if (!values.get('故障描述').trim()) throw Error('请填写故障描述。');
            draft.type='damage';
            draft.repairRequest=true;
            rows.push(['问题类型','损坏']);
          }
          draft.reporterClub=club;
          draft.status=values.get('问题类型')==='丢失'?'已丢失':'已报损待确认';
          draft.club=selectedAsset.club;
          if (draft.status==='已丢失' && (hasOpenLoan(asset) || ['已发放','待归还验收'].includes(selectedAsset.status))) {
            throw Error('物品正在借用，请由借用人申报归还，再由物资负责人验收确认丢失。');
          }
          if (!repairRequest) {
            const loan=findLoanLine(records,asset,line=>line.type==='borrow' && ['已发放','待归还验收'].includes(line.status));
            if (loan) { draft.loanId=loan.id;rows.push(['关联借用单',loan.id]); }
          }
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
        const [stock]=await Promise.all([
          loanForm ? fetchLoanOptions(submittedType,{scope:submittedScope,...(submittedType==='borrow'
            ? {assets:selectedLoanAssets.join(',')} : {asset:selectedLoanAssets[0]})}) : null,
          documentsLoaded ? null : reloadDocuments(),
        ]);
        if (!editor.isConnected || (loanForm && (submittedType!==loanType || submittedScope!==requireLoanScope() ||
            selectedLoanAssets.join(',')!==loanSelection.map(item=>item.id).join(','))) ||
            ((loanForm || reportForm) && activeInputs.some(([key,,input])=>values.get(key)!==input.value))) return;
        if (stock) verifiedLoanStock=stockItems(stock);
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
          submit:(card,submission)=>withLatestRecords(async()=>{
            if (!card.isConnected) return;
            if (!submission.request) {
              if(databaseInventory && submittedType==='receipt')await loadFormStock();
              const {draft:record,report}=prepareRecord(true);
              if (record.loanId!==draft.loanId) throw Error('关联借用单已更新，请重新核对单据信息。');
              const idPrefix=record.direct?(submittedType==='borrow'?'LO':'IO'):fields[submittedType][1];
              let stamp=Date.now();
              do { record.id=idPrefix+'-'+(stamp++).toString(36).toUpperCase(); }
              while (records.some(existing=>existing.id===record.id));
              record.date=new Date().toLocaleString('zh-CN');
              record.images=images;
              if (imageNames.length) record.imageNames=imageNames;
              if (submittedType==='sale') record.rows.unshift(['出售编号',record.id]);
              if (submittedType==='receipt') record.rows.push(['新建资产编号',record.stock.map(i=>i.id).join('、')]);
              if (report) report.status='维修中';
              submission.document=record;
              records.push(record);
            }
            await save(submission);
            showUpdatedRecord(submission.document);
          },submission)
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
        if (['image','stock','loan-return','purchase-date'].includes(kind)) continue;
        const value=rowValue(source,key) || '';
        if (input.tagName==='SELECT' && ![...input.options].some(option=>option.value===value)) continue;
        input.value=value;input.dispatchEvent(new Event('change'));
      }
    }
    displayCard(editor);
    void startLoanStock?.();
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
  let refreshingDatabaseView=false;
  const startupCatalogScope=catalogPage && catalogFirstPage(pageParams);
  const cachedCatalog=startupCatalogScope && cachedInventoryPage(startupCatalogScope);
  if (cachedCatalog) setCatalog(cachedCatalog);
  renderRecords();
  renderToolbar();
  const requestedDocument=pageParams.get('document');
  if(requestedDocument) {
    void initialDocuments.then(()=>{
      const record=records.find(r=>r.id===requestedDocument && categories[page.dataset.page]?.includes(r.type) && canViewRecord(r));
      if (record) {
        if (purchasePage) renderRecords(record.type);
        showRecord(record);
      }
    },error=>notify(error.message));
  }
  function openInitialForm() {
    if (initialLoanForm || (menuTypes().includes(initialAction) &&
        (initialAction!=='reimburse' || availableReimbursementOrders().length))) {
      void open(initialAction);
    } else if (initialAction==='reimburse') {
      recordList.append(create('div','alert alert-info','目前没有可提交报销的采购单。'));
    }
  }
  if (catalogPage || initialLoanForm || cachedRecords) {
    refreshingDatabaseView=true;
    const updated=initialDocuments.then(()=>{
      renderRecords();renderToolbar();refreshSaleForm();
    },error=>{
      if (!catalogPage) notify(error.message);
    });
    const tasks=[updated];
    if (catalogPage) tasks.push(loadDatabaseInventory(initialDocuments));
    void Promise.all(tasks).catch(error=>console.error('Workspace refresh:',error))
      .finally(()=>{refreshingDatabaseView=false;});
  }
  if (dashboardPage) {
    void loadDashboardAvailability();
    void loadFormStock().then(()=>renderNotifications(),()=>{});
  }
  if (initialLoanForm || (initialAction && fields[initialAction])) {
    // The form creates its choices once. Wait for freshly approved applications and order balances.
    const needsFreshDocuments=initialAction==='receipt' || initialAction==='reimburse' ||
      (initialAction==='purchase' && role!=='leader');
    if (needsFreshDocuments) {
      void initialDocuments.then(openInitialForm,()=>{});
    } else {
      openInitialForm();
    }
  }
  if (['requests','dashboard'].includes(page.dataset.page)) setTimeout(()=>preloadInventory('own'),250);
  if (page.dataset.page==='asset-service' && ['leader','inventory'].includes(role)) setTimeout(preloadOwnStock,250);
  async function refreshDatabaseView() {
    if(refreshingDatabaseView || workflowBusy || dismissActionReview || document.hidden || document.querySelector('#club-record-form,#club-loan-picker,#club-record-review'))return;
    refreshingDatabaseView=true;
    const openedCard=recordPanel.querySelector('#printable-record');
    try {
      const hadDocuments=documentsLoaded;
      const old=JSON.stringify(serverSnapshot);await reloadDocuments();
      if(!hadDocuments || old!==JSON.stringify(serverSnapshot)) {
        renderRecords();renderToolbar();refreshSaleForm();
        if (openedCard?.isConnected && !dismissActionReview && !workflowBusy) {
          const opened=records.find(record=>record.id===openedCard.dataset.recordId);
          if (opened && (opened.type!=='reimburse' || String(opened._revision??'')!==openedCard.dataset.revision ||
            recordStatus(opened)!==openedCard.dataset.status)) showRecord(opened);
        }
        if(catalogPage)await loadDatabaseInventory();
        if(dashboardPage) void loadFormStock().then(()=>renderNotifications(),()=>{});
      }else if(catalogPage && inventoryError) await loadDatabaseInventory();
      else renderNotifications();
      if(dashboardPage) await loadDashboardAvailability();
    }catch(error){console.error('Database refresh:',error);}
    finally {refreshingDatabaseView=false;}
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
