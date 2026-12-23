import {createHmac,timingSafeEqual} from 'node:crypto';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const origin='https://sms.ehub.co.tz',path='/api/v1/sms/send';
const hmac=(key,body,encoding='hex')=>createHmac('sha256',key).update(body).digest(encoding);
// Standard Webhooks v1 HMAC; exact raw body bytes. Reject stale, malformed, or unsigned requests.
export function verifySmsHook({raw,headers,secret,now=Math.floor(Date.now()/1000)}){
 if(!Buffer.isBuffer(raw)||raw.length<1||raw.length>32768||typeof secret!=='string'||!secret.startsWith('v1,whsec_'))throw Error('Invalid hook');
 const id=headers.get('webhook-id'),ts=headers.get('webhook-timestamp'),signature=headers.get('webhook-signature'),encoded=secret.slice('v1,whsec_'.length);
 if(!id||!/^[A-Za-z0-9_-]{1,200}$/.test(id)||!ts||!/^\d{1,11}$/.test(ts)||!signature||!Number.isSafeInteger(now)||Math.abs(now-Number(ts))>300||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('Invalid signature');
 const key=Buffer.from(encoded,'base64');if(key.length<32)throw Error('Invalid secret');
 const expected=createHmac('sha256',key).update(id+'.'+ts+'.').update(raw).digest();
 if(!signature.split(' ').some(x=>{const [v,s]=x.split(',');if(v!=='v1'||!/^[A-Za-z0-9+/]+={0,2}$/.test(s||''))return false;const got=Buffer.from(s,'base64');return got.length===expected.length&&timingSafeEqual(expected,got);}))throw Error('Invalid signature');
 const event=JSON.parse(raw.toString('utf8')),user=event?.user,otp=event?.sms?.otp;
 // The signed payload's phone is the only destination; never accept a caller-supplied alternate number.
 const phone=typeof user?.phone==='string'?user.phone.replace(/^\+/,''):'';
 if(!UUID.test(user?.id||'')||user?.is_anonymous===true||!/^255[67]\d{8}$/.test(phone)||typeof otp!=='string'||!/^\d{6}$/.test(otp))throw Error('Unsupported SMS payload');
 return {id,phone,otp};
}
export function smsIdentity(token,event,raw){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid scoped token');return {hook:hmac(token,'hook:'+event.id),payload:hmac(token,raw),recipient:hmac(token,'recipient:'+event.phone)};}
export async function sendEhubOtp({phone,otp,apiKey,secret,senderId,now=Math.floor(Date.now()/1000),fetcher=fetch}){
 if(typeof apiKey!=='string'||!apiKey.startsWith('sk_')||typeof secret!=='string'||!secret||!UUID.test(senderId||'')||!/^255[67]\d{8}$/.test(phone)||!/^\d{6}$/.test(otp))throw Error('SMS provider config unavailable');
 // One GSM-compatible SMS. Supabase owns OTP generation and verification.
 const body=JSON.stringify({to:phone,message:'TIDA TZ: OTP yako ni '+otp+'. Usimpe mtu yeyote code hii.',sender_id:senderId});
 const ts=String(now),sig=hmac(secret,[ts,'POST',path,body].join('\n'));
 const response=await fetcher(origin+path,{method:'POST',body,headers:{Authorization:'Bearer '+apiKey,'X-Timestamp':ts,'X-Signature':sig,'Content-Type':'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error('SMS provider request failed');
 const x=await response.json();
 if(x?.success!==true||!UUID.test(x?.data?.message_id||'')||x.data.to?.replace(/^\+/,'')!==phone||!['sent','delivered'].includes(x.data.status)||x.data.parts!==1)throw Error('Unverified SMS acknowledgment');
 return x.data.message_id;
}
