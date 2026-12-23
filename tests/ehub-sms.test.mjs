import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifySmsHook,sendEhubOtp} from '../src/integrations/ehub-sms.mjs';
import {createSmsHandler} from '../api/sms-hook.mjs';
const now=1800000000,key=Buffer.alloc(32,7),secret='v1,whsec_'+key.toString('base64'),token='a'.repeat(64);
const event={user:{id:'00000000-0000-4000-8000-000000000001',phone:'+255700000001',is_anonymous:false},sms:{otp:'012345'}};
const raw=Buffer.from(JSON.stringify(event)),id='fixture-hook';
const headers=(body=raw,time=now)=>new Headers({'webhook-id':id,'webhook-timestamp':String(time),'webhook-signature':'v1,'+createHmac('sha256',key).update(id+'.'+time+'.').update(body).digest('base64')});
const req=(body=raw,h=headers())=>new Request('https://example.invalid/api/sms-hook',{method:'POST',body,headers:h});
const env={TIDA_SMS_HOOK_ENABLED:'true',SUPABASE_SMS_HOOK_SECRET:secret,TIDA_SMS_BUDGET_TOKEN:token,EHUB_API_KEY:'sk_test_fixture',EHUB_API_SECRET:'test-only',EHUB_SENDER_ID:'00000000-0000-4000-8000-000000000002'};
test('exact signed raw Supabase hook, reject wrong timestamp, tamper, bad destination',()=>{
 assert.equal(verifySmsHook({raw,headers:headers(),secret,now}).otp,'012345');
 assert.throws(()=>verifySmsHook({raw:Buffer.concat([raw,Buffer.from(' ')]),headers:headers(),secret,now}));
 assert.throws(()=>verifySmsHook({raw,headers:headers(raw,now-301),secret,now}));
 const bad=Buffer.from(JSON.stringify({...event,user:{...event.user,phone:'+15550000000'}}));assert.throws(()=>verifySmsHook({raw:bad,headers:headers(bad),secret,now}));
});
test('eHub signed exact request, one message, no alternate recipients or fake verification',async()=>{
 const fetcher=async(url,opt)=>{assert.equal(url,'https://sms.ehub.co.tz/api/v1/sms/send');assert.equal(opt.headers['X-Signature'],createHmac('sha256','test-only').update([now,'POST','/api/v1/sms/send',opt.body].join('\n')).digest('hex'));const body=JSON.parse(opt.body);assert.equal(body.to,'255700000001');assert.ok(body.message.includes('012345'));assert.equal(body.sender_id,env.EHUB_SENDER_ID);return Response.json({success:true,data:{message_id:'00000000-0000-4000-8000-000000000003',to:body.to,status:'sent',parts:1}});};
 assert.ok(await sendEhubOtp({phone:'255700000001',otp:'012345',apiKey:env.EHUB_API_KEY,secret:env.EHUB_API_SECRET,senderId:env.EHUB_SENDER_ID,now,fetcher}));
});
test('disabled and unauthenticated hooks cannot contact quota or provider',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('Unexpected');};
 assert.equal((await createSmsHandler({env:{},fetcher})(req())).status,503);
 const h=headers();h.set('webhook-signature','v1,wrong');
 assert.equal((await createSmsHandler({env,fetcher,now:()=>now})(req(raw,h))).status,401);assert.equal(calls,0);
});
test('durable quota must reserve before provider; duplicate accepted hook never resends',async()=>{
 for(const decision of ['locked','budget-exhausted','already-accepted']){
 let calls=0;const fetcher=async(u,o)=>{calls++;assert.ok(u.endsWith('/tida_reserve_sms'));assert.ok(!JSON.parse(o.body).p_recipient.includes('255700000001'));return Response.json(decision);};
 const r=await createSmsHandler({env,fetcher,now:()=>now})(req());assert.equal(r.status,decision==='already-accepted'?200:429);assert.equal(calls,1);
 }
});
test('successful mock route records acceptance; uncertain provider error conservatively closes reservation without retry',async()=>{
 for(const success of [true,false]){
 const calls=[];const fetcher=async(u,o)=>{calls.push(u);if(u.endsWith('/tida_reserve_sms'))return Response.json('reserved');if(u.includes('sms.ehub'))return success?Response.json({success:true,data:{message_id:'00000000-0000-4000-8000-000000000004',to:'255700000001',status:'sent',parts:1}}):new Response('',{status:500});assert.ok(u.endsWith('/tida_finish_sms'));assert.equal(typeof JSON.parse(o.body).p_receipt,success?'string':'object');return Response.json(true);};
 const r=await createSmsHandler({env,fetcher,now:()=>now})(req());assert.equal(r.status,success?200:503);assert.equal(calls.length,3);
 }
});
