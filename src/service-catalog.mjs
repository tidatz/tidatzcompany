const groups = [
["DM","Digital Marketing",["Digital Marketing Strategy","Social Media Management","Facebook & Instagram Ads","Google Ads","TikTok Ads","Search Engine Optimization","Content Marketing","Email Marketing","WhatsApp Marketing","Conversion Rate Optimization"]],
["TS","Technology & Software",["Business Website Development","Landing Page Development","eCommerce Development","Web Application Development","Custom Software Development","Business Management Systems","Website Maintenance","Website Performance Optimization","API Integration","Website Security & Technical Audit"]],
["BC","Branding & Creative",["Brand Strategy","Brand Identity","Logo Design","Graphic Design","Social Media Designs","Copywriting","Sales Copywriting","Video Production","Product Creative Design","Brand Guidelines"]]
];
export const catalog = Object.freeze(groups.flatMap(([prefix,department,names])=>names.map((name,i)=>Object.freeze({id:prefix+String(i+1).padStart(2,"0"),department,name,designStatus:prefix==="BC"&&i===9?"review":"approved",operationalStatus:"disabled"}))));
export const readinessGates=Object.freeze(["scope","requirements","workflow","integrations","permissions","cost","pricing","quality","recovery","endToEnd"]);
export function assessReadiness(serviceId,evidence){
 const service=catalog.find(s=>s.id===serviceId);
 if(!service||service.designStatus!=="approved")return false;
 return readinessGates.every(g=>Object.hasOwn(evidence??{},g)&&evidence[g]?.verified===true&&typeof evidence[g]?.reference==="string"&&evidence[g].reference.trim().length>0);
}
// Pure assessment only. Never grants authorization or activates a service.
// Trusted server-side evidence and authorized founder approval are additionally required.
