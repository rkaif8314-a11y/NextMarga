import { createSign } from 'node:crypto';
type FirebaseUser={uid:string;email?:string};
type Filter={field:string;op?:'EQUAL'|'IN';value:unknown};
let cachedToken='',cachedUntil=0;
const projectId=process.env.FIREBASE_PROJECT_ID||process.env.VITE_FIREBASE_PROJECT_ID||'';
const apiKey=process.env.FIREBASE_API_KEY||process.env.VITE_FIREBASE_API_KEY||'';
function decode(v:any):any{
 if(!v)return null;if('stringValue'in v)return v.stringValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;
 if('booleanValue'in v)return v.booleanValue;if('timestampValue'in v)return v.timestampValue;if('nullValue'in v)return null;
 if('arrayValue'in v)return(v.arrayValue?.values||[]).map(decode);if('mapValue'in v)return decodeFields(v.mapValue?.fields||{});return null;
}
function decodeFields(f:Record<string,any>={}){return Object.fromEntries(Object.entries(f).map(([k,v])=>[k,decode(v)]));}
type AdminDocument = Record<string, any> & { id: string };
function decodeDoc(d:any):AdminDocument{return{id:String(d?.name||'').split('/').pop()||'',...decodeFields(d?.fields||{})};}
const b64=(s:string)=>Buffer.from(s).toString('base64url');
async function serviceToken(){
 if(cachedToken&&cachedUntil>Date.now()+60_000)return cachedToken;
 const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;if(!raw)throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing on the server.');
 const account=JSON.parse(raw);if(!account.client_email||!account.private_key||!account.token_uri)throw new Error('Firebase service-account JSON is incomplete.');
 const now=Math.floor(Date.now()/1000),header=b64(JSON.stringify({alg:'RS256',typ:'JWT'}));
 const claims=b64(JSON.stringify({iss:account.client_email,scope:'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform',aud:account.token_uri,iat:now,exp:now+3600}));
 const unsigned=header+'.'+claims,signer=createSign('RSA-SHA256');signer.update(unsigned);signer.end();
 const assertion=unsigned+'.'+signer.sign(String(account.private_key).replace(/\\n/g,'\n')).toString('base64url');
 const response=await fetch(account.token_uri,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 const data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token)throw new Error(data.error_description||data.error||'Could not authenticate Firebase service account.');
 cachedToken=data.access_token;cachedUntil=Date.now()+Number(data.expires_in||3600)*1000;return cachedToken;
}
export async function verifyFirebaseIdToken(idToken:string):Promise<FirebaseUser|null>{
 if(!apiKey||!idToken)return null;
 try{
  const response=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken})});
  const data=await response.json().catch(()=>({})),u=data.users?.[0];return response.ok&&u?.localId?{uid:u.localId,email:u.email}:null;
 }catch{return null;}
}
function encode(v:any):any{
 if(v===null||v===undefined)return{nullValue:null};if(typeof v==='boolean')return{booleanValue:v};
 if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(Array.isArray(v))return{arrayValue:{values:v.map(encode)}};return{stringValue:String(v)};
}
async function adminRequest(path:string,init:RequestInit={}){
 if(!projectId)throw new Error('FIREBASE_PROJECT_ID is missing on the server.');
 const token=await serviceToken(),response=await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents${path}`,{...init,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,...(init.headers||{})}});
 const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data?.error?.message||'Firebase Admin Firestore request failed.');return data;
}
export async function getAdminDocument(collection:string,id:string):Promise<AdminDocument|null>{
 try{return decodeDoc(await adminRequest(`/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`));}
 catch(error:any){if(/not found|NOT_FOUND/i.test(String(error?.message||'')))return null;throw error;}
}
export async function queryAdminDocuments(collection:string,filters:Filter[],max=50,orderField?:string,descending=false):Promise<AdminDocument[]>{
 const fs=filters.map(f=>({fieldFilter:{field:{fieldPath:f.field},op:f.op||'EQUAL',value:encode(f.value)}}));
 const q:any={from:[{collectionId:collection}]};if(fs.length===1)q.where=fs[0];if(fs.length>1)q.where={compositeFilter:{op:'AND',filters:fs}};
 if(orderField)q.orderBy=[{field:{fieldPath:orderField},direction:descending?'DESCENDING':'ASCENDING'}];q.limit=Math.max(1,Math.min(max,100));
 const result=await adminRequest(':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:q})});
 return(Array.isArray(result)?result:[]).filter((x:any)=>x.document).map((x:any)=>decodeDoc(x.document));
}
