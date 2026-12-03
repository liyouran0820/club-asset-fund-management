(() => {
 const root=new URL('../',document.currentScript.src),url=new URL('api/discovery.php',root);
 const en=()=>window.clubI18n?.language!=='zh';const t=(a,b)=>en()?b:a;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn,cls='btn btn-primary')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 let session,clubs=[];
 window.clubI18n?.register({'成员管理':'Members','快捷加成员':'Quick Add Member','入社申请':'Join Application','审核入社申请':'Review Join Application'});
 function reviewApplication(section,item,decision){
  const rejecting=decision==='rejected';
  const dialog=el('dialog','member-review-dialog');
  const title=el('h2','member-review-heading h3 mb-0',rejecting?t('驳回入社申请','Decline Join Application'):t('通过入社申请','Approve Join Application'));
  title.id='member-review-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const form=el('form');
  form.noValidate=true;
  const body=el('div','member-review-body');
  const details=el('dl','row g-2 mb-0');
  const fields=[
   [t('申请人','Applicant'),item.full_name+' · '+item.email],
   [t('社团','Club'),item.club_name],
  ];
  if(item.message)fields.push([t('留言','Message'),item.message]);
  for(const [label,value] of fields)details.append(el('dt','col-4 mb-0',label),el('dd','col-8 mb-0 text-break',value));
  body.append(details);

  let reason;
  const feedback=el('p','text-danger mt-3 mb-0');
  feedback.setAttribute('role','alert');
  feedback.hidden=true;
  if(rejecting){
   const label=el('label','form-label d-block mt-3 mb-0',t('驳回理由（必填）','Rejection Reason (required)'));
   reason=el('textarea','form-control mt-1');
   reason.required=true;
   reason.maxLength=1000;
   reason.rows=3;
   reason.addEventListener('input',()=>alertAt(feedback,''));
   label.append(reason);
   body.append(label);
  }
  body.append(feedback);
  const controls=el('div','member-review-actions btn-list justify-content-end');
  const cancel=button(t('取消','Cancel'),()=>dialog.close(),'btn btn-outline-secondary');
  const submitLabel=rejecting?t('确认驳回','Confirm Decline'):t('确认通过','Confirm Approval');
  const submit=el('button',rejecting?'btn btn-danger':'btn btn-primary',submitLabel);
  submit.type='submit';
  controls.append(cancel,submit);
  form.append(body,controls);
  dialog.append(title,form);

  let reviewed=false;
  return new Promise(resolve=>{
   form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    const note=reason?.value.trim() || '';
    if(rejecting && !note){
     alertAt(feedback,t('请填写驳回理由','Enter a reason for rejection.'));
     reason.focus();
     return;
    }
    submit.disabled=cancel.disabled=true;
    submit.textContent=t('正在提交…','Submitting…');
    alertAt(feedback,'');
    try{
     await request('review',{id:item.application_id,decision,note});
     reviewed=true;
     dialog.close();
    }catch(error){
     alertAt(feedback,error.message);
    }finally{
     submit.disabled=cancel.disabled=false;
     submit.textContent=submitLabel;
    }
   });
   dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
   dialog.addEventListener('close',()=>{dialog.remove();resolve(reviewed);},{once:true});
   section.append(dialog);
   dialog.showModal();
   (reason || cancel).focus();
  });
 }
 async function request(action,data,params={}){const endpoint=new URL(url);endpoint.searchParams.set('action',action);for(const [key,value] of Object.entries(params))endpoint.searchParams.set(key,value);const res=await fetch(endpoint,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(data)}:{})});const json=await res.json();if(!res.ok)throw Error(json.error||'Request failed.');return json;}
 function alertAt(host,error){host.textContent=error;host.hidden=!error;}
 async function init(){
  const res=await fetch(new URL('api/auth.php?action=me',root),{cache:'no-store'});session=await res.json();if(!session.user)return;
  const grid=document.querySelector('[data-membership-grid]');
  if(grid){
   await gallery(grid);
  }
  const leaders=session.memberships.filter(m=>m.role==='leader');
  const query=new URLSearchParams(location.search);const current=query.get('club');
  const memberPage=document.querySelector('main[data-page="members"]');
  const adminPage=document.querySelector('[data-management="admin"]');
  if(memberPage || (adminPage && query.get('section')==='members')) {
   const host=memberPage?memberPage.querySelector('#club-records'):adminPage.querySelector('.container-xl');
   if(adminPage){adminPage.querySelector('[data-management-content]').hidden=true;adminPage.querySelectorAll('[data-admin-tab]').forEach(tab=>tab.classList.remove('active'));const link=adminPage.querySelector('[data-join-nav]');if(link)link.classList.add('active');}
   if(host&&(session.systemAdmin||leaders.length)){const section=el('section','card');section.dataset.i18nIgnore='';host.append(section);await reviewPanel(section,leaders,current);
    if(adminPage)adminPage.querySelectorAll('[data-admin-tab]').forEach(tab=>tab.addEventListener('click',()=>{section.remove();adminPage.querySelector('[data-management-content]').hidden=false;adminPage.querySelector('[data-join-nav]')?.classList.remove('active');const address=new URL(location.href);address.searchParams.delete('section');history.replaceState(null,'',address);}));
   }
  }
  if(adminPage && session.systemAdmin){const badge=adminPage.querySelector('[data-join-count]');const update=async()=>{try{const data=await request('applications');const n=data.rows.filter(r=>r.status==='pending').length;if(badge){badge.textContent=String(n);badge.hidden=!n;}}catch{}};void update();setInterval(()=>{if(!document.hidden)void update();},15000);}
 }
 async function gallery(grid){
  const section=el('section','showcase-section');section.dataset.i18nIgnore='';
  const heading=el('div','showcase-heading d-flex justify-content-between gap-3');heading.append(el('h2','h2 mb-0',t('发现你的下一份热爱','Find your next community')));
  const controls=el('div','showcase-controls justify-content-end mt-2');
  const status=el('p','alert alert-danger');status.hidden=true;
  const track=el('div','showcase-track');track.setAttribute('aria-label',t('社团风采展示','Club showcase'));
  const media=matchMedia('(max-width:640px)');let firstVisible=0,selected=0,cards=[];
  const size=()=>media.matches?2:5;
  const previous=button(t('上一个','Previous'),()=>moveWindow(-1),'btn btn-outline-secondary');previous.setAttribute('aria-label',t('上一个社团','Previous club'));
  const next=button(t('下一个','Next'),()=>moveWindow(1),'btn btn-outline-secondary');next.setAttribute('aria-label',t('下一个社团','Next club'));
  controls.append(previous,next);section.append(heading,status,track);grid.parentElement.append(section);
  function paint(focus=false){
   firstVisible=Math.max(0,Math.min(selected-Math.floor(size()/2),Math.max(0,cards.length-size())));
   const first=firstVisible,last=Math.min(first+size(),cards.length),count=last-first;
   const gap=parseFloat(getComputedStyle(track).columnGap)||14,width=track.clientWidth;
   const rail=Math.max(0,(width-gap*Math.max(0,count-1))/(6+Math.max(0,count-1))),expanded=rail*6;
   const position=index=>index*(rail+gap)+(index>selected?expanded-rail:0);
   const origin=position(first);
   cards.forEach(({card,toggle,copy,cta},index)=>{const active=index===selected,visible=index>=first&&index<last;card.inert=!visible;card.setAttribute('aria-hidden',String(!visible));card.style.width=(active?expanded:rail)+'px';card.style.transform='translateX('+(position(index)-origin)+'px)';card.classList.toggle('is-active',active);toggle.setAttribute('aria-expanded',String(active));copy.inert=!active;cta.tabIndex=active&&visible?0:-1;});
   previous.disabled=selected===0;next.disabled=selected>=cards.length-1;
   if(focus)cards[selected]?.toggle.focus({preventScroll:true});
  }
  function moveWindow(direction){const target=selected+direction;if(target<0||target>=cards.length)return;selected=target;paint();}
  track.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();selected=event.key==='Home'?0:event.key==='End'?cards.length-1:Math.max(0,Math.min(cards.length-1,selected+(event.key==='ArrowRight'?1:-1)));paint(true);});
  media.addEventListener('change',()=>paint());
  const resizeObserver=new ResizeObserver(()=>paint());resizeObserver.observe(track);
  let touchX,swiped=false;track.addEventListener('touchstart',event=>{touchX=event.changedTouches[0].screenX;swiped=false;},{passive:true});track.addEventListener('touchend',event=>{const distance=event.changedTouches[0].screenX-touchX;if(Math.abs(distance)>60){swiped=true;moveWindow(distance<0?1:-1);}},{passive:true});
  track.addEventListener('click',event=>{if(swiped){event.preventDefault();event.stopImmediatePropagation();swiped=false;}},true);
  let lastWheel=0;track.addEventListener('wheel',event=>{const delta=event.deltaX||(event.shiftKey?event.deltaY:0);if(Math.abs(delta)<8)return;event.preventDefault();if(Date.now()-lastWheel>450){moveWindow(delta>0?1:-1);lastWheel=Date.now();}},{passive:false});
  async function render(){
   try{
    clubs=(await request('clubs')).clubs.filter(club=>club.showcase);track.replaceChildren();cards=[];alertAt(status,'');
    clubs.forEach((club,index)=>{
     const name=en()&&club.title_en?club.title_en:club.club_name;
     const card=el('article','showcase-card');
     const image=el('img');image.src=new URL(club.image_path||'assets/club-mark.png?v=20261127-brand',root);image.alt='';image.loading=index<5?'eager':'lazy';card.append(image);
     const toggle=button('',()=>{if(selected===index)detail(club);else{selected=index;paint();}},'showcase-toggle');toggle.setAttribute('aria-label',name+' · '+t('展开 / 查看详情','Expand / view details'));toggle.setAttribute('aria-controls','club-showcase-copy-'+index);
     const number=el('span','showcase-number',String(index+1).padStart(2,'0'));
     const rail=el('span','showcase-rail-title',name);rail.setAttribute('aria-hidden','true');
     const copy=el('div','showcase-copy');copy.id='club-showcase-copy-'+index;
     copy.append(el('span','showcase-category',club.category||'Campus'),el('h3','',name),el('p','',club.member_count+t(' 位成员',' members')));
     const label=Number(club.joined)?t('已加入 · 查看介绍','Joined · Explore'):club.application_status==='pending'?t('申请中 · 查看介绍','Pending · Explore'):t('了解社团 / 申请加入','Explore / Apply');
     const cta=button('',()=>detail(club),'showcase-detail-button');cta.append(el('span','',label),el('span','','↗'));copy.append(cta);card.append(toggle,number,rail,copy);track.append(card);cards.push({card,toggle,copy,cta});
    });
    selected=Math.min(selected,Math.max(0,cards.length-1));paint();
   }catch(e){alertAt(status,e.message);}
  }
  function detail(club){const dialog=el('dialog','showcase-dialog');dialog.dataset.i18nIgnore='';const bar=el('div','d-flex align-items-center justify-content-between px-4 py-3');bar.append(el('h2','h3 mb-0',en()&&club.title_en?club.title_en:club.club_name),button('×',()=>dialog.close(),'btn btn-icon btn-ghost-secondary'));dialog.append(bar);const image=el('img');image.src=new URL(club.image_path||'assets/club-mark.png?v=20261127-brand',root);image.alt=club.club_name;image.onclick=()=>image.classList.toggle('expanded');dialog.append(image);const body=el('div','p-4');body.append(el('p','text-secondary',club.club_id+' · '+club.member_count+t(' 位成员',' members')),el('p','showcase-intro',en()?(club.intro_en||club.intro_zh||'Introduction coming soon.'):(club.intro_zh||'社团介绍即将更新。')));
   const feedback=el('div','alert alert-danger');feedback.hidden=true;body.append(feedback);
   if(!Number(club.joined)&&club.application_status!=='pending'){
    const form=el('form');const label=el('label','form-label',t('申请留言（可选）','Application message (optional)'));const input=el('textarea','form-control mb-3');input.maxLength=1000;input.rows=3;input.id='club-join-message';label.htmlFor=input.id;const submit=el('button','showcase-join-button w-100',t('申请加入社团','Apply to join'));submit.type='submit';const sparkle=el('span','showcase-button-spark','✦');sparkle.setAttribute('aria-hidden','true');submit.append(sparkle);form.append(label,input,submit);form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await request('apply',{club:club.club_id,message:input.value});dialog.close();await render();}catch(e){alertAt(feedback,e.message);submit.disabled=false;}};body.append(form);
   }else body.append(el('div','alert alert-info',Number(club.joined)?t('你已加入该社团。','You are already a member.'):t('申请已提交，等待社长或系统管理员审核。','Application submitted. Awaiting review.')));
   if(club.application_status==='rejected')body.append(el('p','text-secondary mt-3',t('上一次申请未通过，可以重新申请。','Your previous application was declined. You may apply again.')));
   if(club.application_status==='rejected'&&club.application_review_note)body.append(el('p','text-danger',t('驳回理由：','Rejection reason: ')+club.application_review_note));
   dialog.append(body);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.showModal();
  }await render();
 }
 function memberRoster(host,clubSelect){
  const panel=el('section','mt-5 pt-4 border-top');const title=el('h3','h3 mb-3',t('全部成员','All members'));panel.append(title);
  const search=el('input','form-control mb-3');search.type='search';search.placeholder=t('搜索姓名、邮箱或用户编号','Search name, email or user ID');search.setAttribute('aria-label',search.placeholder);panel.append(search);
  const error=el('div','alert alert-danger');error.hidden=true;panel.append(error);const listing=el('div','table-responsive');panel.append(listing);const pager=el('div','d-flex justify-content-between align-items-center mt-3');panel.append(pager);host.append(panel);
  let rows=[],page=0,generation=0;const pageSize=20;
  const roles=[['member',t('普通成员','Member')],['leader',t('社长','President')],['inventory',t('物资负责人','Asset manager')],['finance',t('财务负责人','Finance officer')]];
  async function mutate(action,item,role){
   const label=action==='remove-member'?t('确定将该成员移出本社团？不会删除其账号。','Remove this membership? The account will remain.'):t('确定修改该成员在本社团的角色？','Change this member’s role in this club?');
   if(!confirm(item.full_name+' · '+item.email+'\n'+label))return;
   try{const result=await request(action,{club:clubSelect.value,user_id:item.user_id,...(role?{role}:{})});if(result.selfChanged&&!session.systemAdmin){location.href=new URL('my-clubs.html',root);return;}await load(true);}catch(e){alertAt(error,e.message);}
  }
  function render(){
   const term=search.value.trim().toLowerCase(),filtered=rows.filter(r=>[r.full_name,r.email,String(r.user_id)].some(v=>v.toLowerCase().includes(term)));
   page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(filtered.length/pageSize)-1)));title.textContent=t('全部成员','All members')+' · '+rows.length;
   listing.replaceChildren();const table=el('table','table table-vcenter');const head=el('thead'),tr=el('tr');for(const label of [t('编号','ID'),t('姓名','Name'),t('邮箱','Email'),t('角色','Role'),t('操作','Actions')])tr.append(el('th','',label));head.append(tr);table.append(head);const tbody=el('tbody');
   for(const item of filtered.slice(page*pageSize,(page+1)*pageSize)){
    const row=el('tr');for(const value of [String(item.user_id),item.full_name,item.email])row.append(el('td','',value));
    const role=el('select','form-select form-select-sm');role.setAttribute('aria-label',item.full_name+' '+t('角色','role'));for(const [value,label] of roles){const option=el('option','',label);option.value=value;role.append(option);}role.value=item.role;role.dataset.savedRole=item.role;
    const cell=el('td');cell.append(role);row.append(cell);const actions=el('td'),buttons=el('div','btn-list flex-nowrap');
    const save=button(t('保存角色','Save role'),()=>void mutate('set-role',item,role.value),'btn btn-sm btn-outline-primary');save.disabled=true;role.onchange=()=>save.disabled=role.value===item.role;
    const remove=button(t('移除','Remove'),()=>void mutate('remove-member',item),'btn btn-sm btn-outline-danger');buttons.append(save,remove);actions.append(buttons);row.append(actions);tbody.append(row);
   }table.append(tbody);listing.append(table);pager.replaceChildren();pager.append(button(t('上一页','Previous'),()=>{page--;render();},'btn btn-sm btn-outline-secondary'),el('span','text-secondary',t('匹配 ','Matches ')+filtered.length+' · '+(page+1)+' / '+Math.max(1,Math.ceil(filtered.length/pageSize))),button(t('下一页','Next'),()=>{page++;render();},'btn btn-sm btn-outline-secondary'));pager.children[0].disabled=page===0;pager.children[2].disabled=(page+1)*pageSize>=filtered.length;
  }
  async function load(force=false){if(!force&&[...panel.querySelectorAll('select')].some(input=>input.value!==input.dataset.savedRole))return;const id=++generation;try{const data=await request('roster',null,{club:clubSelect.value});if(id!==generation)return;rows=data.rows;alertAt(error,'');render();}catch(e){if(id===generation)alertAt(error,e.message);}}
  search.addEventListener('input',()=>{page=0;render();});clubSelect.addEventListener('change',()=>{page=0;void load(true);});return load;
 }
 async function reviewPanel(section,leaders,current){
  section.append(el('div','card-header h3',t('入社申请与成员添加','Join applications & member invitations')));const body=el('div','card-body');section.append(body);const status=el('div','alert alert-danger');status.hidden=true;body.append(status);
  const list=el('div','table-responsive');body.append(list);
  const options=session.systemAdmin?(await request('clubs')).clubs:leaders.filter(m=>!current || m.club_id===current);
  const form=el('form','row g-3 mt-4');const select=el('select','form-select');select.setAttribute('aria-label',t('选择社团','Select club'));for(const club of options){const o=el('option','',club.club_name+' · '+club.club_id);o.value=club.club_id;select.append(o);}if(current&&options.some(c=>c.club_id===current))select.value=current;
  const identity=el('input','form-control');identity.required=true;identity.placeholder=t('注册邮箱或用户编号','Registered email or user ID');identity.setAttribute('aria-label',identity.placeholder);const submit=el('button','btn btn-primary',t('直接添加普通成员','Add member directly'));submit.type='submit';
  for(const node of [select,identity,submit]){const col=el('div','col-md-4');col.append(node);form.append(col);}form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await request('add-member',{club:select.value,identity:identity.value});identity.value='';await reload();alertAt(status,'');}catch(e){alertAt(status,e.message);}finally{submit.disabled=false;}};body.append(form);
  const reloadRoster=memberRoster(body,select);
  let reviewing=false;
  let applicationGeneration=0;
  async function decide(item,decision){
   if(reviewing)return;
   reviewing=true;
   try{
    if(await reviewApplication(section,item,decision)){
     alertAt(status,'');
     await reload();
    }
   }finally{reviewing=false;}
  }
  async function reload(){
   const generation=++applicationGeneration;
   try{
    const data=await request('applications',null,current?{club:current}:{});
    if(generation!==applicationGeneration)return;
    const table=el('table','table table-vcenter join-review-table');
    const head=el('thead'),titles=el('tr');
    for(const title of [t('申请人','Applicant'),t('社团','Club'),t('留言','Message'),t('状态','Status'),t('驳回理由','Rejection Reason'),t('操作','Actions')])titles.append(el('th','',title));
    head.append(titles);
    const rows=el('tbody');
    for(const item of data.rows){
     const row=el('tr');
     const state={pending:t('待审核','Pending'),approved:t('已通过','Approved'),rejected:t('已驳回','Declined')}[item.status];
     for(const value of [item.full_name+' · '+item.email,item.club_name,item.message||'—',state,item.review_note||'—'])row.append(el('td','',value));
     const actions=el('td');
     if(item.status==='pending'){
      actions.append(button(t('通过','Approve'),()=>void decide(item,'approved'),'btn btn-sm btn-primary me-2'));
      actions.append(button(t('驳回','Decline'),()=>void decide(item,'rejected'),'btn btn-sm btn-outline-danger me-2'));
     }else actions.textContent='—';
     row.append(actions);
     rows.append(row);
    }
    table.append(head,rows);
    list.replaceChildren(table);
    await reloadRoster();
   }catch(error){if(generation===applicationGeneration)alertAt(status,error.message);}
  }
  await reload();
  if(new URLSearchParams(location.search).get('create')==='add-member'){identity.focus();form.scrollIntoView({block:'center'});}
  let refreshing=false;const sync=async()=>{if(document.hidden||refreshing||reviewing)return;refreshing=true;try{await reload();}finally{refreshing=false;}};
  const timer=setInterval(()=>{if(section.isConnected)void sync();else clearInterval(timer);},15000);
 }
 init().catch(e=>console.error('Club discovery:',e));
})();
