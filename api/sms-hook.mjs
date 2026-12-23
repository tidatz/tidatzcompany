import {createHmac} from 'node:crypto';
import {verifySmsHook,smsIdentity,sendEhubOtp} from '../src/integrations/ehub-sms.mjs';
import {config} from '../dashboard/config.mjs';
const response=(status,error)=>new Response(JSON.stringify(error?{error:{http_code:status,message:error}}:{}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function rawBody(request){const reader=request.body?.getReader();if(!reader)throw Error('Missing body');const parts=[];let length=0;try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>32768){await reader.cancel();throw Error('Body too large');}parts.push(Buffer.from(value));}}finally{reader.releaseLock();}return Buffer.concat(parts);}
export function createSmsHandler({env=process.env,fetcher=fetch,now=()=>Math.floor(Date.now()/1000)}={}){
 return async function handler(request){
  if(request.method!=='POST')return response(405,'Method not allowed');
  if(env.TIDA_SMS_HOOK_ENABLED!=='true'||!env.SUPABASE_SMS_HOOK_SECRET||!env.TIDA_SMS_BUDGET_TOKEN||!env.EHUB_API_KEY||!env.EHUB_API_SECRET||!env.EHUB_SENDER_ID)return response(503,'SMS provider not available');
  let event,ident;
  try{const raw=await rawBody(request);event=verifySmsHook({raw,headers:request.headers,secret:env.SUPABASE_SMS_HOOK_SECRET,now:now()});ident=smsIdentity(env.TIDA_SMS_BUDGET_TOKEN,event,raw);}catch{return response(401,'Invalid hook');}
  async function rpc(name,body){const r=await fetcher(config.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({p_token:env.TIDA_SMS_BUDGET_TOKEN,p_hook:ident.hook,p_payload:ident.payload,...body}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(1800)});if(!r.ok)throw Error('Quota unavailable');return r.json();}
  try{
   const reserve=await rpc('tida_reserve_sms',{p_recipient:ident.recipient});
   if(reserve==='already-accepted')return response(200);
   if(reserve!=='reserved')return response(429,'SMS quota or readiness gate closed');
   let receipt=null;
   try{const id=await sendEhubOtp({phone:event.phone,otp:event.otp,apiKey:env.EHUB_API_KEY,secret:env.EHUB_API_SECRET,senderId:env.EHUB_SENDER_ID,now:now(),fetcher});receipt=createHmac('sha256',env.TIDA_SMS_BUDGET_TOKEN).update('receipt:'+id).digest('hex');}catch{}
   const finished=await rpc('tida_finish_sms',{p_receipt:receipt});
   return receipt&&finished===true?response(200):response(503,'SMS delivery not verified');
  }catch{return response(503,'SMS delivery not verified');}
 };
}
// Web-standard runtime request parsing keeps exact bytes for signature verification.
export const POST=createSmsHandler();
export function GET(){return response(405,'Method not allowed');}
