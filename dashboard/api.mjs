// Only a publishable key belongs in this browser client. Tokens are held in memory.
const methods=Object.freeze({tida_service_catalog:['GET'],tida_profiles:['GET','POST','PATCH'],tida_businesses:['GET','POST','PATCH'],tida_contacts:['GET','POST','PATCH','DELETE'],tida_inquiries:['GET','POST'],tida_academy_goals:['GET','POST','DELETE'],tida_founders:['GET'],tida_audit_events:['GET'],tida_work_orders:['GET']});
export function createClient({url,key,fetcher=fetch}) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key.startsWith('sb_publishable_')) throw new Error('Invalid public configuration');
  let token=null, user=null;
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
  async function signIn(email,password) {
    token=null;user=null;
    const result=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    if(typeof result?.access_token!=='string')throw new Error('Session unavailable');
    token=result.access_token;
    try{
      const verified=await request('/auth/v1/user',{authenticated:true});
      if(!verified?.id||!verified?.phone_confirmed_at||!verified?.email||verified.is_anonymous===true)throw new Error('Phone confirmation required');
      user=verified;return {id:user.id,email:user.email};
    }catch(error){token=null;user=null;throw error;}
  }
  async function signOut(){try{if(token)await request('/auth/v1/logout?scope=local',{method:'POST',authenticated:true});}finally{token=null;user=null;}}
  function data(table,{method='GET',query={},body}={}) {
    if(!Object.hasOwn(methods,table))throw new Error('Unrecognized table');
    if(!methods[table].includes(method))throw new Error('Unsupported method for table');
    const encoded=new URLSearchParams(query).toString();
    return request('/rest/v1/'+table+(encoded?'?'+encoded:''),{method,body,authenticated:table!=='tida_service_catalog',prefer:method==='GET'?undefined:'return=representation'});
  }
  return Object.freeze({signIn,signOut,data});
}
export function resolvePane(intent){return ['academy','income'].includes(intent)?'academy':'business';}
