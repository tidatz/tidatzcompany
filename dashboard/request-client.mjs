// Customer preference validation; database templates and RLS remain authoritative.
export function createInquiryInput({businessId,serviceId,summary,delivery,diagnosis,optionalSteps,clientReference},options){
 if(typeof businessId!=='string'||!businessId||typeof serviceId!=='string'||!Object.hasOwn(options,serviceId))throw Error('Unknown service or business');
 const text=typeof summary==='string'?summary.trim():'';
 if(text.length<10||text.length>2000||!['undecided','on-demand','managed','custom'].includes(delivery)||typeof diagnosis!=='boolean')throw Error('Invalid request');
 if(!Array.isArray(optionalSteps)||new Set(optionalSteps).size!==optionalSteps.length||optionalSteps.some(k=>!options[serviceId].some(o=>o.key===k)))throw Error('Invalid option');
 if(typeof clientReference!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(clientReference))throw Error('Missing idempotency identity');
 return {business_id:businessId,service_id:serviceId,summary:text,delivery_preference:delivery,diagnosis_requested:diagnosis,optional_steps:[...optionalSteps],client_reference:clientReference};
}
export function sameRequest(a,b){return a?.business_id===b.business_id&&a.service_id===b.service_id&&a.summary===b.summary&&a.delivery_preference===b.delivery_preference&&a.diagnosis_requested===b.diagnosis_requested&&JSON.stringify(a.optional_steps)===JSON.stringify(b.optional_steps);}
