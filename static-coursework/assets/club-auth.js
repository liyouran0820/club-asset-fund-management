(() => {
  const appRoot=new URL('../',document.currentScript.src);
  const endpoint=new URL('api/auth.php',appRoot).href;
  const entry=new URL('index.html',appRoot);
  window.clubI18n?.register({
    '此社团暂无可用工作台':'No dashboard is available for this club yet.',
    '数据库业务':'Database operations',
    '成员管理与数据库业务':'Member management and database operations',
    '返回工作台':'Back to dashboard',
  });
  let session, pendingSession;
  const message=(node,text)=>{node.textContent=text;node.hidden=!text;};
  const invalidResponse='The account service returned an invalid response. Please contact the site administrator.';
  async function accountRequest(action, options = {}) {
    let response;
    try { response=await fetch(endpoint+'?action='+action,{cache:'no-store',...options}); }
    catch { throw Error('Could not reach the account service. Check your connection and try again.'); }
    if (!(response.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
      throw Error(invalidResponse);
    }
    let data;
    try { data=await response.json(); }
    catch { throw Error(invalidResponse); }
    if (!data || typeof data!=='object' || Array.isArray(data)) throw Error(invalidResponse);
    if (!response.ok) throw Error(typeof data.error==='string' && data.error || 'The account request failed.');
    return data;
  }
  function load() {
    pendingSession ??= accountRequest('me').then(data=>{
      if (typeof data.csrf!=='string') throw Error(invalidResponse);
      return session=data;
    }).finally(()=>{pendingSession=undefined;});
    return pendingSession;
  }
  async function post(action,data){
    if(!session)await load();
    const result=await accountRequest(action,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(data)});
    if (result.ok!==true || (action==='login' && typeof result.redirect!=='string')) throw Error(invalidResponse);
    return result;
  }
  const login=document.querySelector('#account-login');
  const register=document.querySelector('#account-register');
  if(login || register) {
    const form=login || register;const status=form.querySelector('[data-auth-error]');
    load().then(data=>{if(login && data.user)location.replace(new URL(data.systemAdmin?'admin.html':'my-clubs.html',appRoot));})
      .catch(error=>message(status,error.message));
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!form.reportValidity())return;
      const button=form.querySelector('[type="submit"]');button.disabled=true;message(status,'');
      try {
        const data=Object.fromEntries(new FormData(form));data.remember=Boolean(form.querySelector('[name="remember"]:checked'));
        if(register) {
          if(data.password!==data.confirm)throw Error('The passwords do not match.');
          await post('register',data);location.href=new URL('index.html?registered=1',appRoot);
        }else{const result=await post('login',data);location.href=result.redirect;}
      } catch(error){message(status,error.message);button.disabled=false;}
    });
    if(login && new URLSearchParams(location.search).has('registered'))document.querySelector('[data-registration-success]').hidden=false;
    return;
  }
  document.addEventListener('click',async event=>{
    const link=event.target.closest('[data-logout]');if(!link)return;
    event.preventDefault();link.setAttribute('aria-disabled','true');
    try{await post('logout',{});location.replace(entry);}
    catch(error){link.removeAttribute('aria-disabled');window.alert(error.message);}
  });
  load().then(async data=>{
    if(!data.user){location.replace(entry);return;}
    document.querySelectorAll('[data-system-admin]').forEach(link=>{link.hidden=!data.systemAdmin;});
    const heading=document.querySelector('[data-account-name]');if(heading)heading.textContent=data.user.full_name;
    const grid=document.querySelector('[data-membership-grid]');if(!grid)return;
    grid.replaceChildren();
    const roles={member:'普通成员',leader:'社长',inventory:'物资负责人',finance:'财务负责人'};
    let profiles=new Map();
    try {
      const response=await fetch(new URL('api/discovery.php?action=clubs',appRoot),{cache:'no-store'});
      if(response.ok){const catalog=await response.json();profiles=new Map(catalog.clubs.map(club=>[club.club_id,club]));}
    } catch(error){console.warn('Club card images unavailable:',error);}
    // The published showcase catalog defines the current club directory.
    // Keep legacy membership rows for historical documents, but omit their cards.
    if (!profiles.size) {
      const response=await fetch(new URL('assets/showcase/clubs.json',appRoot),{cache:'no-store'});
      if(!response.ok)throw Error('Could not load clubs. Please refresh the page.');
      const catalog=await response.json();
      profiles=new Map(catalog.map(club=>[club.id,{...club,club_name:club.name,showcase:true}]));
    }
    const visibleMemberships=data.memberships.filter(membership=>profiles.get(membership.club_id)?.showcase===true);
    if(!visibleMemberships.length){
      const box=document.createElement('div');box.className='col-12';box.innerHTML='<div class="empty card"><div class="empty-icon"><svg xmlns="http://www.w3.org/2000/svg" class="icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 8h1m4 0h1M9 12h1m4 0h1"/></svg></div><p class="empty-title">No club memberships yet</p><p class="empty-subtitle text-secondary">Your account is ready. A club membership must be assigned before you can access club services.</p></div>';grid.append(box);return;
    }
    for(const membership of visibleMemberships){
      const col=document.createElement('div');col.className='col-md-6 col-xl-4';const card=document.createElement('article');card.className='card member-club-card h-100';
      const cover=document.createElement('img');cover.className='member-club-cover';cover.alt='';cover.loading='lazy';
      const profile=profiles.get(membership.club_id);
      cover.src=new URL(profile?.card_image_path || profile?.image_path || 'assets/club-mark.png?v=20261127-brand',appRoot);
      cover.onerror=()=>{cover.onerror=null;cover.src=new URL('assets/club-mark.png?v=20261127-brand',appRoot);};
      const body=document.createElement('div');body.className='card-body member-club-body';const title=document.createElement('h2');title.className='member-club-title';title.textContent=membership.club_name;
      const badge=document.createElement('span');badge.className='member-club-role';badge.textContent=roles[membership.role];
      const top=document.createElement('div');top.className='member-club-top';top.append(badge);
      const bottom=document.createElement('div');bottom.className='member-club-bottom';bottom.append(title);body.append(top,bottom);
      if (membership.url) {
        const link=document.createElement('a');link.className='member-club-enter';link.href=membership.url;
        const label=document.createElement('span');label.textContent='进入工作台';const arrow=document.createElement('span');arrow.className='member-club-arrow';arrow.textContent='↗';arrow.setAttribute('aria-hidden','true');link.append(label,arrow);
        bottom.append(link);

      } else {
        const unavailable=document.createElement('p');unavailable.className='text-secondary mb-0';
        unavailable.textContent='此社团暂无可用工作台';bottom.append(unavailable);
      }
      card.append(cover,body);col.append(card);grid.append(col);
    }
  }).catch(error=>{const grid=document.querySelector('[data-membership-grid]');if(grid){const box=document.createElement('div');box.className='alert alert-danger';box.textContent=error.message;grid.replaceChildren(box);}});
})();
