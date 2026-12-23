import {config} from './config.mjs';
import {createClient} from './api.mjs';
import {resolveRoute,routeURL,canWrite,sections} from './navigation.mjs';
import {createInquiryInput,sameRequest} from './request-client.mjs';
const api=createClient(config),$=id=>document.getElementById(id);
let lang='sw',account=null,founder=false,pending=false,businesses=[],selected='',services=null,previews={},generation=0,tenantGeneration=0,route;
const params=new URLSearchParams(location.search);
try{lang=params.get('lang')==='en'?'en':params.get('lang')==='sw'?'sw':localStorage.getItem('lang')==='en'?'en':'sw';}catch{}
let intent=resolveRoute(location.search).intent,requestOptions=null,pendingRequest=null,optionService='';
const say=(sw,en)=>lang==='sw'?sw:en;
const nav={
 business:{overview:['Muhtasari','Overview','Biashara zako na safari ya huduma zako.','Your businesses and service journey.'],businesses:['Biashara','Businesses','Simamia biashara nyingi kwa akaunti moja.','Manage multiple businesses with one account.'],crm:['CRM','CRM','Simamia mawasiliano ya biashara iliyochaguliwa.','Manage contacts for the selected business.'],services:['Huduma','Services','Chagua huduma kulingana na utayari wake na mahitaji ya biashara yako.','Explore services according to readiness and your business needs.'],projects:['Oda na miradi','Orders & projects','Fuatilia mahitaji, wigo, kazi na idhini.','Track interests, scope, work and approvals.'],deliverables:['Makabidhiano','Deliverables','Pokea rekodi za kazi zilizothibitishwa.','View verified delivery records.'],billing:['Malipo','Billing','Hali ya mfumo wa malipo.','Payment system availability.']},
 academy:{overview:['Muhtasari','Overview','Safari yako ya kujenga ujuzi wa kidigitali.','Your digital skills learning journey.'],goals:['Malengo','Learning goals','Panga malengo unayotaka kufikia.','Plan the skills and outcomes you want to achieve.'],learning:['Mafunzo','Learning programs','Upatikanaji wa mafunzo na programu za Academy.','Availability of Academy courses and programs.']},
 founder:{overview:['Muhtasari','Overview','Uangalizi wa AI OMS na rekodi halisi za uendeshaji.','AI OMS oversight and verified operational records.'],inquiries:['Mahitaji','Customer interests','Mahitaji ya huduma za wateja.','Customer service interests.'],orders:['Oda','Orders','Uangalizi wa kazi zilizosajiliwa.','Oversight of recorded work.'],audit:['Ukaguzi','Audit log','Rekodi za shughuli zilizohifadhiwa.','Recorded activity history.']}
};
let records={businesses:null,contacts:null,inquiries:null,orders:null,deliverables:null,goals:null,founderInquiries:null,founderOrders:null,audit:null};
function node(tag,value,cls){const el=document.createElement(tag);if(value!==undefined)el.textContent=String(value);if(cls)el.className=cls;return el;}
function notice(sw,en,error=false){$('notice').textContent=say(sw,en);$('notice').dataset.error=String(error);$('notice').hidden=false;}
function fail(error){notice(error?.status===401?'Kikao kimeisha. Toka na uingie tena.':'Ombi halijakamilika. Jaribu tena.',error?.status===401?'Session expired. Sign out and sign in again.':'Request failed. Try again.',true);}
function navigate(view,section,{replace=false}={}){
 const next=resolveRoute(routeURL(view,section,intent,lang).split('?')[1],{account:!!account,founder});
 history[replace?'replaceState':'pushState'](null,'',routeURL(next.view,next.section,intent,lang));
 route=next;renderRoute();
}
function readRoute(){route=resolveRoute(location.search,{account:!!account,founder});if(route.denied)history.replaceState(null,'',routeURL('account','sign-in',intent,lang));renderRoute();}
function translate(){document.documentElement.lang=lang;$('language').textContent=lang==='sw'?'EN':'SW';document.querySelectorAll('[data-en][data-sw]').forEach(el=>el.textContent=el.dataset[lang]);renderRoute();renderRecords();renderCatalog();}
$('language').onclick=()=>{lang=lang==='sw'?'en':'sw';try{localStorage.setItem('lang',lang);}catch{}history.replaceState(null,'',routeURL(route.view,route.section,intent,lang));translate();};
$('account-link').onclick=()=>navigate('account','sign-in');
$('choose-business').onclick=()=>{intent='business';navigate('business','overview');};
$('choose-academy').onclick=()=>{intent='academy';navigate('academy','overview');};
document.addEventListener('click',event=>{const el=event.target.closest('[data-route]');if(!el)return;const [view,section]=el.dataset.route.split('/');if(!Object.hasOwn(sections,view)||!sections[view].includes(section))return;event.preventDefault();if(view==='business'||view==='academy')intent=view;navigate(view,section);});
window.addEventListener('popstate',()=>{const p=new URLSearchParams(location.search);intent=resolveRoute(location.search).intent;if(['en','sw'].includes(p.get('lang')))lang=p.get('lang');readRoute();translate();});
function renderRoute(){
 if(!route)return;
 const {view,section}=route,portal=view==='account';
 if(view==='founder'&&(!account||!founder)){navigate('account','sign-in',{replace:true});return;}
 $('portal').hidden=!portal;$('workspace').hidden=portal;
 $('account-link').hidden=portal;$('logout').hidden=!account&&!pending;
 $('auth-lock').hidden=config.smsOnboardingEnabled===true||!!account||pending;
 $('signin').hidden=config.smsOnboardingEnabled!==true||!!account||pending;
 $('signin-fields').disabled=config.smsOnboardingEnabled!==true||!!account||pending;
 $('signup-area').hidden=config.smsOnboardingEnabled!==true||!!account||pending;
 $('phone-area').hidden=!pending;$('signed-in').hidden=!account;
 $('account-email').textContent=account?.email||'';
 $('choose-business').dataset.recommended=String(!['academy','income'].includes(intent));$('choose-academy').dataset.recommended=String(['academy','income'].includes(intent));
 $('founder-tab').hidden=!account||!founder;
 if(!portal){
   $('preview-banner').hidden=!!account;
   for(const v of ['business','academy','founder'])$(v+'-tab').setAttribute('aria-current',String(view===v));
   const name=view==='founder'?'Founder Dashboard':view==='academy'?'Academy Dashboard':'Business Dashboard';
   $('workspace-label').textContent=name;
   const item=nav[view][section],label=say(item[0],item[1]);
   $('section-label').textContent=label;$('page-title').textContent=label;$('page-description').textContent=say(item[2],item[3]);
   $('tenant-control').hidden=view!=='business';
   const n=$('section-nav');n.replaceChildren();
   for(const [s,v] of Object.entries(nav[view])){const b=node('button',say(v[0],v[1]),'nav-item');b.type='button';b.dataset.route=view+'/'+s;if(s===section)b.setAttribute('aria-current','page');n.append(b);}
   document.querySelectorAll('[data-page]').forEach(el=>{el.hidden=el.dataset.page!==view+'/'+section;});
   document.title='TIDA TZ | '+name+' · '+label;
 }else{
   document.querySelectorAll('[data-page]').forEach(el=>el.hidden=true);
   document.title='TIDA TZ | '+say('Akaunti','Account');
 }
 setControls();
}
function writable(requiresBusiness=false){return canWrite({account,selected,requiresBusiness,smsReady:config.smsOnboardingEnabled});}
function setControls(){
 for(const el of document.querySelectorAll('[data-gate]'))el.hidden=writable(el.dataset.gate==='business');
 for(const [id,business] of [['business-form',false],['contact-form',true],['inquiry-form',true],['goal-form',false]]){
   const form=$(id),enabled=writable(business)&&(id!=='inquiry-form'||(!!requestOptions&&!!services?.some(s=>s.design_status==='approved')));
   form.hidden=!enabled;for(const el of form.elements)el.disabled=!enabled;
 }
 $('business-select').disabled=!account||!businesses.length;
}
function renderCatalog(){
 const dept=$('department').value,search=$('service-search').value.trim().toLowerCase(),root=$('catalog');
 root.replaceChildren();
 if(services===null){$('catalog-status').textContent=say('Inapakia catalog…','Loading catalog…');return;}
 if(services.length===0){$('catalog-status').textContent=say('Catalog haipatikani','Catalog unavailable');root.append(node('p',say('Hakuna huduma inayoweza kuagizwa.','No service can be ordered.'),'gate'));setControls();return;}
 const visible=services.filter(s=>(!dept||s.department===dept)&&(!search||[s.name,s.id,s.department].join(' ').toLowerCase().includes(search)));
 $('catalog-status').textContent=say(visible.length+' huduma',visible.length+(visible.length===1?' service':' services'));
 if(!visible.length)root.append(node('p',say('Hakuna huduma inayolingana na utafutaji.','No matching services.'),'gate'));
 for(const s of visible){
   const card=node('article',undefined,'service');
   card.append(node('small',s.id+' · '+s.department),node('strong',s.name),node('span',s.design_status==='review'?say('Muundo unasubiri idhini','Design awaiting approval'):say('Utekelezaji umezuiwa','Execution disabled'),'status-chip'));
   if(Array.isArray(previews[s.id])){const details=node('details'),summary=node('summary',say('Muhtasari wa workflow','Workflow preview'));details.append(summary);const steps=node('ol');for(const step of previews[s.id])steps.append(node('li',step.title+(step.optional?' · '+say('Hiari','Optional'):'')));details.append(steps);card.append(details);}
   if(writable(true)&&s.design_status==='approved'){const b=node('button',say('Hifadhi hitaji','Record interest'),'text-link');b.type='button';b.onclick=()=>{$('service-select').value=s.id;renderOptions();$('inquiry-form').querySelector('textarea').focus();};card.append(b);}
   root.append(card);
 }
 const select=$('service-select'),current=select.value;select.replaceChildren();
 for(const s of services.filter(s=>s.design_status==='approved')){const opt=node('option',s.name);opt.value=s.id;select.append(opt);}
 if([...select.options].some(o=>o.value===current))select.value=current;
 renderOptions();setControls();
}
$('department').onchange=renderCatalog;$('service-search').oninput=renderCatalog;
async function loadCatalog(){try{const rows=await api.data('tida_service_catalog',{query:{select:'id,name,department,design_status,operational_status',order:'id.asc'}});if(!Array.isArray(rows)||rows.length!==30||rows.some(x=>x.operational_status!=='disabled'||!['approved','review'].includes(x.design_status)))throw Error('Unexpected catalog status');services=rows;}catch{services=[];}renderCatalog();}
function renderOptions(force=false){
 const id=$('service-select').value;
 if(id===optionService&&!force)return;optionService=id;
 const root=$('request-option-list'),opts=requestOptions?.[id]||[];root.replaceChildren();$('request-options').hidden=!opts.length;
 for(const o of opts){const label=node('label',undefined,'check-row'),input=node('input');input.type='checkbox';input.name='optional';input.value=o.key;label.append(input,node('span',o.title));root.append(label);}
 setControls();
}
$('service-select').onchange=()=>renderOptions();
async function loadRequestOptions(){try{const res=await fetch('/dashboard/request-options.json',{cache:'no-store'});if(!res.ok)throw Error('Unavailable');const x=await res.json();if(Object.keys(x).length!==29||!Object.values(x).every(v=>Array.isArray(v)&&v.every(o=>typeof o.key==='string'&&typeof o.title==='string')))throw Error('Invalid options');requestOptions=x;renderOptions(true);}catch{requestOptions=null;}setControls();}
async function loadPreviews(){try{const r=await fetch('/dashboard/service-workflows.json',{cache:'no-store'});if(!r.ok)throw Error('Preview unavailable');previews=await r.json();}catch{previews={};}renderCatalog();}
function count(id,rows,limited=false){$(id).textContent=Array.isArray(rows)?String(rows.length)+(limited&&rows.length===100?'+':''):'—';}
function emptyText(rows,needsTenant=false){if(!account)return say('Data ya akaunti huonekana baada ya uthibitisho.','Account data is visible after verification.');if(needsTenant&&!selected)return say('Ongeza au chagua biashara kwanza.','Add or select a business first.');if(rows===null)return say('Rekodi bado hazijapakiwa.','Records have not been loaded.');return say('Hakuna rekodi bado.','No records yet.');}
function list(id,rows,format,{remove,tenant=false}={}){
 const root=$(id);root.replaceChildren();
 if(!rows?.length){root.append(node('li',emptyText(rows,tenant),'empty'));return;}
 for(const row of rows){const item=node('li'),main=node('div',undefined,'record-main'),value=format(row);main.append(node('strong',Array.isArray(value)?value[0]:value));if(Array.isArray(value)&&value[1])main.append(node('span',value[1],'record-detail'));item.append(main);
   if(remove){const b=node('button',say('Ondoa','Remove'),'button outline');b.type='button';b.onclick=async()=>{if(!confirm(say('Ondoa rekodi hii?','Remove this record?')))return;b.disabled=true;try{await remove(row);}catch(e){fail(e);}finally{b.disabled=false;}};item.append(b);}
   root.append(item);
 }
}
function renderRequests(){
 const root=$('inquiries');root.replaceChildren();
 if(!records.inquiries?.length){root.append(node('p',emptyText(records.inquiries,true),'empty'));return;}
 for(const row of records.inquiries){
   const d=node('details',undefined,'request-item'),summary=node('summary',row.service_id+' · '+row.summary);d.append(summary);
   d.append(node('p',[row.request_state==='withdrawn'?say('Imeondolewa','Withdrawn'):say('Imepokelewa','Received'),row.delivery_preference,row.diagnosis_requested?say('Tathmini imeombwa','Diagnosis requested'):say('Bila tathmini','No diagnosis')].join(' · '),'request-meta'));
   const detail=node('div');d.append(detail);root.append(d);
   let loaded=false;const v=generation,tenant=selected,t=tenantGeneration;
   d.addEventListener('toggle',async()=>{
     if(!d.open||loaded)return;loaded=true;detail.replaceChildren(node('p',say('Inapakia workflow…','Loading workflow…')));
     try{
       const q={inquiry_id:'eq.'+row.id};
       const [steps,events]=await Promise.all([api.data('tida_request_steps',{query:{...q,select:'step_key,position,title,optional,selected,required_evidence,status',order:'position.asc',limit:'50'}}),api.data('tida_request_events',{query:{...q,select:'kind,message,created_at',order:'created_at.desc',limit:'100'}})]);
       if(v!==generation||t!==tenantGeneration||tenant!==selected||!account||!d.isConnected)return;
       detail.replaceChildren(node('h3',say('Hatua zilizopangwa','Planned steps')));
       if(!steps.length)detail.append(node('p',say('Hakuna plan iliyohifadhiwa kwa ombi hili.','No stored plan for this request.'),'empty'));
       const ol=node('ol');for(const step of steps){const li=node('li',step.title);li.append(node('small',step.selected?say('Imepangwa · haijatekelezwa','Planned · not executed'):say('Hiari · haijaombwa','Optional · not requested')));if(step.selected&&Array.isArray(step.required_evidence)){li.append(node('small',say('Ushahidi unaohitajika: ','Required evidence: ')+step.required_evidence.join(', ')));}ol.append(li);}detail.append(ol,node('h3',say('Historia ya ombi','Request history')));
       const history=node('ul',undefined,'request-history');for(const e of events){const li=node('li',e.kind==='submitted'?say('Ombi limepokelewa','Request submitted'):e.kind==='withdrawn'?say('Ombi limeondolewa','Request withdrawn'):e.message);li.append(node('small',new Date(e.created_at).toLocaleString(lang==='sw'?'sw-TZ':'en')));history.append(li);}detail.append(history);
       if(row.request_state==='received'&&writable(true)){
         const f=node('form'),label=node('label',say('Ongeza maelezo','Add information')),input=node('textarea');input.required=true;input.minLength=3;input.maxLength=2000;input.rows=3;label.append(input);const send=node('button',say('Hifadhi maelezo','Save information'),'button primary');send.type='submit';f.append(label,send);
         f.onsubmit=async e=>{e.preventDefault();if(send.disabled||v!==generation||t!==tenantGeneration||tenant!==selected||!writable(true))return;send.disabled=true;try{const result=await api.data('tida_request_events',{method:'POST',body:{inquiry_id:row.id,kind:'information',message:input.value.trim()}});if(!result?.[0]?.id)throw Error('Unverified save');await loadBusinessRecords();notice('Maelezo yamehifadhiwa.','Information saved.');}catch(err){fail(err);send.disabled=false;}};
         const withdraw=node('button',say('Ondoa ombi','Withdraw request'),'button outline request-withdraw');withdraw.type='button';withdraw.onclick=async()=>{if(v!==generation||t!==tenantGeneration||tenant!==selected||!writable(true)||!confirm(say('Ondoa ombi hili? Hii si refund wala kufuta oda.','Withdraw this request? This is not a refund or order cancellation.')))return;withdraw.disabled=true;try{const result=await api.data('tida_request_events',{method:'POST',body:{inquiry_id:row.id,kind:'withdrawn'}});if(!result?.[0]?.id)throw Error('Unverified withdrawal');await loadBusinessRecords();notice('Ombi limeondolewa.','Request withdrawn.');}catch(err){fail(err);withdraw.disabled=false;}};detail.append(f,withdraw);
       }
     }catch(e){if(d.isConnected){detail.replaceChildren(node('p',say('Workflow haikupatikana. Funga na ufungue tena.','Workflow could not be loaded. Close and reopen.'),'empty'));loaded=false;}}
   });
 }
}
function renderRecords(){
 const tenantID=selected,accountID=account?.id;
 const select=$('business-select');select.replaceChildren();
 if(!businesses.length){const opt=node('option',say('Hakuna biashara iliyochaguliwa','No business selected'));opt.value='';select.append(opt);}
 for(const b of businesses){const opt=node('option',b.name);opt.value=b.id;select.append(opt);}select.value=selected;
 count('metric-businesses',records.businesses);count('metric-contacts',records.contacts,true);count('metric-orders',records.orders,true);count('metric-goals',records.goals,true);
 list('business-list',records.businesses,r=>[r.name,r.industry]);
 list('contacts',records.contacts,r=>[r.name,[r.email,r.stage].filter(Boolean).join(' · ')],{tenant:true,remove:writable(true)?async r=>{if(tenantID!==selected||accountID!==account?.id)throw Error('Context changed');await api.data('tida_contacts',{method:'DELETE',query:{id:'eq.'+r.id,business_id:'eq.'+tenantID}});await loadBusinessRecords();}:undefined});
 renderRequests();
 list('orders',records.orders,r=>[r.service_id+' · '+r.status,'v'+r.scope_version+' · '+(r.approvals?.length?r.approvals.map(a=>a.risk+': '+a.decision).join(', '):say('Hakuna idhini iliyorekodiwa','No recorded approvals'))],{tenant:true});
 list('deliverables',records.deliverables,r=>[r.name,r.service_id+' · v'+r.scope_version+' · '+new Date(r.delivered_at).toLocaleDateString(lang==='sw'?'sw-TZ':'en')],{tenant:true});
 list('goals',records.goals,r=>r.goal,{remove:writable()?async r=>{if(accountID!==account?.id)throw Error('Context changed');await api.data('tida_academy_goals',{method:'DELETE',query:{id:'eq.'+r.id}});await loadGoals();}:undefined});
 count('metric-founder-inquiries',founder?records.founderInquiries:null,true);count('metric-founder-orders',founder?records.founderOrders:null,true);count('metric-audit',founder?records.audit:null,true);
 // Never insert founder records into the DOM until the server-confirmed role is present.
 for(const id of ['founder-inquiries','founder-orders','audit'])$(id).replaceChildren();
 if(founder&&account){list('founder-inquiries',records.founderInquiries,r=>[r.service_id+' · '+r.summary,r.request_state+' · '+new Date(r.created_at).toLocaleString()]);list('founder-orders',records.founderOrders,r=>[r.service_id+' · '+r.status,'v'+r.scope_version]);list('audit',records.audit,r=>[r.action+' · '+r.resource,new Date(r.created_at).toLocaleString()]);}
 setControls();renderCatalog();
}
async function loadBusinesses(preferred=selected){
 if(!account)return;const v=generation,owner=account.id;
 const rows=await api.data('tida_businesses',{query:{select:'id,name,industry,owner_id',owner_id:'eq.'+owner,order:'created_at.asc'}});
 if(v!==generation||!account)return;
 businesses=rows;records.businesses=rows;selected=businesses.some(b=>b.id===preferred)?preferred:(businesses[0]?.id||'');renderRecords();await loadBusinessRecords();
}
$('business-select').onchange=()=>{selected=businesses.some(b=>b.id===$('business-select').value)?$('business-select').value:'';loadBusinessRecords().catch(fail);};
async function loadBusinessRecords(){
 const id=selected,v=generation,t=++tenantGeneration;Object.assign(records,{contacts:null,inquiries:null,orders:null,deliverables:null});renderRecords();
 if(!id||!account)return;
 const q={business_id:'eq.'+id,order:'created_at.desc',limit:'100'};
 const [contacts,inquiries,orders]=await Promise.all([api.data('tida_contacts',{query:{...q,select:'id,name,email,stage'}}),api.data('tida_inquiries',{query:{...q,select:'id,business_id,service_id,summary,status,request_state,delivery_preference,diagnosis_requested,workflow_version,optional_steps,client_reference'}}),api.data('tida_work_orders',{query:{...q,select:'id,service_id,status,scope_version'}})]);
 if(v!==generation||t!==tenantGeneration||id!==selected||!account)return;
 let approvals=[],deliverables=[];
 if(orders.length){const order_id='in.('+orders.map(o=>o.id).join(',')+')';[approvals,deliverables]=await Promise.all([api.data('tida_order_approvals',{query:{order_id,select:'id,order_id,scope_version,risk,decision',limit:'500'}}),api.data('tida_order_deliverables',{query:{order_id,select:'id,order_id,scope_version,name,delivered_at',order:'delivered_at.desc',limit:'100'}})]);}
 if(v!==generation||t!==tenantGeneration||id!==selected||!account)return;
 Object.assign(records,{contacts,inquiries,orders:orders.map(o=>({...o,approvals:approvals.filter(a=>a.order_id===o.id&&a.scope_version===o.scope_version)})),deliverables:deliverables.map(d=>({...d,service_id:orders.find(o=>o.id===d.order_id)?.service_id||''}))});renderRecords();
}
async function loadGoals(){if(!account)return;const v=generation;const rows=await api.data('tida_academy_goals',{query:{select:'id,goal',order:'created_at.desc',limit:'100'}});if(v!==generation||!account)return;records.goals=rows;renderRecords();}
async function loadFounder(){if(!account||!founder)return;const v=generation;const [rows,audit,orders]=await Promise.all([api.data('tida_inquiries',{query:{select:'id,business_id,service_id,summary,created_at,request_state,workflow_version',order:'created_at.desc',limit:'100'}}),api.data('tida_audit_events',{query:{select:'action,resource,resource_id,created_at',order:'created_at.desc',limit:'100'}}),api.data('tida_work_orders',{query:{select:'id,service_id,status,scope_version',order:'created_at.desc',limit:'100'}})]);if(v!==generation||!founder||!account)return;Object.assign(records,{founderInquiries:rows,founderOrders:orders,audit});renderRecords();}
function busyForm(id,handler){const f=$(id);f.addEventListener('submit',async event=>{event.preventDefault();const b=f.querySelector('button');if(b.disabled||f.hidden)return;b.disabled=true;const data=Object.fromEntries(new FormData(f));try{await handler(data,f);}catch(e){fail(e);}finally{b.disabled=false;setControls();}});}
async function openWorkspace(user){
 if(!user.phoneVerified||config.smsOnboardingEnabled!==true)throw Error('Verified onboarding required');
 const v=++generation;account=user;pending=false;
 try{const profile=await api.data('tida_profiles',{query:{select:'intent,language',user_id:'eq.'+user.id}});
 if(v!==generation||!account)return;if(!profile.length)await api.data('tida_profiles',{method:'POST',body:{intent,language:lang}});
 const roles=await api.data('tida_founders',{query:{select:'user_id',user_id:'eq.'+user.id}});
 if(v!==generation||!account)return;founder=roles.length===1&&roles[0].user_id===user.id;
 const target=['academy','income'].includes(intent)?'academy':'business';navigate(target,'overview',{replace:true});await Promise.all([loadBusinesses(),loadGoals(),loadFounder()]);notice('Umeingia.','Signed in.');
 }catch(error){if(v===generation)await logout();throw error;}
}
function phoneChallenge(){pending=true;$('phone-form').hidden=false;$('otp-form').hidden=true;navigate('account','sign-in',{replace:true});notice('Thibitisha namba yako kabla ya kufungua dashboard.','Verify your phone before accessing your dashboard.');}
busyForm('signin',async(input,form)=>{if(!config.smsOnboardingEnabled)throw Error('SMS not ready');const user=await api.startSignIn(input.email,input.password);form.reset();if(user.phoneVerified)await openWorkspace(user);else phoneChallenge();});
busyForm('signup',async(input,form)=>{if(!config.smsOnboardingEnabled)throw Error('SMS not ready');const user=await api.startSignup(input.email,input.password);form.reset();if(user.phoneVerified)await openWorkspace(user);else phoneChallenge();});
busyForm('phone-form',async(input,form)=>{await api.requestPhoneOtp(input.phone.trim());form.reset();form.hidden=true;$('otp-form').hidden=false;notice('Ombi la OTP limekubaliwa. Angalia simu yako.','OTP request accepted. Check your phone.');});
busyForm('otp-form',async(input,form)=>{const user=await api.confirmPhoneOtp(input.otp);form.reset();await openWorkspace(user);});
async function logout(){generation++;tenantGeneration++;account=null;founder=false;pending=false;pendingRequest=null;selected='';businesses=[];for(const key of Object.keys(records))records[key]=null;for(const id of ['business-form','contact-form','inquiry-form','goal-form','signin','signup','phone-form','otp-form'])$(id).reset();$('otp-form').hidden=true;renderRecords();navigate('account','sign-in',{replace:true});await api.signOut();}
$('logout').onclick=async()=>{try{await logout();notice('Umetoka.','Signed out.');}catch{notice('Kikao cha kifaa hiki kimefutwa.','This device session has been cleared.');}};
busyForm('business-form',async(input,form)=>{if(!writable())throw Error('Not verified');const rows=await api.data('tida_businesses',{method:'POST',body:{name:input.name.trim(),industry:input.industry.trim()}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadBusinesses(rows[0].id);notice('Biashara imehifadhiwa.','Business saved.');});
busyForm('contact-form',async(input,form)=>{if(!writable(true))throw Error('No business');const rows=await api.data('tida_contacts',{method:'POST',body:{business_id:selected,name:input.name.trim(),email:input.email.trim(),stage:input.stage}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadBusinessRecords();notice('Mawasiliano yamehifadhiwa.','Contact saved.');});
busyForm('inquiry-form',async(input,form)=>{
 if(!writable(true)||!requestOptions||!services?.some(s=>s.id===input.service&&s.design_status==='approved'))throw Error('Unavailable');
 const optionalSteps=new FormData(form).getAll('optional'),candidate=createInquiryInput({businessId:selected,serviceId:input.service,summary:input.summary,delivery:input.delivery,diagnosis:input.diagnosis==='on',optionalSteps,clientReference:crypto.randomUUID()},requestOptions);
 if(!pendingRequest||!sameRequest(pendingRequest,candidate))pendingRequest=candidate;
 const body=pendingRequest;let rows;
 try{rows=await api.data('tida_inquiries',{method:'POST',body});}
 catch(e){if(e.status!==409)throw e;rows=await api.data('tida_inquiries',{query:{business_id:'eq.'+body.business_id,client_reference:'eq.'+body.client_reference,select:'id,business_id,service_id,summary,delivery_preference,diagnosis_requested,optional_steps'}});if(!sameRequest(rows?.[0],body))throw Error('Conflicting request');}
 if(!rows?.[0]?.id)throw Error('Unverified save');
 pendingRequest=null;form.reset();renderOptions(true);await loadBusinessRecords();notice('Hitaji na workflow vimehifadhiwa. Hakuna oda au malipo.','Interest and workflow recorded. No order or payment.');
 navigate('business','projects');
});
busyForm('goal-form',async(input,form)=>{if(!writable())throw Error('Not verified');const rows=await api.data('tida_academy_goals',{method:'POST',body:{goal:input.goal.trim()}});if(!rows?.[0]?.id)throw Error('Unverified save');form.reset();await loadGoals();notice('Lengo limehifadhiwa.','Goal saved.');});
readRoute();translate();renderRecords();loadCatalog();loadPreviews();loadRequestOptions();
