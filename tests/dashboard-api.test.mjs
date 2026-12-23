import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient,resolvePane} from '../dashboard/api.mjs';
const url='https://example.supabase.co',key='sb_publishable_test_only';
function setup(responses=[]){let calls=[];const fetcher=async(u,o)=>{calls.push({u,o});return new Response(JSON.stringify(responses.shift()??[]),{status:200});};return {client:createClient({url,key,fetcher}),calls};}
test('publishable key only',()=>{assert.throws(()=>createClient({url,key:'secret-service-role'}));assert.throws(()=>createClient({url:'https://evil.example',key}));});
test('catalog has no bearer, cannot be changed',async()=>{const {client,calls}=setup();await client.data('tida_service_catalog');assert.equal(calls[0].o.headers.Authorization,undefined);assert.equal(calls[0].o.headers.apikey,key);assert.throws(()=>client.data('tida_service_catalog',{method:'PATCH'}));});
test('unauthenticated customer data fails closed',async()=>{const {client,calls}=setup();await assert.rejects(client.data('tida_contacts'));assert.equal(calls.length,0);});
test('confirmed sign in verifies user endpoint, uses bearer, then clears token on logout',async()=>{const {client,calls}=setup([{access_token:'test-access'}, {id:'u',email:'u@example.invalid',phone:'+255700000001',phone_confirmed_at:'2026-12-23'},[],[]]);await client.signIn('u@example.invalid','test-password');await client.data('tida_businesses',{query:{owner_id:'eq.u'}});assert.equal(calls[0].u,url+'/auth/v1/token?grant_type=password');assert.equal(calls[1].o.headers.Authorization,'Bearer test-access');assert.equal(calls[2].o.headers.Authorization,'Bearer test-access');assert.equal(calls[2].o.cache,'no-store');await client.signOut();await assert.rejects(client.data('tida_contacts'));});
test('phone-unconfirmed session clears token',async()=>{const {client}=setup([{access_token:'test-access'},{id:'u',email:'u@example.invalid'}]);await assert.rejects(client.signIn('u@example.invalid','test-password'));await assert.rejects(client.data('tida_contacts'));});
test('intent selects Academy or Business; cannot select founder by URL',()=>{assert.equal(resolvePane('academy'),'academy');assert.equal(resolvePane('income'),'academy');assert.equal(resolvePane('founder'),'business');assert.equal(resolvePane('guidance'),'business');});

test('orders, Founder and audit cannot be mutated by browser client',()=>{const {client}=setup();for(const table of ['tida_work_orders','tida_founders','tida_audit_events'])assert.throws(()=>client.data(table,{method:'POST',body:{}}));});
test('new private workspaces deny unauthenticated access and Founder snapshot',async()=>{
 const {client,calls}=setup();
 for(const table of ['tida_knowledge_items','tida_connection_requests','tida_delivery_feedback'])await assert.rejects(client.data(table));
 await assert.rejects(client.founderSnapshot());assert.equal(calls.length,0);
});
test('workspace records are append-only; founder snapshot uses authenticated RPC',async()=>{
 const {client,calls}=setup([{access_token:'test-access'},{id:'u',email:'u@example.invalid',phone:'+255700000001',phone_confirmed_at:'2026-12-23'}, {execution:{enabled:false}}]);
 await client.signIn('u@example.invalid','test-password');
 for(const t of ['tida_knowledge_items','tida_connection_requests','tida_delivery_feedback'])for(const method of ['PATCH','DELETE'])assert.throws(()=>client.data(t,{method}));
 await client.founderSnapshot();assert.equal(calls.at(-1).u,url+'/rest/v1/rpc/tida_founder_snapshot');assert.equal(calls.at(-1).o.headers.Authorization,'Bearer test-access');
});
