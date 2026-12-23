export const sections=Object.freeze({
 account:['sign-in'],
 business:['overview','crm','services','projects','approvals','deliverables','brand','integrations','reports','billing','businesses','marketing','technology','creative'],
 academy:['overview','learning','lesson','progress','certificates','goals'],
 founder:['overview','readiness','queue','customers','inquiries','orders','risk','quality','cost','providers','audit','policies']
});
export function resolveRoute(search,{founder=false,account=false}={}){
 const p=new URLSearchParams(search);
 const intent=['business','academy','income','idea','guidance'].includes(p.get('intent'))?p.get('intent'):'business';
 let view=p.get('view');
 if(view==='services'){view='business';p.set('section','services');}
 if(!Object.hasOwn(sections,view))view=(account||p.has('intent'))?(intent==='academy'||intent==='income'?'academy':'business'):'account';
 const denied=view==='founder'&&(!account||!founder);
 if(denied)view='account';
 const section=sections[view].includes(p.get('section'))?p.get('section'):sections[view][0];
 return {view,section,intent,denied,preview:!account&&view!=='account'};
}
export function routeURL(view,section,intent,lang){
 const p=new URLSearchParams({view,section,intent,lang});
 return '/dashboard/?'+p.toString();
}
export function canWrite({account,selected,requiresBusiness=false,smsReady}){
 return smsReady===true&&account?.phoneVerified===true&&(!requiresBusiness||Boolean(selected));
}

// Compact presentation only: legacy routes stay available, permissions are unchanged.
export const primarySections=Object.freeze({business:['overview','services','projects','deliverables','billing'],academy:['overview','learning','lesson','progress','certificates'],founder:['overview','inquiries','orders','customers','cost']});
export function dashboardNavigation(view,{account=false}={}){
 if(!Object.hasOwn(primarySections,view))return {primary:[],secondary:[]};
 if(!account)return {primary:view==='business'?['overview','services']:view==='academy'?['overview','learning']:[],secondary:[]};
 const primary=primarySections[view];
 return {primary,secondary:sections[view].filter(s=>!primary.includes(s)&&!['marketing','technology','creative'].includes(s))};
}
export function isPublicDashboardPage(view,section){return (view==='business'&&section==='services')||(view==='academy'&&section==='learning');}
