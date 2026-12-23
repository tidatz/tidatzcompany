import {readFileSync} from 'node:fs';
const decisions=JSON.parse(readFileSync(new URL('../docs/approved-decisions.json',import.meta.url)));
const foundation={
 'D001.identity':['partial','index.html; dashboard/index.html','Public production smoke test; full content/accessibility regression'],
 'D001.operations':['locked','db/oms-foundation.sql; db/oms-transitions.sql; db/runtime-settlement.sql; db/request-workflows.sql; src/oms-policy.mjs; src/service-planner.mjs','AI provider, live worker, actual service integrations, artifact and recovery evidence'],
 'D001.aiProvider':['locked','db/foundation.sql; db/oms-foundation.sql','User instructed no AI activation; verify provider and bounded budget before execution'],
 'D004.paymentProvider':['blocked','db/snippe-reconciliation.sql; db/payment-intents.sql; src/integrations/snippe.mjs; tests/snippe.test.mjs','Credentials, authorized runtime/endpoint and real provider test; no transactions authorized'],
 'D002.registration':['blocked','db/sms-auth-gate.sql; dashboard/index.html; dashboard/api.mjs; tests/sms-onboarding.test.mjs','Configure and verify SMS, secure recovery and real signup'],
 'D002.authenticationAmendment':['blocked','db/sms-auth-gate.sql; db/sms-runtime.sql; api/sms-hook.mjs; db/sms-runtime-regression.sql; tests/ehub-sms.test.mjs; tests/sms-onboarding.test.mjs','eHub credentials, Sender ID and hook configuration; capped SMS approval; actual phone OTP; secure recovery; Founder MFA'],
 'D002.landing':['partial','index.html; dashboard/api.mjs; tests/dashboard-api.test.mjs','Authenticated end-to-end flow after SMS readiness'],
 'D002.businesses':['partial','db/foundation.sql; db/foundation-regression.sql; dashboard/dashboard.mjs','Production authenticated browser CRUD and role/tenant tests'],
 'D002.activation':['partial','dashboard/index.html; execution lock','Production account access verified; no charge for dashboard'],
 'D002.dashboard':['partial','dashboard/index.html; dashboard/dashboard.mjs','Authenticated Business/Academy switching; actual Academy content not implemented'],
 'D004.catalog':['partial','src/service-catalog.mjs; db/foundation.sql; tests/service-catalog.test.mjs; db/foundation-regression.sql','Trusted per-service evidence, pricing, founder activation and end-to-end readiness'],
 'D004.diagnosis':['partial','db/request-workflows.sql; dashboard/index.html; dashboard/request-client.mjs','Actual diagnostic engine and verified recommendations require AI/provider and evidence'],
 'D004.ordering':['partial','public.tida_inquiries; public.tida_work_orders; db/request-workflows.sql; db/request-regression.sql; dashboard/request-client.mjs; db/oms-transitions.sql; src/service-planner.mjs','Authenticated browser onboarding and request verification; AI diagnosis, quote/scope acceptance, real execution evidence'],
};
function walk(obj,prefix=''){return Object.entries(obj).flatMap(([k,v])=>v!==null&&typeof v==='object'?walk(v,prefix+k+'.'):[[prefix+k,v]]);}
export function buildMatrix(){return walk(decisions).map(([id,value])=>{
  let evidence=foundation[id];
  if(!evidence&&/^D003\.portfolio\.(marketing|technology|creative)$/.test(id))evidence=['partial','src/service-catalog.mjs; public.tida_service_catalog','Complete commercial and execution models and service acceptance'];
  if(!evidence&&/^(DM|TS|BC)\d+\.(catalog|availability)$/.test(id)&&value==='readiness')evidence=['locked','public.tida_service_catalog; tests/service-catalog.test.mjs','Complete individual readiness evidence and end-to-end execution'];
  if(id==='BC10.designApproval')evidence=['awaiting-approval','public.tida_service_catalog (review status)','Record BC10 design decisions and all acceptance gates'];
  const [status,implementation,acceptance]=evidence??['not-verified','','Implement decision semantics, tests and production evidence'];
  return {id,value,status,implementation,acceptance};
});}
export function toTSV(rows=buildMatrix()){return ['id\tdecision\tstatus\timplementation evidence\tacceptance outstanding',...rows.map(r=>[r.id,r.value,r.status,r.implementation,r.acceptance].map(String).join('\t'))].join('\n')+'\n';}
