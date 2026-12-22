import {config} from './config.mjs';
import {createClient,resolvePane} from './api.mjs';
const api=createClient(config), $=id=>document.getElementById(id);
let lang='sw', account=null, businesses=[], selected='', services=[], previews={}, founder=false, generation=0;
const params=new URLSearchParams(location.search);
try {lang=params.get('lang')==='en'?'en':params.get('lang')==='sw'?'sw':localStorage.getItem('lang')==='en'?'en':'sw';}catch{}
const intent=['business','academy','income','idea','guidance'].includes(params.get('intent'))?params.get('intent'):'business';
const say=(sw,en)=>lang==='sw'?sw:en;
function notice(sw,en,error=false){$('notice').textContent=say(sw,en);$('notice').dataset.error=String(error);$('notice').hidden=false;}
function fail(error){if(error.status===401){notice('Kikao kimeisha. Toka na uingie tena.','Session expired. Sign out and sign in again.',true);return;}notice('Ombi halijakamilika. Jaribu tena; hakuna mafanikio yaliyodaiwa.','Request failed. Try again; no success has been claimed.',true);}
function node(tag,content,cls){const el=document.createElement(tag);if(content!==undefined)el.textContent=String(content);if(cls)el.className=cls;return el;}
function list(id,rows,format,remove){const root=$(id);root.replaceChildren();if(!rows.length){root.append(node('li',say('Hakuna rekodi bado.','No records yet.')));return;}for(const row of rows){const item=node('li');item.append(node('span',format(row)));if(remove){const b=node('button',say('Ondoa','Remove'),'secondary');b.type='button';b.onclick=async()=>{if(!confirm(say('Ondoa rekodi hii?','Remove this record?')))return;b.disabled=true;try{await remove(row);}catch(e){fail(e);}finally{b.disabled=false;}};item.append(b);}root.append(item);}}
function busyForm(id,handler){const form=$(id);form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');if(button.disabled)return;button.disabled=true;const input=Object.fromEntries(new FormData(form));try{await handler(input,form);}catch(error){fail(error);}finally{button.disabled=false;}});}
function translate(){document.documentElement.lang=lang;$('language').textContent=lang==='sw'?'EN':'SW';document.querySelectorAll('[data-en][data-sw]').forEach(el=>el.textContent=el.dataset[lang]);renderCatalog();}
$('language').onclick=()=>{lang=lang==='sw'?'en':'sw';try{localStorage.setItem('lang',lang);}catch{}translate();};
function renderCatalog(){
  const department=$('department').value, root=$('catalog');
  root.replaceChildren();const visible=services.filter(s=>!department||s.department===department);
  for(const s of visible){const card=node('article',undefined,'service');card.append(node('small',s.department+' · '+s.id),node('strong',s.name),node('span',s.design_status==='review'?say('Muundo unasubiri idhini','Design awaiting approval'):say('Utekelezaji umezuiwa','Execution disabled'),'state'));if(Array.isArray(previews[s.id])){const details=node('details'),summary=node('summary',say('Muhtasari wa workflow','Workflow preview'));details.append(summary);const steps=node('ol');for(const step of previews[s.id])steps.append(node('li',step.title+(step.optional?' · '+say('Hiari','Optional'):'')));details.append(steps);card.append(details);}root.append(card);}
  if(services.length)$('catalog-status').textContent=say(visible.length+' huduma',visible.length+' services');
  const select=$('service-select'),current=select.value;select.replaceChildren();
  for(const s of services.filter(s=>s.design_status==='approved')){const opt=node('option',s.id+' · '+s.name);opt.value=s.id;select.append(opt);}
  if([...select.options].some(o=>o.value===current))select.value=current;
  setControls();
}
$('department').onchange=renderCatalog;
async function loadPreviews(){try{const r=await fetch('/dashboard/service-workflows.json',{cache:'no-store'});if(!r.ok)throw Error('Preview unavailable');previews=await r.json();renderCatalog();}catch{previews={};}}
async function loadCatalog(){try{const rows=await api.data('tida_service_catalog',{query:{select:'id,name,department,design_status,operational_status',order:'id.asc'}});if(!Array.isArray(rows)||rows.length!==30||rows.some(x=>x.operational_status!=='disabled'))throw new Error('Unexpected catalog status');services=rows;renderCatalog();}catch{services=[];$('catalog-status').textContent=say('Orodha haipatikani sasa. Hakuna huduma inayoweza kuagizwa.','Catalog unavailable. No service can be ordered.');renderCatalog();}}
function setControls(){for(const id of ['contact-form','inquiry-form'])for(const el of $(id).elements)el.disabled=!account||!selected||(id==='inquiry-form'&&!services.some(s=>s.design_status==='approved'));}
function setPane(pane){
  if(pane==='founder'&&!founder)pane='business';
  for(const name of ['business','academy','founder']){$(name+'-pane').hidden=name!==pane;$(name+'-tab').setAttribute('aria-pressed',String(name===pane));}
  if(pane==='academy')loadGoals().catch(fail);
  if(pane==='founder')loadFounder().catch(fail);
}
$('business-tab').onclick=()=>setPane('business');$('academy-tab').onclick=()=>setPane('academy');$('founder-tab').onclick=()=>setPane('founder');
async function loadBusinesses(preferred=selected){
  if(!account)return;
  const version=generation;
  const rows=await api.data('tida_businesses',{query:{select:'id,name,industry,owner_id',owner_id:'eq.'+account.id,order:'created_at.asc'}});
  if(version!==generation||!account)return;
  businesses=rows; const select=$('business-select');select.replaceChildren();
  if(!rows.length){const opt=node('option',say('Ongeza biashara kwanza','Add a business first'));opt.value='';select.append(opt);}
  for(const b of businesses){const opt=node('option',b.name);opt.value=b.id;select.append(opt);}
  selected=businesses.some(b=>b.id===preferred)?preferred:(businesses[0]?.id||'');select.value=selected;setControls();await loadBusinessRecords();
}
$('business-select').onchange=()=>{selected=businesses.some(b=>b.id===$('business-select').value)?$('business-select').value:'';setControls();loadBusinessRecords().catch(fail);};
async function loadBusinessRecords(){
  const id=selected,version=generation;
  $('contacts').replaceChildren();$('inquiries').replaceChildren();$('orders').replaceChildren();
  if(!id||!account)return;
  const query={business_id:'eq.'+id,order:'created_at.desc',limit:'100'};
  const [contacts,inquiries,orders]=await Promise.all([api.data('tida_contacts',{query:{...query,select:'id,name,email,stage'}}),api.data('tida_inquiries',{query:{...query,select:'id,service_id,summary,status'}}),api.data('tida_work_orders',{query:{...query,select:'id,service_id,status,scope_version'}})]);
  if(version!==generation||id!==selected||!account)return;
  list('contacts',contacts,r=>[r.name,r.email,r.stage].filter(Boolean).join(' · '),async r=>{await api.data('tida_contacts',{method:'DELETE',query:{id:'eq.'+r.id,business_id:'eq.'+id}});await loadBusinessRecords();});
  list('inquiries',inquiries,r=>r.service_id+' · '+r.summary+' · '+say('Imepokelewa','Received'));list('orders',orders,r=>r.service_id+' · '+r.status+' · v'+r.scope_version);
}
async function loadGoals(){if(!account)return;const version=generation;const rows=await api.data('tida_academy_goals',{query:{select:'id,goal',order:'created_at.desc',limit:'100'}});if(version!==generation||!account)return;list('goals',rows,r=>r.goal,async r=>{await api.data('tida_academy_goals',{method:'DELETE',query:{id:'eq.'+r.id}});await loadGoals();});}
async function loadFounder(){if(!account||!founder)return;const version=generation;const [rows,audit,orders]=await Promise.all([api.data('tida_inquiries',{query:{select:'id,business_id,service_id,summary,created_at',order:'created_at.desc',limit:'100'}}),api.data('tida_audit_events',{query:{select:'action,resource,resource_id,created_at',order:'created_at.desc',limit:'100'}}),api.data('tida_work_orders',{query:{select:'id,service_id,status,scope_version',order:'created_at.desc',limit:'100'}})]);if(version!==generation||!founder)return;list('founder-inquiries',rows,r=>r.service_id+' · '+r.summary+' · '+new Date(r.created_at).toLocaleString());list('founder-orders',orders,r=>r.service_id+' · '+r.status+' · v'+r.scope_version);list('audit',audit,r=>r.action+' · '+r.resource+' · '+new Date(r.created_at).toLocaleString());}
async function openWorkspace(user){
  if(user.phoneVerified!==true)throw Error('Phone not verified');
  generation++;account=user;
  try {
    const profile=await api.data('tida_profiles',{query:{select:'intent,language',user_id:'eq.'+user.id}});
    if(!profile.length)await api.data('tida_profiles',{method:'POST',body:{intent,language:lang}});
    const roles=await api.data('tida_founders',{query:{select:'user_id',user_id:'eq.'+user.id}});
    founder=roles.length===1;
    $('account').textContent=user.email;$('founder-tab').hidden=!founder;
    $('auth').hidden=true;$('phone-area').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;
    setPane(resolvePane(params.has('intent')?intent:(profile[0]?.intent||intent)));
    await loadBusinesses();
    notice('Umeingia.','Signed in.');
  }catch(error){await logout();throw error;}
}
function phoneChallenge(){ $('signin').hidden=true;$('signup-area').hidden=true;$('phone-area').hidden=false;$('phone-form').hidden=false;$('otp-form').hidden=true;$('logout').hidden=false;notice('Thibitisha namba yako kabla ya kufungua dashboard.','Verify your phone before accessing your dashboard.');}
busyForm('signin',async(input,form)=>{
  const user=config.smsOnboardingEnabled===true?await api.startSignIn(input.email,input.password):await api.signIn(input.email,input.password);
  form.reset();if(user.phoneVerified===true)await openWorkspace(user);else phoneChallenge();
});
busyForm('signup',async(input,form)=>{const user=await api.startSignup(input.email,input.password);form.reset();if(user.phoneVerified===true)await openWorkspace(user);else phoneChallenge();});
busyForm('phone-form',async(input,form)=>{await api.requestPhoneOtp(input.phone.trim());form.reset();form.hidden=true;$('otp-form').hidden=false;notice('Ombi la OTP limekubaliwa. Angalia simu yako.','OTP request accepted. Check your phone.');});
busyForm('otp-form',async(input,form)=>{const user=await api.confirmPhoneOtp(input.otp);form.reset();await openWorkspace(user);});
async function logout(){
  generation++;account=null;founder=false;selected='';businesses=[];
  for(const id of ['contacts','inquiries','goals','founder-inquiries','founder-orders','orders','audit','business-select'])$(id).replaceChildren();
  $('account').textContent='';$('auth').hidden=false;$('signin').hidden=false;$('signup-area').hidden=config.smsOnboardingEnabled!==true;$('phone-area').hidden=true;$('otp-form').hidden=true;$('workspace').hidden=true;$('logout').hidden=true;$('founder-tab').hidden=true;
  for(const id of ['business-form','contact-form','inquiry-form','goal-form','signup','phone-form','otp-form'])$(id).reset();
  setControls();await api.signOut();
}
$('logout').onclick=async()=>{try{await logout();notice('Umetoka.','Signed out.');}catch{notice('Kikao cha kifaa hiki kimefutwa.','This device session has been cleared.');}};
busyForm('business-form',async(input,form)=>{const rows=await api.data('tida_businesses',{method:'POST',body:{name:input.name.trim(),industry:input.industry.trim()}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadBusinesses(rows[0].id);notice('Biashara imehifadhiwa.','Business saved.');});
busyForm('contact-form',async(input,form)=>{if(!selected)throw Error('No business');const rows=await api.data('tida_contacts',{method:'POST',body:{business_id:selected,name:input.name.trim(),email:input.email.trim(),stage:input.stage}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadBusinessRecords();notice('Mawasiliano yamehifadhiwa.','Contact saved.');});
busyForm('inquiry-form',async(input,form)=>{if(!selected||!services.some(s=>s.id===input.service&&s.design_status==='approved'))throw Error('Unavailable');const rows=await api.data('tida_inquiries',{method:'POST',body:{business_id:selected,service_id:input.service,summary:input.summary.trim()}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadBusinessRecords();notice('Hitaji limehifadhiwa. Hakuna oda au malipo.','Interest recorded. No order or payment.');});
busyForm('goal-form',async(input,form)=>{const rows=await api.data('tida_academy_goals',{method:'POST',body:{goal:input.goal.trim()}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadGoals();notice('Lengo limehifadhiwa.','Goal saved.');});
$('signin-fields').disabled=config.smsOnboardingEnabled!==true;$('signup-area').hidden=config.smsOnboardingEnabled!==true;translate();setControls();loadCatalog();loadPreviews();
