// Pure domain policy; callers must authenticate actors and load evidence from trusted storage.
const transitions=Object.freeze({
 Draft:['Submitted','Cancelled'],Submitted:['Needs Information','Assessing','Cancelled'],
 'Needs Information':['Submitted','Cancelled'],Assessing:['Needs Information','Awaiting Agreement','Blocked','Cancelled'],
 'Awaiting Agreement':['Awaiting Payment','Cancelled'],'Awaiting Payment':['Payment Verified','Cancelled'],
 'Payment Verified':['Queued','Blocked'],Queued:['In Progress','Blocked','Cancelled'],
 'In Progress':['Quality Review','Blocked','Failed'],'Quality Review':['Revision','Awaiting Approval','Delivered','Blocked'],
 'Awaiting Approval':['Revision','Delivered','Blocked'],Revision:['In Progress','Blocked'],
 Delivered:['Completed','Revision'],Completed:[],Blocked:[],Failed:[],Cancelled:[],Refunded:[]
});
export const statuses=Object.freeze(Object.keys(transitions));
export function canTransition(from,to,context={}){
 if(!Object.hasOwn(transitions,from)||!transitions[from].includes(to))return false;
 if(context.authorized!==true)return false;
 if(to==='Payment Verified')return context.paymentVerified===true;
 if(to==='Queued')return context.serviceReady===true&&context.agreementVerified===true&&context.paymentVerified===true;
 if(to==='Delivered')return context.qualityPassed===true&&context.deliverableVerified===true&&(!context.approvalRequired||context.approvalVerified===true);
 if(to==='Completed')return context.acceptanceVerified===true;
 return true;
}
// Recovery and refunds intentionally fail closed until separate authorized policies exist.
