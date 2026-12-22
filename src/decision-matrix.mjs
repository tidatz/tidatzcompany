import {readFileSync} from 'node:fs';
const decisions=JSON.parse(readFileSync(new URL('../docs/approved-decisions.json',import.meta.url)));
const foundation={
 'D001.identity':['partial','index.html; dashboard/index.html','Public production smoke test; full content/accessibility regression'],
 'D001.operations':['locked','db/foundation.sql; db/sms-auth-gate.sql','AI providers, workers, authorization, approval, budget, quality, recovery and production execution'],
 'D002.registration':['blocked','db/sms-auth-gate.sql; dashboard/index.html','Configure and verify SMS, secure signup/recovery'],
 'D002.authenticationAmendment':['blocked','db/sms-auth-gate.sql; db/foundation-regression.sql','Provider; phone confirmations; real SMS OTP; secure recovery; Founder MFA'],
 'D002.landing':['partial','index.html; dashboard/api.mjs; tests/dashboard-api.test.mjs','Authenticated end-to-end flow after SMS readiness'],
 'D002.businesses':['partial','db/foundation.sql; db/foundation-regression.sql; dashboard/dashboard.mjs','Production authenticated browser CRUD and role/tenant tests'],
 'D002.activation':['partial','dashboard/index.html; execution lock','Production account access verified; no charge for dashboard'],
 'D002.dashboard':['partial','dashboard/index.html; dashboard/dashboard.mjs','Authenticated Business/Academy switching; actual Academy content not implemented'],
 'D004.catalog':['partial','src/service-catalog.mjs; db/foundation.sql; tests/service-catalog.test.mjs; db/foundation-regression.sql','Trusted per-service evidence, pricing, founder activation and end-to-end readiness'],
 'D004.ordering':['partial','public.tida_inquiries; dashboard/dashboard.mjs','Full order and AI consultation, scope, quote, payment, risk approval'],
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
