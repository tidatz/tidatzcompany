import {compileServicePlan,plannedServices,optionalServiceTasks} from './service-planner.mjs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
// SQL seed is generated from the approved planner, with no private data or provider credentials.
export function buildRequestTemplates(){
 return plannedServices.map(serviceId=>{
  const base={serviceId,businessId:'template-only',scopeReference:'template-only',scopeVersion:1,deliveryModel:'on-demand',budgetMinor:0,currency:'TZS'};
  // All possible options come from the service-specific public plan; the planner refuses unknown keys.
  const mandatory=compileServicePlan(base);
  const opt=optionalServiceTasks(serviceId);
  const full=compileServicePlan({...base,optionalTasks:opt});
  const tasks=full.tasks.map((s,index)=>({key:s.key,position:index+1,title:s.title,action:s.action,provider:s.provider||null,optional:s.optional===true,requiredEvidence:s.evidence}));
  if(mandatory.tasks.length+opt.length!==tasks.length)throw Error('Template mismatch '+serviceId);
  const version=createHash('sha256').update(JSON.stringify(tasks)).digest('hex');
  return {serviceId,version,tasks};
 });
}
export function templatesSQL(){
 const data=JSON.stringify(buildRequestTemplates());
 return "insert into tida_private.request_templates(service_id,version,tasks) select x->>'serviceId', x->>'version', x->'tasks' from jsonb_array_elements($templates$"+data+"$templates$::jsonb) x;\n";
}
if(process.argv[1]===fileURLToPath(import.meta.url))process.stdout.write(templatesSQL());
