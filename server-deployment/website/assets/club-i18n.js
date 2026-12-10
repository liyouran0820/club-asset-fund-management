(() => {
  const words={
    '报修与报损':'Repair and Damage Reports','新建报修':'Request Repair',
    '待确认':'Awaiting Confirmation','返回修改':'Back to Edit','请检查此字段：':'Check this field: ','请填写：':'Enter: ',
    '关联借用单已更新，请重新核对单据信息。':'The related loan has changed. Review the document details again.',
    '核对单据信息':'Review Document Details','确认提交':'Confirm Submission','撤回申请':'Withdraw Application','确认撤回':'Confirm Withdrawal','已撤回':'Withdrawn','撤回人':'Withdrawn By','撤回时间':'Withdrawal Time','撤回原因（可选）':'Withdrawal Reason (Optional)','撤回原因':'Withdrawal Reason','撤回后将停止审批，原单据会保留。':'Withdrawal closes this request and keeps the original document in your history.','重新申请':'Apply Again','单据状态已更新，本次操作未执行。':'This document has changed. Your action was not applied.',
    '目前没有可提交报销的采购单。':'No purchase orders are available for reimbursement.','该采购单已有报销单，或已不可用。':'This purchase order already has a reimbursement request or is no longer available.','本次单据未保存，请检查浏览器存储后重试。':'The document was not saved. Check browser storage and try again.','请选择有效的采购明细。':'Select a valid purchase item.','将沿用原发票附件，也可选择新图片替换。':'The original invoices will be reused unless you select replacement images.','附件数量':'Number of Attachments','确认生成借领单':'Confirm Loan or Supply Order','确认报损信息':'Confirm Damage or Loss Details','确认维修结果':'Confirm Repair Result',
    '借用申请单':'Borrowing Application','耗材领用申请单':'Supply Application','采购申请单':'Purchase Application','采购单':'Purchase Order','入库单':'Receiving Note','报销单':'Reimbursement Request','维修工单':'Repair Order','出售记录':'Sale Records','经费流水':'Fund Transactions','借用单':'Loan Order','领用单':'Supply Order',
    '资产编号':'Asset ID','用途':'Purpose','计划归还时间':'Planned Return Time','拟采购内容':'Requested Items','预计金额':'Estimated Amount','采购日期':'Purchase Date','采购单号':'Purchase Order No.','采购明细':'Purchase Item','入库位置':'Storage Location','实收数量':'Received Quantity','申请金额':'Claim Amount','发票号码':'Invoice No.','发票图片':'Invoice Images','问题类型':'Issue Type','损坏或丢失说明':'Damage or Loss Description','关联报损记录':'Related Damage Report','故障描述':'Fault Description','处理说明':'Handling Notes','出售日期':'Sale Date','买方备注':'Buyer Notes','方向':'Direction','收支类别':'Transaction Category','实际收付金额':'Actual Amount','摘要':'Summary',
    '新建借用':'New Borrowing Application','新建领用':'New Supply Application','新建采购申请':'New Purchase Application','实际采购登记':'Record Actual Purchase','新建入库':'Record Receiving','新建报销':'New Reimbursement','新建报损':'New Damage Report','转维修':'Send for Repair','登记出售':'Record Sale','登记收支':'Record Transaction',
    '待发放':'Awaiting Handover','丢失':'Lost','已丢失':'Lost','已确认报损':'Damage Confirmed','已损坏':'Damaged','待处理':'Pending','已报损待确认':'Damage Reported - Awaiting Review','待审批':'Awaiting Approval','已驳回':'Rejected','已通过':'Approved','关联借用单':'Related Loan Order','已修复':'Repaired','已归还':'Returned','已发放':'Issued','待归还验收':'Awaiting Return Inspection','已领用':'Collected','维修中':'Under Repair','可领用':'Available for Collection','可借':'Available for Loan','已报损':'Written Off','已出售':'Sold',
    '摄影社':'Photography Club','桌游社':'Board Game Club','方晴':'Fang Qing','林悦':'Lin Yue','陈安':'Chen An','周宁':'Zhou Ning','许航':'Xu Hang',
    '折叠展架':'Folding Display Stand','非消耗品':'Non-consumable','活动室 A 柜':'Activity Room, Cabinet A','相机三脚架':'Camera Tripod','A4 打印纸（1 包）':'A4 Paper (1 Pack)','消耗品':'Consumable','储物室 B 柜':'Storage Room, Cabinet B','桌游计分板':'Board Game Scoreboard','活动室 C 柜':'Activity Room, Cabinet C','白板笔（1 盒）':'Whiteboard Markers (1 Box)','折叠棋盘':'Folding Game Board','桌游社活动室':'Board Game Club Room','记分纸（1 包）':'Score Sheets (1 Pack)',
    '验收补充说明':'Additional Inspection Notes','请选择':'Please select','实物库存':'Inventory Units','本社团':'My Club','跨社团借用':'Cross-club Borrowing','损坏与丢失档案':'Damaged and Lost Assets','暂无库存。物资负责人登记入库后，物品会出现在这里。':'No inventory yet. Items will appear after receiving.','可用':'Available','不可用':'Unavailable',
    '本社团可借物品':'Available Equipment','本社团可领耗材':'Available Supplies','提交报销':'Submit Reimbursement','直接借用':'Direct Borrowing','直接领用':'Direct Collection','收入':'Income','支出':'Expense','借领申请单':'Borrowing and Supply Applications','我的直接借领单':'My Direct Orders','本地演示单据':'Documents','未记录':'Not Recorded','本次状态未保存到浏览器。':'The change could not be saved in this browser.','实际归还时间':'Actual Return Time','采购数量':'Purchase Quantity','单价':'Unit Price','消耗属性':'Consumption Type','小计':'Subtotal','物品名称':'Item Name','关联申请单':'Related Application','采购物品':'Purchased Items','采购单总额':'Purchase Order Total',
    '申请社团':'Requesting Club','发放社团':'Issuing Club','出借社团':'Lending Club','通过':'Approve','驳回':'Reject','确认发放':'Confirm Handover','直接归还':'Return Item','申请归还':'Request Return','归还并报修':'Return and Report Damage','已归还 · 损坏':'Returned - Damaged','登记丢失':'Report Loss','确认完好归还':'Confirm Good Return','登记归还损坏':'Report Damage at Return','归还验收人':'Return Inspector',
    '无法读取最新单据，请刷新页面后重试。':'Cannot read the latest document. Refresh and try again.','未找到这张单据，请刷新后重新打开。':'Document not found. Refresh and open it again.','无法发放':'Cannot issue item','）当前状态为“':') has status "','未找到这件实物。':'Inventory unit not found.','占用单据':'Conflicting Orders','请先处理相关记录，再确认发放。':'Resolve the related records before issuing this item.','损坏':'Damaged','请填写确认损坏原因':'Enter the reason this item cannot be repaired.','请填写':'Please enter ','情况':' details',
    '发放或状态变更未保存：浏览器存储空间不足或不可用，请处理后重试。':'The change was not saved. Browser storage is full or unavailable. Please resolve this and try again.','报损状态':'Damage Report Status','查看维修工单':'View Repair Order','损坏不可维修':'Damaged Beyond Repair','这件物品还有未结借用，请先登记归还或丢失。':'This item has an open loan. Record its return or loss first.','确认原因':'Confirmation Reason','确认人':'Confirmed By','确认时间':'Confirmation Time','维修状态':'Repair Status','维修价格':'Repair Cost','待登记':'Not Recorded Yet','维修结果':'Repair Result','维修价格（元）':'Repair Cost (CNY)',
    '填写实际已支付的维修费用，提交后自动生成支出流水；免费维修填 0。':'Enter the actual repair expense paid. A linked expense transaction will be created. Enter 0 for free repairs.','完成维修':'Complete Repair','登记维修失败':'Record Failed Repair','请填写维修结果及有效金额，金额最多保留两位小数。':'Enter a repair result and a valid amount with up to two decimal places.','维修工单已更新，请重新打开。':'This repair order has changed. Open it again.','无法核对损坏记录，丢失物品不能维修。':'Cannot verify the damage report. Lost items cannot be repaired.','维修失败':'Repair Failed','完成时间':'Completion Time','关联维修工单':'Related Repair Order','维修支出':'Repair Expense','物品维修':'Item Repair','该工单已有维修支出，不能重复入账，请先核对原流水。':'This repair already has an expense transaction. Check it before proceeding.',
    '审核状态':'Approval Status','通过采购申请':'Approve Purchase Application','驳回采购申请':'Reject Purchase Application','报销状态':'Reimbursement Status','待审核':'Awaiting Review','已付款':'Paid','报销金额超过采购单总额，或无法核对采购单，不能审核或付款。':'The claim exceeds the purchase total or the purchase order cannot be verified. Approval and payment are unavailable.','待付款':'Awaiting Payment','确认实际付款并记账':'Confirm Payment and Record Expense','审核通过':'Approve Reimbursement','确认已实际付款？这会生成一笔演示支出。':'Confirm that payment has been made? An expense transaction will be created.','采购报销':'Purchase Reimbursement','报销来源':'Related Reimbursement','附送发票':'Invoice Attachment','下载单据':'Download Document','单据下载失败，请确认发票图片可以正常显示后重试。':'Document download failed. Check that invoice images load correctly and try again.',
    '关闭新建窗口':'Close Form','静态演示':'Demo','关联单号':'Related Document','已通过的本人采购申请':'My Approved Purchase Application','数量':'Quantity','实际单价（元）':'Actual Unit Price (CNY)','添加明细':'Add Item','生成':'Create ',
    '该物品不可报损，或已有待处理报损记录。':'This item is unavailable for reporting or already has an unresolved report.','请选择本社团待处理的损坏记录。':'Select a pending damage report from this club.','该物品尚未归还，请先办理归还。':'This item has not been returned. Record its return first.','所选物品不可办理该申请。':'The selected item is unavailable for this request.','这张申请已生成采购单。':'A purchase order already exists for this application.','采购总额':'Purchase Total','这条明细累计入库数量超过采购数量。':'The cumulative received quantity exceeds the purchased quantity.','超出演示资产编号容量。':'The demo asset ID capacity has been reached.','新建资产编号':'New Asset IDs','该采购单已有报销单。':'This purchase order already has a reimbursement request.','发票请上传 PNG、JPEG 或 WebP 图片，每张不超过 1 MB。':'Upload PNG, JPEG, or WebP invoice images, up to 1 MB each.','无法读取发票图片。':'Cannot read the invoice image.','申请金额不得超过采购单总额。':'The claim amount must not exceed the purchase order total.','此浏览器无法保存本地记录。可查看或打印本次单据；换角色后不会共享。':'This browser cannot save the document locally. It will not be shared between roles.','新建操作':'Create Documents','需要本人已获批且尚未登记的采购申请。':'You need your own approved application that has not yet been registered.','需要本人已获批且尚未登记的采购申请':'Your own approved, unregistered purchase application is required','前往借领':'Go to Borrowing and Supplies','目前没有本人经办的采购单。登记实际采购后可以提交报销。':'You have no purchase orders yet. Record an actual purchase before requesting reimbursement.',
    '借领':'Borrowing and Supplies','借领单':'Loan and Supply Orders','状态':'Status','普通成员':'Member','社长':'President','物资负责人':'Asset Manager','财务负责人':'Finance Officer','欢迎回来，':'Welcome back, ','物品目录':'Inventory','物品详情':'Item Details','返回物品目录':'Back to Inventory','查看物品目录':'Browse Inventory','当前余额':'Current Balance','累计收入':'Total Income','累计支出':'Total Expenses','采购':'Purchasing','报销':'Reimbursements','报损记录':'Damage Reports','报损及处理':'Damage Reports and Handling','采购与入库':'Purchasing and Receiving','报销与付款':'Reimbursements and Payments',
    '业务来源供财务核对。资产操作由对应岗位办理。':'Source documents are available for financial review. Asset operations are handled by authorized roles.',
    '以下为五笔款项全部入账后的快照。':'View this club’s actual income, expenses, and balance.',
    '查看本社团的实际收支和余额。':'View this club’s actual income, expenses, and balance.',
    '姓名':'Name','学生账号':'Student Account','邮箱':'Email','确认密码':'Confirm Password','注册账号':'Create Account',
    '我的单据只读。审批、发放和验收由有权限的成员办理。':'View your documents here. Approval, handover, and inspection are handled by authorized members.',
    '摄影社经费':'Photography Club Funds','查看注册完成后的登录页':'Go to Sign In','此演示不会创建真实账号。':'This demo does not create a real account.',
    '请先选择人物，再进入该人物所属社团。':'Select an account, then open one of its clubs.',
    '财务查看经办人提交的发票，按实际付款入账。':'Finance reviews submitted invoices and records expenses after payment.',
    '返回登录入口':'Back to Sign In','选择演示身份':'Choose a Demo Account',
    '采购明细供财务核对。':'Purchase items are available for financial review.',
    '采购经办人可以准备发票，付款由财务办理。':'The purchaser submits invoices; finance handles payment.',
    '业务导航':'Business Navigation','本次新建单据':'Documents','采购审批':'Purchase Approval',
    '退出登录':'Sign out','查看全部':'View All','单据编号':'Document No.','提交人':'Created By','创建时间':'Created','查看单据':'View Document','暂无单据':'No documents yet','已登记':'Recorded','单据':'Documents','暂无物品':'No inventory items',
    '快捷操作':'Quick Actions','待审批借领':'Borrowing Approvals','待审批采购':'Purchase Approvals','待确认报损':'Reports Awaiting Review','待审核报销':'Reimbursements to Review','待付款报销':'Awaiting Payment','本月支出':'Expenses This Month','我的待审批申请':'My Pending Applications','借用中物品':'Items on Loan','待办事项':'To Do','最近单据':'Recent Documents','暂无待办事项':"You’re all caught up",'单据类型':'Document Type','单据内容':'Document Details','发票附件':'Invoice Attachments','采购信息':'Purchase Information','采购明细列表':'Purchase Items','明细数量':'Item Lines','删除明细':'Remove Item','取消':'Cancel','请检查采购明细的名称、数量和单价。':'Check the item names, quantities, and unit prices.',
    '出售编号':'Sale Record No.','出售时间':'Sale Time','可选':'Optional','暂无可出售物品':'No items available for sale','该物品当前不可出售，请重新选择可用物品。':'This item is no longer available for sale. Select another available item.','请填写有效的出售时间。':'Enter a valid sale time.',
    '物品筛选':'Inventory Filters','搜索物品':'Search Items','名称或资产编号':'Item name or asset ID','全部类型':'All Types','全部状态':'All Statuses','筛选':'Filter','重置':'Reset','没有符合条件的物品':'No matching items',
    '审批申请':'Review Application','归还验收':'Inspect Return','处理报损':'Review Damage Report','登记维修结果':'Record Repair Result','审核报销':'Review Reimbursement','确认付款':'Confirm Payment',
    '申请已通过':'Your application was approved','申请已驳回':'Your application was rejected','物品已发放':'Your item has been issued','耗材已领用':'Your supplies have been issued','归还验收已完成':'Return inspection completed',
    '采购申请已通过':'Your purchase application was approved','采购申请已驳回':'Your purchase application was rejected','报销审核已通过':'Your reimbursement was approved','报销款已支付':'Your reimbursement has been paid','报销申请已退回':'Your reimbursement was returned',
    '报损记录待确认':'Your damage report is awaiting review','报损物品已转维修':'Your reported item has been sent for repair','报损物品已修复':'Your reported item has been repaired','报损物品确认不可维修':'Your reported item cannot be repaired','物品已登记丢失':'Your item has been recorded as lost',
    '你有 ':'You have ',' 条待办事项':' to-do items','逾期未归还':'Overdue Returns','单据状态消息':'Document Updates','有新提醒':'New notifications','借用人':'Borrower'
  };
  Object.assign(words,{
  "跨社团借领": "Cross-club Borrowing and Supplies",
  "报废档案": "Written-off Assets",
  "售价（元）": "Sale Price (CNY)",
  "驳回报销": "Reject Reimbursement",
  "驳回理由": "Rejection Reason",
  "添加发票": "Add Invoice",
  "发票明细": "Invoice Details",
  "开票日期": "Invoice Date",
  "发票金额": "Invoice Amount",
  "删除此发票": "Remove Invoice",
  "核对报销单": "Review Reimbursement",
  "保留原图片，也可选择新图片替换。": "Keep the original image or select a replacement.",
  "原发票图片": "Original Invoice Image",
  "该历史附件无法预览": "This historical attachment cannot be previewed.",
  "每张发票都需要对应图片。": "Each invoice requires a matching image.",
  "同一报销单不能重复填写相同发票号码。": "Invoice numbers must be unique within a reimbursement.",
  "发票合计金额不能超过采购单总额。": "The invoice total must not exceed the purchase order total.",
  "申请金额按发票明细自动合计，不能超过采购单总额。每张发票填写真实号码、开票日期和金额，并上传对应图片。最多 10 张，每张图片不超过 1 MB，总计不超过 8 MB。": "The claim is calculated from invoice amounts and must not exceed the purchase order total. Enter each invoice number, date and amount, and attach its image. Up to 10 invoices; 1 MB per image and 8 MB in total.",
  "本社物资免审批；跨社团物资由所属社团社长审批后发放。": "Requests for your own club bypass approval. Cross-club requests require approval by the owning club president before handover.",
  "全选待入库采购单": "Select All Purchase Orders Awaiting Receipt",
  "核对入库单": "Review Stock Receipts",
  "勾选需要入库的采购单。每个采购单按剩余明细整单入库，并分别生成一张入库单。": "Select purchase orders to receive. Each order receives all outstanding items and generates a separate stock receipt.",
  "请至少勾选一个采购单。": "Select at least one purchase order.",
  "每次最多入库 50 个采购单。": "Receive up to 50 purchase orders at a time.",
  "请填写入库位置。": "Enter a storage location.",
  "将分别生成 ": "Separate receipts to create: ",
  " 张入库单。": " stock receipts.",
  "确认入库（": "Confirm Receipt (",
  " 张）": " orders)",
  "入库成功，已分别生成 ": "Stock received. Separate receipts created: ",
  "归还并报损": "Return and Report Damage"
});
  Object.assign(words,{'全选待入库明细':'Select All Outstanding Items','请至少勾选一条入库明细。':'Select at least one item to receive.','所选明细已更新，请返回重新选择。':'The selected items have changed. Go back and select them again.','计划归还时间必须晚于当前时间。':'The planned return must be in the future.','上一页':'Previous','下一页':'Next','页码':'Page','跳转':'Go'});
  Object.assign(words,{'选择范围':'Scope','请先选择范围并筛选物品':'Select a scope and filter first','请先选择本社团借用或跨社团借用。':'Select My Club or Cross-club first.','请先选择本社团领用或跨社团领用。':'Select My Club or Cross-club first.','请输入物品名称或资产编号后再筛选。':'Enter an item name or asset ID, then filter.','正在查找…':'Searching…','没有匹配的可用物品，请更换关键词。':'No matching available items. Try another keyword.','匹配较多，请继续输入关键词缩小范围。':'Many matches. Keep typing to narrow the list.','已找到匹配物品。':'Matching items found.','条件已改变，请重新筛选。':'The filter changed. Search again.','已选中这件物品。':'Item selected.','这件物品当前不可借用，请重新筛选。':'This item cannot be borrowed right now. Search again.','这件物品当前不可领用，请重新筛选。':'This item cannot be collected right now. Search again.','请先选择范围并输入物品名称或资产编号，再点击筛选。':'Select a scope, enter an item name or asset ID, then filter.','请选择本社团或跨社团':'Choose My Club or Cross-club','本社团借用':'Borrow from My Club','本社团领用':'Collect from My Club','跨社团领用':'Collect from Cross-club','筛选物品':'Filter Items','请先选择范围':'Select a scope first','请选择物品':'Select an item','该范围内没有可用物品':'No available items in this scope'});
  Object.assign(words,{'新建借领':'New Loan or Supply Request','申请类型':'Request Type','借用':'Borrow','领用':'Collect Supplies','跨社团':'Cross-club','请选择借用或领用。':'Select borrowing or supply collection.'});
  Object.assign(words,{
    '借用明细':'Loan Items','领用明细':'Supply Items','添加物品':'Add Item','移除':'Remove','已选择':'Selected',
    '部分归还':'Partially Returned','归还已处理':'Return Processed',
    '部分物品已不可用，请重新选择。':'Some items are no longer available. Choose them again.',
    '同一张单据的物品必须来自同一社团。':'All items on a request must belong to the same club.',
    '请选择 1 至 50 件不同物品。':'Select 1 to 50 different items.'
  });
  let language='en';let entries=[],tokens;
  const originals=new WeakMap(),rendered=new WeakMap(),attrOriginals=new WeakMap(),attrRendered=new WeakMap();
  const rebuild=()=>{entries=Object.entries(words).sort((a,b)=>b[0].length-a[0].length);tokens=new RegExp(entries.map(([key])=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');};rebuild();
  function text(value) {
    const source=String(value);const trimmed=source.trim();
    const initials={'方':'F','林':'L','陈':'C','周':'Z','许':'X'};
    if(Object.hasOwn(initials,trimmed))return source.replace(trimmed,initials[trimmed]);
    if(Object.hasOwn(words,trimmed)) return source.replace(trimmed,words[trimmed]);
    let result=source;
    // Match source text once so English replacements are never translated again.
    result=result.replace(tokens,key=>words[key]);
    return result.replace(/(\d{4}) 年 (\d{2}) 月 (\d{2}) 日/g,'$1-$2-$3').replace(/：/g,': ').replace(/[“”]/g,'"');
  }
  function translateTree(root,target=language,detached=false) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
    while((node=walker.nextNode())) {
      if(!node.parentElement || node.parentElement.closest('script,style,svg,textarea,[data-i18n-ignore]')) continue;
      let original=originals.get(node);
      if(original===undefined || (rendered.has(node) && node.data!==rendered.get(node))) {original=node.data;originals.set(node,original);}
      const value=target==='en'?text(original):original;
      if(node.data!==value) node.data=value;
      if(!detached) rendered.set(node,value);
    }
    for(const el of [root,...root.querySelectorAll?.('[title],[aria-label],[placeholder],[alt]') || []]) {
      if(!el.getAttribute || el.closest?.('[data-i18n-ignore]')) continue;
      const source=attrOriginals.get(el)||{},last=attrRendered.get(el)||{};
      for(const key of ['title','aria-label','placeholder','alt']) if(el.hasAttribute(key)) {
        const current=el.getAttribute(key);
        if(source[key]===undefined || (last[key]!==undefined && current!==last[key])) source[key]=current;
        const value=target==='en'?text(source[key]):source[key];if(current!==value)el.setAttribute(key,value);last[key]=value;
      }
      attrOriginals.set(el,source);attrRendered.set(el,last);
    }
  }
  const observer=new MutationObserver(()=>{observer.disconnect();translateTree(document.documentElement);observe();});
  const observe=()=>observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder','alt']});
  window.clubI18n={text,translateTree,register(extra){for(const [key,value] of Object.entries(extra)) if(!Object.hasOwn(words,key))words[key]=value;rebuild();},setLanguage(value){language=value;observer.disconnect();translateTree(document.documentElement);observe();},get language(){return language;}};
})();
