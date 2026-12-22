// Deterministic decisions for server-side OMS. Never call providers from this module.
// Snapshot must be loaded by a trusted repository from the database, not supplied by an AI/client.
const risk=Object.freeze({
 research:'low',draft:'low',quality_check:'low',render:'medium',
 publish:'high',ad_change:'high',send_message:'high',deployment:'high',
 payment:'critical',refund:'critical',destructive_change:'critical',
});
const external=new Set(['publish','ad_change','send_message','deployment','payment','refund','destructive_change']);
const gates=['scope','requirements','workflow','integrations','permissions','cost','pricing','quality','recovery','endToEnd'];
const deny=reason=>Object.freeze({allowed:false,reason});
const int=x=>Number.isSafeInteger(x)&&x>=0;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function authorizeJob(job,snapshot,now=Date.now()){
 if(!job||!Object.hasOwn(risk,job.actionType))return deny('unknown-action');
 if(!snapshot||snapshot.executionEnabled!==true)return deny('execution-locked');
 if(snapshot.service?.operationalStatus!=='enabled'||snapshot.service?.designStatus!=='approved'||snapshot.service?.id!==job.serviceId)return deny('service-not-ready');
 if(!gates.every(g=>{
   const e=snapshot.readiness?.[g];
   return e?.verified===true&&typeof e.reference==='string'&&e.reference.trim()&&Number.isFinite(e.verifiedAt)&&e.verifiedAt<=now&&(e.expiresAt==null||(Number.isFinite(e.expiresAt)&&e.expiresAt>now));
 }))return deny('readiness-evidence-missing');
 const order=snapshot.order;
 if(!order||order.id!==job.orderId||order.businessId!==job.businessId||order.serviceId!==job.serviceId||order.scopeVersion!==job.scopeVersion||!['Queued','In Progress'].includes(order.status))return deny('wrong-order-scope');
 if(order.agreementVerified!==true||order.paymentVerified!==true)return deny('agreement-or-payment-unverified');
 const provider=snapshot.provider;
 if(!provider||provider.id!==job.providerId||provider.enabled!==true||provider.verified!==true||!provider.actions?.includes(job.actionType))return deny('provider-not-ready');
 if(!digest(job.actionDigest)||typeof job.idempotencyKey!=='string'||job.idempotencyKey.length<16)return deny('invalid-action-identity');
 if(!int(job.attempts)||!int(job.maxAttempts)||job.maxAttempts<1||job.maxAttempts>3||job.attempts>=job.maxAttempts)return deny('attempt-limit');
 if(snapshot.priorOutcome==='succeeded')return deny('already-completed');
 if(snapshot.priorOutcome==='unknown')return deny('reconcile-unknown-outcome');
 if(job.attempts>0&&external.has(job.actionType)&&provider.idempotencyVerified!==true)return deny('unsafe-retry');
 if(job.actionType==='send_message'&&(snapshot.consentVerified!==true||snapshot.suppressionChecked!==true))return deny('consent-required');
 if(job.actionType==='deployment'&&(snapshot.qualityPassed!==true||snapshot.rollbackVerified!==true))return deny('deployment-tests-required');
 if(['payment','refund'].includes(job.actionType)&&snapshot.financialAuthorityVerified!==true)return deny('financial-authorization-required');
 if(job.actionType==='destructive_change'&&snapshot.recoveryVerified!==true)return deny('recovery-required');
 const level=risk[job.actionType];
 if(level!=='low'){
   const a=snapshot.approval;
   if(a?.decision!=='approved'||a?.scopeVersion!==job.scopeVersion||a?.actionDigest!==job.actionDigest||a?.orderId!==job.orderId||a?.authorityVerified!==true||!Number.isFinite(a.expiresAt)||a.expiresAt<=now)return deny('specific-approval-required');
   if(level==='critical'&&a.actorRole!=='founder')return deny('founder-approval-required');
 }
 const budget=snapshot.budget;
 if(!budget||budget.currency!==job.currency||!int(budget.limitMinor)||!int(budget.spentMinor)||!int(budget.reservedMinor)||!int(job.estimatedCostMinor))return deny('invalid-budget');
 // Avoid overflow and race by subtracting. An atomic database reservation is still mandatory.
 if(budget.spentMinor>budget.limitMinor||budget.reservedMinor>budget.limitMinor-budget.spentMinor||job.estimatedCostMinor>budget.limitMinor-budget.spentMinor-budget.reservedMinor)return deny('budget-exceeded');
 return Object.freeze({allowed:true,risk:level,requiresAtomicReservation:true,requiresProviderEvidence:true});
}
export function classifyOutcome({providerResponseVerified,artifactVerified,qualityPassed,externalAction,receiptVerified,indeterminate}={}){
 if(indeterminate===true)return 'reconcile';
 if(providerResponseVerified!==true)return 'failed';
 if(externalAction===true&&receiptVerified!==true)return 'reconcile';
 if(artifactVerified!==true||qualityPassed!==true)return 'quality-review';
 return 'verified';
}
