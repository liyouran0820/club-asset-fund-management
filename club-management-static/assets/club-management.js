(() => {
  const page = document.querySelector('[data-management]');
  if (!page) return;

  const app = new URL('../', document.currentScript.src);
  const content = page.querySelector('[data-management-content]');
  const error = page.querySelector('[data-management-error]');
  const roles = {
    member: '普通成员', leader: '社长', inventory: '物资负责人', finance: '财务负责人',
  };
  const labels = {
    club_id: '社团编号', club_name: '社团名称', asset_id: '资产编号', user_id: '用户编号',
    full_name: '姓名', email: '注册邮箱', role: '角色', status: '状态', summary: '摘要',
    amount: '金额', purpose: '用途', estimated_amount: '预计金额', requested_amount: '申请金额',
    purchase_request_id: '采购申请编号', proposed_items: '拟采购内容', requested_at: '申请时间',
    loan_request_id: '借领申请编号', request_type: '申请类型', approval_status: '审批状态',
    planned_return_at: '计划归还时间', storage_location: '存放位置', invoice_id: '发票编号',
    invoice_number: '发票号码', item_name: '物品名称', item_type_id: '品目编号',
    requester_member_id: '申请成员编号', lending_club_id: '出借社团编号',
  };
  const statusLabels = {
    available:'可借', available_for_issue:'可领用', on_loan:'借用中', issued:'已发放',
    pending:'待处理', approved:'已通过', rejected:'已驳回', pending_review:'待审核',
    pending_payment:'待付款', paid:'已付款', under_repair:'维修中', sold:'已出售',
    returned_for_revision:'已退回', written_off:'已报损', repaired:'已修复', loan:'借用', issue:'领用',
  };

  function displayValue(key, value) {
    if (['request_type','status','approval_status'].includes(key)) return statusLabels[value] || value;
    return value;
  }

  let session;
  async function request(action, params = {}, payload) {
    const url = new URL('api/management.php', app);
    url.search = new URLSearchParams({action, ...params});
    const options = {cache:'no-store'};
    if (payload !== undefined) {
      options.method = 'POST';
      options.headers = {'Content-Type':'application/json', 'X-CSRF-Token':session.csrf};
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '操作失败，请重试。');
    return data;
  }

  function el(tag, options = {}) {
    const node = document.createElement(tag);
    if (options.className) node.className = options.className;
    if (options.text !== undefined) node.textContent = options.text;
    return node;
  }

  function button(text, handler, style='btn-outline-primary') {
    const control = el('button', {className:'btn '+style, text});
    control.type = 'button';
    if (handler) control.addEventListener('click', handler);
    return control;
  }

  function link(text, path, style='btn-outline-primary') {
    const anchor = el('a', {className:'btn '+style, text});
    anchor.href = new URL(path, app);
    return anchor;
  }

  function feedback(node, message, success = false) {
    node.textContent = message;
    node.className = 'mt-3 mb-0 alert '+(success?'alert-success':'alert-danger');
    node.hidden = !message;
  }

  function card(title) {
    const section = el('section', {className:'card mb-4'});
    const header = el('div', {className:'card-header'});
    header.append(el('h2', {className:'card-title', text:title}));
    const body = el('div', {className:'card-body'});
    section.append(header, body);
    return {section, body};
  }

  function field(name, label, options = {}) {
    const wrapper = el('label', {className:'form-label d-block mb-3', text:label});
    const input = el(options.choices?'select':options.multiline?'textarea':'input', {
      className:options.choices?'form-select mt-1':'form-control mt-1',
    });
    input.name = name;
    input.required = options.required ?? true;
    if (options.choices) {
      for (const [value, text] of options.choices) input.add(new Option(text, value));
    } else if (!options.multiline) input.type = options.type || 'text';
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.maxLength) input.maxLength = options.maxLength;
    if (options.pattern) input.pattern = options.pattern;
    if (options.value !== undefined) input.value = options.value;
    if (options.multiline) input.rows = 2;
    wrapper.append(input);
    return {wrapper, input, label};
  }

  function formFor(fields, label, submit, {review=false} = {}) {
    const form = el('form');
    form.noValidate = true;
    fields.forEach(({wrapper})=>form.append(wrapper));
    const send = button(label, null, 'btn-primary');
    send.type = 'submit';
    const notice = el('p', {className:'alert alert-danger mt-3 mb-0'});
    notice.setAttribute('role', 'status');
    notice.hidden = true;
    form.append(send, notice);

    async function submitValues(data, chosenButton, status) {
      chosenButton.disabled = true;
      feedback(status, '');
      try {
        await submit(data);
        feedback(status, '操作成功。', true);
        form.reset();
        if (status !== notice) {
          reviewPanel.remove();
          form.hidden = false;
          feedback(notice, '已提交。', true);
        }
      } catch (failure) {
        feedback(status, failure.message);
      } finally {
        chosenButton.disabled = false;
      }
    }

    let reviewPanel;
    form.addEventListener('submit', event=>{
      event.preventDefault();
      feedback(notice, '');
      const invalid = fields.find(({input})=>input.willValidate && !input.validity.valid);
      if (invalid) {
        feedback(notice, '请检查：'+invalid.label);
        invalid.input.focus();
        return;
      }
      const data = Object.fromEntries(new FormData(form));
      if (!review) {
        void submitValues(data, send, notice);
        return;
      }
      reviewPanel = el('div');
      const heading = el('h3', {className:'h4', text:'核对单据信息'});
      const details = el('dl', {className:'row'});
      for (const {input,label:fieldLabel} of fields) {
        if (input.disabled || !input.value) continue;
        details.append(
          el('dt', {className:'col-sm-4', text:fieldLabel}),
          el('dd', {className:'col-sm-8 text-break', text:input.selectedOptions?.[0]?.text || input.value})
        );
      }
      const status = el('p');
      status.setAttribute('role', 'status');
      status.hidden = true;
      const back = button('返回修改', ()=>{
        reviewPanel.remove();
        form.hidden = false;
        send.focus();
      }, 'btn-outline-secondary');
      const confirm = button('确认提交', async()=>{
        back.disabled = true;
        try { await submitValues(data, confirm, status); }
        finally { back.disabled = false; }
      }, 'btn-primary');
      const buttons = el('div', {className:'btn-list justify-content-end'});
      buttons.append(back, confirm);
      reviewPanel.append(heading, details, status, buttons);
      form.hidden = true;
      form.after(reviewPanel);
      heading.tabIndex = -1;
      heading.focus();
    });
    return form;
  }

  function table(headers, rows) {
    if (!rows.length) return el('p', {className:'text-secondary mb-0', text:'暂无记录。'});
    const wrap = el('div', {className:'table-responsive'});
    const grid = el('table', {className:'table table-vcenter mb-0'});
    const head = el('thead');
    const heading = el('tr');
    headers.forEach(text=>heading.append(el('th',{text})));
    head.append(heading);
    const body = el('tbody');
    for (const row of rows) {
      const tr = el('tr');
      for (const cell of row) {
        const td = el('td', {className:'text-break'});
        if (cell instanceof Node) td.append(cell);
        else td.textContent = cell ?? '—';
        tr.append(td);
      }
      body.append(tr);
    }
    grid.append(head, body);
    wrap.append(grid);
    return wrap;
  }

  function paged(host, fetchPage, render) {
    let current = 0;
    let generation = 0;
    const entries = el('div');
    const pager = el('div', {className:'btn-list justify-content-end mt-3'});
    const previous = button('上一页', ()=>load(current-25), 'btn-outline-secondary');
    const next = button('下一页', ()=>load(current+25), 'btn-outline-secondary');
    const status = el('p');
    status.setAttribute('role', 'status');
    status.hidden = true;
    pager.append(previous,next);
    host.append(entries, status, pager);
    async function load(offset = 0) {
      const id = ++generation;
      previous.disabled = next.disabled = true;
      entries.replaceChildren();
      feedback(status, '');
      try {
        const data = await fetchPage(offset);
        if (generation !== id) return;
        current = offset;
        entries.replaceChildren(render(data.rows));
        previous.disabled = offset === 0;
        next.disabled = !data.more;
        pager.hidden = offset === 0 && !data.more;
      } catch (failure) {
        if (generation === id) {
          feedback(status, failure.message);
          previous.disabled = current === 0;
        }
      }
    }
    return load;
  }

  function recordsPanel(datasets, club) {
    const {section, body} = card('业务记录');
    if (!datasets.length) {
      body.append(el('p', {className:'text-secondary mb-0', text:'当前数据库没有可查看的业务表。'}));
      return {section};
    }
    const {wrapper, input} = field('dataset', '记录类型', {
      choices:datasets.map(dataset=>[dataset.key,dataset.label]),
    });
    if (datasets.some(dataset=>dataset.key === 'club_inventory_units') && club) {
      input.value = 'club_inventory_units';
    }
    const rows = el('div');
    const detail = el('div', {className:'border-top mt-4 pt-3'});
    detail.hidden = true;
    body.append(wrapper,rows,detail);
    function showRecord(record) {
      const heading = el('h3', {className:'h4', text:'记录明细'});
      const values = el('dl', {className:'row mb-0'});
      for (const [key, value] of Object.entries(record)) {
        values.append(
          el('dt',{className:'col-sm-4',text:labels[key] || key}),
          el('dd',{className:'col-sm-8 text-break',text:displayValue(key,value) ?? '—'})
        );
      }
      detail.replaceChildren(heading, values);
      if (input.value === 'reimbursement_invoices') {
        const params = new URLSearchParams({action:'invoice',id:record.invoice_id});
        if (club) params.set('club',club);
        detail.append(link('下载发票附件','api/management.php?'+params));
      }
      detail.hidden = false;
      heading.tabIndex = -1;
      heading.focus();
    }
    const refresh = paged(rows, offset=>request('records', {
      dataset:input.value, offset, ...(club?{club}:{}),
    }), records=>{
      detail.hidden = true;
      const keys = Object.keys(records[0] || {}).slice(0, 6);
      return table([...keys.map(key=>labels[key] || key),''],records.map(record=>[
        ...keys.map(key=>displayValue(key,record[key])), button('查看',()=>showRecord(record)),
      ]));
    });
    function selectDataset(key) {
      input.value = key;
      detail.hidden = true;
      return refresh();
    }
    input.addEventListener('change',()=>selectDataset(input.value));
    void refresh();
    return {section, selectDataset};
  }

  function rosterPanel(club, systemAdmin) {
    const {section, body} = card('社团成员');
    const rows = el('div', {className:'mt-4'});
    const status = el('p');
    status.setAttribute('role','status');
    status.hidden = true;
    const email = field('email','注册邮箱',{type:'email',maxLength:254});
    const role = systemAdmin ? field('role','成员角色',{choices:Object.entries(roles)}) : null;
    const form = formFor(role?[email,role]:[email],systemAdmin?'保存成员与角色':'添加普通成员',async values=>{
      await request('set-member', {}, {club,...values});
      await reload();
    });
    body.append(form,status,rows);

    function removeMember(member) {
      const warning = el('div', {className:'alert alert-warning mt-3'});
      warning.append(el('p', {text:'确认将 '+member.full_name+' 移出本社团？'}));
      const cancel = button('取消',()=>warning.remove(),'btn-outline-secondary');
      const confirm = button('确认移除',async()=>{
        confirm.disabled = cancel.disabled = true;
        try {
          await request('remove-member', {}, {club,user_id:String(member.user_id)});
          warning.remove();
          await reload();
        } catch (failure) {
          feedback(status,failure.message);
          confirm.disabled = cancel.disabled = false;
        }
      },'btn-danger');
      warning.append(cancel,confirm);
      rows.querySelector('.alert-warning')?.remove();
      rows.append(warning);
      cancel.focus();
    }
    async function reload() {
      try {
        feedback(status,'');
        const data = await request('roster',{club});
        const headers = ['姓名','注册邮箱','角色'];
        if (systemAdmin) headers.push('操作');
        rows.replaceChildren(table(headers,data.rows.map(member=>{
          const row = [member.full_name,member.email,roles[member.role]];
          if (systemAdmin) {
            const actions = el('div',{className:'btn-list flex-nowrap'});
            actions.append(button('改角色',()=>{
              email.input.value = member.email;
              role.input.value = member.role;
              role.input.focus();
            }),button('移除',()=>removeMember(member),'btn-outline-danger'));
            row.push(actions);
          }
          return row;
        })));
      } catch (failure) {
        feedback(status,failure.message);
      }
    }
    void reload();
    return section;
  }

  async function renderClubs() {
    const {section,body} = card('创建社团');
    body.append(formFor([
      field('club','社团编号',{pattern:'[A-Za-z]{2}[0-9]{4}',maxLength:6,placeholder:'AB0012'}),
      field('name','社团名称',{maxLength:100}),
    ],'创建社团',async values=>{
      await request('create-club',{},values);
      await reload();
      openRoster(values.club.toUpperCase());
    }));
    const listing = card('全部社团');
    const roster = el('div');
    content.replaceChildren(section, listing.section, roster);
    function openRoster(club) {
      const panel = rosterPanel(club,true);
      roster.replaceChildren(panel);
      panel.scrollIntoView({block:'nearest'});
    }
    async function reload() {
      const data = await request('overview');
      listing.body.replaceChildren(table(['编号','社团','成员数','操作'], data.clubs.map(club=>{
        const actions = el('div',{className:'btn-list flex-nowrap'});
        actions.append(button('管理成员',()=>openRoster(club.club_id)),link('查看工作台','workspace.html?'+new URLSearchParams({club:club.club_id})));
        return [club.club_id,club.club_name,club.member_count,actions];
      })));
    }
    await reload();
  }

  function renderUsers() {
    const {section,body} = card('用户账号');
    const search = el('form',{className:'d-flex gap-2 mb-3'});
    const input = el('input',{className:'form-control'});
    input.placeholder = '按姓名或邮箱搜索';
    input.setAttribute('aria-label','按姓名或邮箱搜索');
    const submit = button('搜索',null,'btn-primary');
    submit.type = 'submit';
    search.append(input,submit);
    const list = el('div');
    body.append(search,list);
    content.replaceChildren(section);
    let q = '';
    const reload = paged(list, offset=>request('users',{q,offset}), rows=>table(
      ['编号','姓名','注册邮箱','系统角色'],
      rows.map(user=>[user.user_id,user.full_name,user.email,Number(user.system_admin)?'系统管理员':'用户'])
    ));
    search.addEventListener('submit',event=>{
      event.preventDefault();
      q = input.value.trim();
      void reload();
    });
    void reload();
  }

  async function adminHome() {
    let generation = 0;
    const tabs = [...page.querySelectorAll('[data-admin-tab]')];
    async function open(selected) {
      const current = ++generation;
      for (const tab of tabs) {
        tab.classList.toggle('active',tab.dataset.adminTab === selected);
        tab.setAttribute('aria-current',tab.dataset.adminTab === selected?'page':'false');
      }
      feedback(error,'');
      content.replaceChildren();
      try {
        if (selected === 'clubs') await renderClubs();
        if (selected === 'users') renderUsers();
        if (selected === 'records') {
          const data = await request('overview');
          if (generation === current) content.replaceChildren(recordsPanel(data.datasets).section);
        }
      } catch (failure) {
        if (generation === current) feedback(error,failure.message);
      }
    }
    tabs.forEach(tab=>tab.addEventListener('click',()=>open(tab.dataset.adminTab)));
    await open('clubs');
  }

  async function workspaceHome() {
    const club = new URLSearchParams(location.search).get('club') || '';
    const data = await request('workspace',{club});
    const dashboard = session.memberships.find(membership=>membership.club_id === data.club.club_id)?.url;
    const back = page.parentElement.querySelector('[data-member-dashboard]');
    if (dashboard && back && !session.systemAdmin) {
      back.href = dashboard;
      back.hidden = false;
    }
    page.querySelector('[data-workspace-title]').textContent = data.club.club_name;
    page.querySelector('[data-workspace-role]').textContent =
      data.club.club_id+' · '+(roles[data.membership?.role] || '系统管理员');
    const records = recordsPanel(data.datasets,club);
    const hasDataset = key=>data.datasets.some(dataset=>dataset.key === key);
    if (data.canManage) content.append(rosterPanel(club,session.systemAdmin));
    if (data.canSubmit) {
      if (hasDataset('club_purchase_requests')) {
        const purchase = card('提交采购申请');
        purchase.body.append(formFor([
          field('items','拟采购内容',{multiline:true,maxLength:1200}),
          field('purpose','用途',{multiline:true,maxLength:1200}),
          field('amount','预计金额',{pattern:'[0-9]{1,10}(\\.[0-9]{1,2})?',placeholder:'0.00'}),
        ],'核对单据信息',async values=>{
          await request('purchase-request',{}, {club,...values});
          await records.selectDataset('club_purchase_requests');
        },{review:true}));
        content.append(purchase.section);
      }
      if (['inventory_borrowing_and_issuance_requests','inventory_borrowing_and_issuance_request_items','club_inventory_units'].every(hasDataset)) {
        const borrowing = card('提交借用或领用申请');
        const type = field('request_type','类型',{choices:[['loan','借用'],['issue','领用']]});
        const date = field('planned_return','计划归还时间',{type:'datetime-local'});
        const adjust = ()=>{
          date.wrapper.hidden = date.input.disabled = type.input.value !== 'loan';
        };
        type.input.addEventListener('change',adjust);
        const form = formFor([
          type, field('asset','资产编号',{pattern:'[A-Za-z]{2}[0-9]{4}[A-Za-z]{2}[0-9]{4}',maxLength:12}),
          field('purpose','用途',{multiline:true,maxLength:1200}), date,
        ],'核对单据信息',async values=>{
          await request('inventory-request',{}, {club,...values});
          await records.selectDataset('inventory_borrowing_and_issuance_requests');
        },{review:true});
        form.addEventListener('reset',()=>queueMicrotask(adjust));
        borrowing.body.append(form);
        content.append(borrowing.section);
      }
    }
    content.append(records.section);
  }

  const auth = new URL('api/auth.php?action=me',app);
  fetch(auth,{cache:'no-store'}).then(async response=>{
    session = await response.json();
    if (!response.ok) throw Error(session.error || '账号服务暂不可用。');
    if (!session.user) return;
    if (page.dataset.management === 'admin') {
      if (!session.systemAdmin) throw Error('只有系统管理员可以访问这个页面。');
      await adminHome();
    } else {
      await workspaceHome();
    }
  }).catch(failure=>feedback(error,failure.message));
})();
