import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
// Docs: https://docs.snippe.sh/docs/2026-01-25/webhooks
// Server-only reconciliation adapter; no create-payment, refund or payout API is exposed.
const version='2026-01-25';
const events=new Set(['payment.completed','payment.failed','payment.voided','payment.expired']);
const reference=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
export function verifySnippeEvent({rawBody,headers,signingKey,nowSeconds=Math.floor(Date.now()/1000)}={}){
 if(typeof signingKey!=='string'||!signingKey.trim())throw new Error('Signing key unavailable');
 if(!Buffer.isBuffer(rawBody)||rawBody.length===0||rawBody.length>65536)throw new Error('Invalid webhook body');
 const ts=headers?.['x-webhook-timestamp'],sig=headers?.['x-webhook-signature'];
 if(typeof ts!=='string'||!/^\d{1,11}$/.test(ts)||typeof sig!=='string'||!/^([0-9a-f]{64})$/i.test(sig))throw new Error('Missing or invalid signature');
 const time=Number(ts);
 if(!Number.isSafeInteger(nowSeconds)||nowSeconds-time>300||time-nowSeconds>30)throw new Error('Timestamp out of bounds');
 const calculated=createHmac('sha256',signingKey).update(ts+'.').update(rawBody).digest();
 if(!timingSafeEqual(calculated,Buffer.from(sig,'hex')))throw new Error('Signature mismatch');
 const event=JSON.parse(rawBody.toString('utf8')),data=event?.data;
 if(event?.api_version!==version||!events.has(event.type)||!reference(event.id)||!reference(data?.reference))throw new Error('Unsupported event format');
 if(headers['x-webhook-event']!==undefined&&headers['x-webhook-event']!==event.type)throw new Error('Event type mismatch');
 return Object.freeze({eventId:event.id,type:event.type,reference:data.reference,amountTzs:data.amount?.value,currency:data.amount?.currency,orderId:data.metadata?.order_id,status:data.status,digest:createHash('sha256').update(rawBody).digest('hex')});
}
export async function getSnippeStatus({enabled,apiKey,paymentReference,fetcher=fetch}){
 if(enabled!==true||typeof apiKey!=='string'||!apiKey.startsWith('snp_'))throw new Error('Payment integration locked or credential unavailable');
 if(!reference(paymentReference))throw new Error('Invalid payment reference');
 const response=await fetcher('https://api.snippe.sh/v1/payments/'+encodeURIComponent(paymentReference),{method:'GET',headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error('Status not verified');
 const result=await response.json();
 if(result?.status!=='success'||result?.code!==200||result?.data?.reference!==paymentReference||result?.data?.api_version!==version)throw new Error('Unexpected provider response');
 return {reference:result.data.reference,status:result.data.status,currency:result.data.amount?.currency,amountTzs:result.data.amount?.value};
}
// expected is loaded from a trusted persisted payment intent, never webhook metadata alone.
// The currency conversion into whole TZS must be explicit at the caller.
export function reconcileSnippePayment({event,providerStatus,expected}={}){
 if(!event||!providerStatus||!expected||!reference(expected.reference)||typeof expected.orderId!=='string'||!Number.isSafeInteger(expected.amountTzs)||expected.amountTzs<=0||expected.currency!=='TZS')return {verified:false,reason:'invalid-expected-intent'};
 if(event.type!=='payment.completed'||event.status!=='completed'||providerStatus.status!=='completed')return {verified:false,reason:'not-completed'};
 if(event.reference!==expected.reference||providerStatus.reference!==expected.reference||event.orderId!==expected.orderId)return {verified:false,reason:'order-reference-mismatch'};
 if(event.currency!=='TZS'||providerStatus.currency!=='TZS'||event.amountTzs!==expected.amountTzs||providerStatus.amountTzs!==expected.amountTzs)return {verified:false,reason:'amount-or-currency-mismatch'};
 return {verified:true,requiresAtomicPersistence:true,eventId:event.eventId,eventDigest:event.digest,providerReference:expected.reference,orderId:expected.orderId,amountTzs:expected.amountTzs,currency:'TZS'};
}
