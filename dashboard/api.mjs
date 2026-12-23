// Only a publishable key belongs in this browser client. Tokens are held in memory.
const methods=Object.freeze({tida_service_catalog:['GET'],tida_profiles:['GET','POST','PATCH'],tida_businesses:['GET','POST','PATCH'],tida_contacts:['GET','POST','PATCH','DELETE'],tida_inquiries:['GET','POST'],tida_academy_goals:['GET','POST','DELETE'],tida_founders:['GET'],tida_audit_events:['GET'],tida_work_orders:['GET'],tida_order_approvals:['GET'],tida_order_deliverables:['GET'],tida_request_steps:['GET'],tida_request_events:['GET','POST'],tida_knowledge_items:['GET','POST'],tida_connection_requests:['GET','POST'],tida_delivery_feedback:['GET','POST']});
export function createClient({url,key,fetcher=fetch,smsOnboardingEnabled=false}) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key.startsWith('sb_publishable_')) throw new Error('Invalid public configuration');
  let token=null, user=null, pendingPhone=null;
  async function request(path,{method='GET',body,authenticated=false,prefer}={}) {
    if (authenticated && !token) throw new Error('Sign in required');
    const headers={apikey:key,Accept:'application/json'};
    if(authenticated)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    if(prefer)headers.Prefer=prefer;
    const response=await fetcher(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',redirect:'error',credentials:'omit'});
    if(!response.ok){const error=new Error('Request failed');error.status=response.status;throw error;}
    if(response.status===204)return null;
    const text=await response.text();
    return text?JSON.parse(text):null;
  }
  function clearSession(){token=null;user=null;pendingPhone=null;}
  function phoneVerified(u){return Boolean(u?.phone&&u?.phone_confirmed_at&&!u?.is_anonymous);}
  function profile(u){return {id:u.id,email:u.email,phoneVerified:phoneVerified(u)};}
  function assertOnboarding(){if(smsOnboardingEnabled!==true)throw new Error('SMS onboarding is not ready');}
  async function passwordSession(email,password,{signup=false,allowPending=false}={}){
    clearSession();
    if(signup||allowPending)assertOnboarding();
    if(typeof email!=='string'||!email.includes('@')||email.length>254||typeof password!=='string'||password.length>256||!password.length)throw new Error('Invalid credentials');
    if(signup&&password.length<12)throw new Error('Password must contain at least 12 characters');
    const result=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    if(typeof result?.access_token!=='string')throw new Error('Session unavailable; verify Auth configuration');
    token=result.access_token;
    try{
      const verified=await request('/auth/v1/user',{authenticated:true});
      if(!verified?.id||!verified?.email||verified.is_anonymous===true)throw new Error('Account identity unavailable');
      if(!allowPending&&!phoneVerified(verified))throw new Error('Phone confirmation required');
      user=verified;return profile(user);
    }catch(error){clearSession();throw error;}
  }
  async function signIn(email,password){return passwordSession(email,password);}
  async function startSignIn(email,password){return passwordSession(email,password,{allowPending:true});}
  async function startSignup(email,password){return passwordSession(email,password,{signup:true,allowPending:true});}
  async function requestPhoneOtp(phone){
    assertOnboarding();
    if(!token||!user||phoneVerified(user))throw new Error('Phone verification requires an unverified password session');
    if(typeof phone!=='string'||!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error('Use E.164 phone format');
    if(pendingPhone!==null)throw new Error('OTP request already made in this session; no automatic resend');
    await request('/auth/v1/user',{method:'PUT',authenticated:true,body:{phone}});
    pendingPhone=phone;
    return {requested:true,verified:false};
  }
  async function confirmPhoneOtp(otp){
    assertOnboarding();
    if(!token||!user||!pendingPhone||typeof otp!=='string'||!/^\d{6}$/.test(otp))throw new Error('Phone OTP challenge required');
    const id=user.id,phone=pendingPhone;
    const result=await request('/auth/v1/verify',{method:'POST',authenticated:true,body:{phone,token:otp,type:'phone_change'}});
    if(typeof result?.access_token==='string')token=result.access_token;
    try{
      const checked=await request('/auth/v1/user',{authenticated:true});
      if(checked?.id!==id||!phoneVerified(checked)||checked.phone.replace(/^\+/,'')!==phone.replace(/^\+/,''))throw new Error('Phone ownership not verified');
      user=checked;pendingPhone=null;return profile(user);
    }catch(error){clearSession();throw error;}
  }
  async function signOut(){try{if(token)await request('/auth/v1/logout?scope=local',{method:'POST',authenticated:true});}finally{clearSession();}}
  function data(table,{method='GET',query={},body}={}) {
    if(!Object.hasOwn(methods,table))throw new Error('Unrecognized table');
    if(!methods[table].includes(method))throw new Error('Unsupported method for table');
    if(table!=='tida_service_catalog'&&!phoneVerified(user))return Promise.reject(new Error('Verified phone required'));
    const encoded=new URLSearchParams(query).toString();
    return request('/rest/v1/'+table+(encoded?'?'+encoded:''),{method,body,authenticated:table!=='tida_service_catalog',prefer:method==='GET'?undefined:'return=representation'});
  }
  async function founderSnapshot(){if(!phoneVerified(user))throw Error("Verified phone required");return request("/rest/v1/rpc/tida_founder_snapshot",{method:"POST",body:{},authenticated:true});}
  return Object.freeze({founderSnapshot,signIn,startSignIn,startSignup,requestPhoneOtp,confirmPhoneOtp,signOut,data});
}
export function resolvePane(intent){return ['academy','income'].includes(intent)?'academy':'business';}
