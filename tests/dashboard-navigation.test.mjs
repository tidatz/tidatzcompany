import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sections,resolveRoute,routeURL,canWrite} from '../dashboard/navigation.mjs';
const html=readFileSync(new URL('../dashboard/index.html',import.meta.url),'utf8');
test('one public account portal, distinct intent-based customer dashboards',()=>{
 assert.equal(resolveRoute('').view,'account');
 assert.equal(resolveRoute('?intent=academy').view,'academy');
 assert.equal(resolveRoute('?intent=income').view,'academy');
 assert.equal(resolveRoute('?intent=idea').view,'business');
 assert.equal(resolveRoute('?view=business&section=crm').section,'crm');
 assert.equal(resolveRoute('?view=academy&section=crm').section,'overview');
 assert.equal(resolveRoute('?view=services').section,'services');
});
test('founder route fails closed without both account and server-verified role',()=>{
 for(const auth of [{},{account:true},{founder:true}]) {
   const r=resolveRoute('?view=founder&section=audit&founder=true',auth);
   assert.equal(r.view,'account');assert.equal(r.denied,true);
 }
 assert.equal(resolveRoute('?view=founder&section=audit',{account:true,founder:true}).section,'audit');
});
test('public preview, unverified account and missing tenant never enable mutations',()=>{
 assert.equal(resolveRoute('?view=business').preview,true);
 for(const auth of [{},{account:{phoneVerified:false},smsReady:true},{account:{phoneVerified:true},smsReady:false},{account:{phoneVerified:true},smsReady:true,requiresBusiness:true}])assert.equal(canWrite(auth),false);
 assert.equal(canWrite({account:{phoneVerified:true},smsReady:true,requiresBusiness:true,selected:'test-tenant'}),true);
});
test('all routes have a real hidden-by-default page, public forms fail closed',()=>{
 for(const [view,pages] of Object.entries(sections))if(view!=='account')for(const page of pages)assert.ok(html.includes('data-page="'+view+'/'+page+'" hidden'),view+'/'+page);
 for(const id of ['signin','signup-area','phone-area','business-form','contact-form','inquiry-form','goal-form','founder-tab'])assert.match(html,new RegExp('id="'+id+'"[^>]* hidden'));
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,v,s] of html.matchAll(/data-route="([^/"]+)\/([^"]+)"/g))assert.ok(sections[v]?.includes(s),v+'/'+s);
});
test('route URL carries language and intent but never any permission',()=>{
 const url=routeURL('academy','goals','academy','sw');
 assert.equal(resolveRoute(url.split('?')[1]).view,'academy');
 assert.ok(!url.includes('role')&&!url.includes('token'));
});
test('master architecture workspaces cover operational and reserved routes without public Founder access',()=>{
 for(const p of ['brand','integrations','reports','approvals','marketing','technology','creative'])assert.equal(resolveRoute('?view=business&section='+p).section,p);
 for(const p of ['readiness','queue','customers','risk','quality','cost','providers','policies']){assert.equal(resolveRoute('?view=founder&section='+p).view,'account');assert.equal(resolveRoute('?view=founder&section='+p,{account:true,founder:true}).section,p)}
 for(const p of ['lesson','progress','certificates'])assert.equal(resolveRoute('?view=academy&section='+p).section,p);
 assert.doesNotMatch(html,/hero-brand/);
 assert.match(html,/id="knowledge-form" hidden/);
 assert.match(html,/id="connection-form" hidden/);
});

test('commercial navigation hides internal operations from public guests and retains private routes',async()=>{
 const {dashboardNavigation,isPublicDashboardPage}=await import('../dashboard/navigation.mjs');
 assert.deepEqual(dashboardNavigation('business'),{primary:['overview','services'],secondary:[]});
 assert.deepEqual(dashboardNavigation('academy'),{primary:['overview','learning'],secondary:[]});
 assert.deepEqual(dashboardNavigation('founder'),{primary:[],secondary:[]});
 const business=dashboardNavigation('business',{account:true});assert.deepEqual(business.primary,['overview','services','projects','deliverables','billing']);
 for(const path of ['crm','brand','integrations','reports','approvals','businesses'])assert.ok(business.secondary.includes(path));
 assert.equal(isPublicDashboardPage('business','services'),true);assert.equal(isPublicDashboardPage('academy','learning'),true);assert.equal(isPublicDashboardPage('founder','overview'),false);assert.equal(isPublicDashboardPage('business','projects'),false);
 assert.match(html,/id="visitor-workspace"[^>]* hidden/);
});
