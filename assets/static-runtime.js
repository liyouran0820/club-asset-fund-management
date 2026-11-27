/* Standalone coursework adapter. Demonstration only; never deploy into the PHP application. */
(()=>{
const data=window.STATIC_DEMO_DATA,params=new URLSearchParams(location.search),meta=document.querySelector('meta[name="static-role"]')?.content;
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('coursework-v1:'+key))??fallback}catch{return fallback}},write=(key,value)=>{try{localStorage.setItem('coursework-v1:'+key,JSON.stringify(value))}catch{}};
let role=meta||params.get('role')||read('role','member');if(!data.sessions[role])role='member';window.STATIC_DEMO_ROLE=role;if(meta)write('role',role);
const root=new URL('../',document.currentScript.src),club=params.get('club')||'QA0000';
const name=id=>data.clubs.find(c=>c.club_id===id)?.club_name||id;
const pageUrl=(section,r=role,c=club)=>r+'-'+section+'.html?club='+encodeURIComponent(c);
if(location.pathname.endsWith('/workspace.html'))location.replace(new URL(pageUrl('dashboard'),root).href);
function session(){const s=structuredClone(data.sessions[role]);s.csrf='static-demo';s.memberships=s.memberships.map(m=>({...m,url:pageUrl('dashboard',m.role,m.club_id),workspaceUrl:pageUrl('members','leader',m.club_id)}));return s;}
const actor=()=>session().user;
const row=(r,k)=>r.rows?.find(x=>x[0]===k)?.[1];
function seed(c){const assets=data.inventory.filter(a=>a.club_id===c),user=data.sessions.member.user,n=name(c),now=new Date().toISOString();const base={actor:user.full_name,actorId:String(user.user_id),club:n,date:now,_revision:1,rows:[]};const records=[];
records.push({...base,id:'PR-DEMO-01',type:'purchase-request',status:'待审批',rows:[['拟采购内容','Club event supplies'],['用途','Campus welcome event'],['预计金额','300.00']]});
records.push({...base,id:'PO-DEMO-01',type:'purchase',status:'已登记',total:220,units:4,lines:[{name:'Display stand',kind:'非消耗品',units:2,unitPrice:100,lineTotal:200},{name:'Event cards',kind:'消耗品',units:2,unitPrice:10,lineTotal:20}],rows:[['采购日期',now.slice(0,10)],['采购总额','¥220.00']]});
if(assets[0])records.push({...base,id:'BR-DEMO-01',type:'borrow',document:'application',asset:assets[0].asset_id,lender:n,status:'待审批',rows:[['资产编号',assets[0].asset_id],['物品名称',assets[0].item_name],['用途','Welcome event demonstration'],['计划归还时间','2027-02-01T18:00']]});
if(assets[1]){const app={...base,id:'BR-DEMO-02',type:'borrow',document:'application',asset:assets[1].asset_id,lender:n,status:'已通过',rows:[['资产编号',assets[1].asset_id],['物品名称',assets[1].item_name],['用途','Practice session'],['计划归还时间','2027-02-02T18:00']]};records.push(app,{...app,id:'LO-BR-DEMO-02',applicationId:app.id,document:'execution',status:'已发放'});}
return records;}
function records(){return read('records:'+club,null)||seed(club)}
function saveRecords(r){write('records:'+club,r)}
function inventory(query){let rows=structuredClone(data.inventory);for(const r of records())for(const item of r.stock||[])if(!rows.some(a=>a.asset_id===item.id))rows.push({asset_id:item.id,club_id:r._clubId||club,club_name:item.club,item_name:item.name,consumption_type:item.kind==='消耗品'?'consumable':'non_consumable',storage_location:item.location,status:item.kind==='消耗品'?'available_for_issue':'available'});
const all=records();for(const a of rows){const relevant=all.filter(r=>r.asset===a.asset_id),report=relevant.find(r=>r.type==='damage'&&!['已修复'].includes(r.status)),used=relevant.find(r=>r.document==='execution'&&['已发放','已领用','待归还验收'].includes(r.status)),waiting=relevant.find(r=>r.document==='execution'&&r.status==='待发放'),pending=relevant.find(r=>r.document==='application'&&(!r.status||r.status==='待审批'));
if(relevant.some(r=>r.type==='sale'))a.status='sold';else if(report)a.status=['已损坏','已丢失'].includes(report.status)?'written_off':'under_repair';else if(used)a.status=used.type==='issue'?'issued':'on_loan';else if(waiting)a.status='reserved_approved';else if(pending)a.status='reserved_pending';if(!['leader','finance','inventory'].includes(role))a.storage_location=null;}
const cross=query.get('catalog')==='cross';rows=rows.filter(a=>cross?a.club_id!==club:a.club_id===club);
if(query.get('catalog')==='sold')rows=rows.filter(a=>a.status==='sold');else rows=rows.filter(a=>a.status!=='sold');if(query.get('catalog')==='archive')rows=rows.filter(a=>a.status==='written_off');if(query.get('asset'))rows=rows.filter(a=>a.asset_id===query.get('asset'));
const term=(query.get('q')||'').toLowerCase();if(term)rows=rows.filter(a=>(a.asset_id+' '+a.item_name).toLowerCase().includes(term));
const kind=query.get('kind');if(kind)rows=rows.filter(a=>a.consumption_type===(kind==='消耗品'?'consumable':'non_consumable'));
const state=query.get('status');if(state)rows=rows.filter(a=>state==='available'?['available','available_for_issue'].includes(a.status):state==='unavailable'?!['available','available_for_issue'].includes(a.status):a.status===(state==='available_only'?'available':state));return rows;}
function response(value,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}})}
window.fetch=async(input,options={})=>{
const url=new URL(input instanceof Request?input.url:String(input),location.href),action=url.searchParams.get('action'),body=options.body?JSON.parse(options.body):null,path=url.pathname;
if(path.endsWith('clubs.json'))return response(data.profiles);
if(path.endsWith('auth.php')){
if(action==='login'){const email=body.email.toLowerCase(),found=Object.entries(data.sessions).find(([,s])=>s.user.email.toLowerCase()===email);if(!found)return response({error:'Use a demo account listed in README.txt.'},401);if(body.password!=='11111111')return response({error:'Demo password: 11111111'},401);role=found[0];write('role',role);write('signedIn',true);return response({ok:true,redirect:'my-clubs.html?role='+role});}
if(action==='logout'){write('signedIn',false);return response({ok:true})}if(action==='register')return response({ok:true},201);
const s=session();if(location.pathname.endsWith('/index.html')||location.pathname.endsWith('/register.html'))s.user=null;return response({...s,systemAdmin:false});}
if(path.endsWith('workflows.php')){
if(action==='inbox'){write('inbox:'+role+':'+club,body.state);return response({ok:true})}
if(action==='commit'){const current=records();for(const change of body.changes){let r=structuredClone(change.document);const index=current.findIndex(x=>x.id===r.id);if(index<0){const applicant=r.applicationId&&current.find(a=>a.id===r.applicationId);r.actor=applicant?applicant.actor:actor().full_name;r.actorId=applicant?applicant.actorId:String(actor().user_id)}r.status ||=r.type==='purchase-request'||r.document==='application'?'待审批':r.type==='reimburse'?'待审核':'已登记';r._revision=(current[index]?._revision||0)+1;r._clubId=club;
if(r.rejectionReason){r.rows=r.rows.filter(x=>x[0]!=='驳回理由');r.rows.push(['驳回理由',r.rejectionReason])}if(index<0){current.push(r);if(r.type==='sale'){r.salePrice=Number(row(r,'售价（元）'));current.push({id:'FT-'+r.id,type:'fund',saleId:r.id,actor:r.actor,actorId:r.actorId,club:r.club,status:'已登记',_revision:1,date:r.date,rows:[['方向','收入'],['收支类别','出售收入'],['实际收付金额',r.salePrice.toFixed(2)],['摘要','物品出售'],['关联出售单',r.id]]});}}else current[index]=r;}saveRecords(current);}
return response({ok:true,records:records(),events:[],inbox:read('inbox:'+role+':'+club,{messages:[],states:{}})});}
if(path.endsWith('discovery.php')){
const joins=read('joins',[]);if(action==='apply'){joins.push({application_id:Date.now(),club_id:body.club,club_name:name(body.club),user_id:actor().user_id,full_name:actor().full_name,email:actor().email,message:body.message,status:'pending'});write('joins',joins);return response({ok:true},201)}
if(action==='review'){const r=joins.find(x=>String(x.application_id)===String(body.id));if(r){r.status=body.decision;r.review_note=body.note;write('joins',joins)}return response({ok:true})}
if(action==='applications')return response({rows:joins.filter(j=>!url.searchParams.get('club')||j.club_id===url.searchParams.get('club'))});
if(action==='roster')return response({rows:Object.entries(data.sessions).map(([r,s])=>({...s.user,role:r,joined_on:'2026-11-01'}))});if(body)return response({ok:true});
return response({clubs:data.clubs.map(c=>{const p=data.profiles.find(x=>x.id===c.club_id),m=session().memberships.some(m=>m.club_id===c.club_id),j=joins.find(j=>j.club_id===c.club_id);return{...c,...p,showcase:true,joined:m,member_count:4,application_status:j?.status,application_review_note:j?.review_note,title_en:p?.en,intro_zh:p?.zh,intro_en:p?.intro}})});}
if(path.endsWith('management.php')){
if(action==='workspace')return response({club:{club_id:club,club_name:name(club)},membership:session().memberships.find(m=>m.club_id===club)||{club_id:club,role},datasets:[],canManage:false,canSubmit:false});
if(action==='inventory'){const rows=inventory(url.searchParams);if(url.searchParams.get('summary'))return response({availability:{available:rows.filter(a=>a.status==='available').length,available_for_issue:rows.filter(a=>a.status==='available_for_issue').length}});const offset=Number(url.searchParams.get('offset')||0);return response({rows:rows.slice(offset,offset+25),more:rows.length>offset+25})}
if(action==='overview')return response({clubs:data.clubs.map(c=>({...c,member_count:4})),datasets:[]});if(action==='users'||action==='roster')return response({rows:Object.values(data.sessions).map(s=>s.user),more:false});return response({ok:true,rows:[],more:false,canManage:true,canSubmit:true,datasets:[]});}
return response({error:'This standalone demo does not use a server.'},404);
};
window.STATIC_DEMO_PREPARE=()=>{const main=document.querySelector('main[data-page]');if(main){main.dataset.clubId=club;main.dataset.club=name(club)}document.querySelectorAll('a[href]').forEach(a=>{if(a.getAttribute('href').startsWith('/'))a.setAttribute('href',a.getAttribute('href').slice(1));const link=new URL(a.href,location.href);if(link.searchParams.has('club')){link.searchParams.set('club',club);a.href=link.href}});};
document.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(!a)return;const url=new URL(a.href,location.href);if(url.pathname.endsWith('club.php')){event.preventDefault();location.href=new URL(pageUrl(url.searchParams.get('page')||'dashboard',role,url.searchParams.get('club')||club),root).href}else if(url.pathname.endsWith('workspace.html')){event.preventDefault();location.href=new URL(pageUrl('dashboard',role,url.searchParams.get('club')||club),root).href}});
})();

