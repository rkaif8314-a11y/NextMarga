/* Firebase Authentication + Cloud Firestore REST adapter for NextMarga.
   Only Firebase Web API credentials are used in the browser. */
type Session={idToken:string;refreshToken:string;expiresAt:number;localId:string;email?:string;displayName?:string};
type User={id:string;uid:string;email:string|null;displayName?:string};
type Listener=(event:string,session:any)=>void;
type Filter={field:string;op:'eq'|'in'|'contains';value:any};
type QueryResult={data:any;error:any};
type FirestoreDocument=Record<string,any>&{id:string};
const env=import.meta.env as Record<string,string|undefined>;
const apiKey=String(env.VITE_FIREBASE_API_KEY||'').trim();
const projectId=String(env.VITE_FIREBASE_PROJECT_ID||'').trim();
const googleClientId=String(env.VITE_GOOGLE_CLIENT_ID||'').trim();
const storageBucket=String(env.VITE_FIREBASE_STORAGE_BUCKET||'').trim().replace(/^gs:\/\//,'');
export const isFirebaseConfigured=Boolean(apiKey&&projectId);
const SESSION_KEY='nextmarga_firebase_session', EMAIL_KEY='nextmarga_firebase_email_link';
const listeners=new Set<Listener>();
const fail=(message:string,code='firebase/error')=>Object.assign(new Error(message),{code});
function configured(){if(!isFirebaseConfigured)throw fail('Firebase is not configured. Add VITE_FIREBASE_API_KEY and VITE_FIREBASE_PROJECT_ID.','firebase/not-configured');}
function readSession():Session|null{try{const raw=localStorage.getItem(SESSION_KEY);return raw?JSON.parse(raw):null;}catch{return null;}}
function saveSession(data:any):Session{
 const s:Session={idToken:data.idToken||data.id_token,refreshToken:data.refreshToken||data.refresh_token,expiresAt:Date.now()+Number(data.expiresIn||data.expires_in||3600)*1000,localId:data.localId||data.user_id,email:data.email,displayName:data.displayName||data.display_name};
 if(!s.idToken||!s.refreshToken||!s.localId)throw fail('Firebase returned an incomplete authentication session.');
 localStorage.setItem(SESSION_KEY,JSON.stringify(s));return s;
}
function userOf(s:Session):User{return{id:s.localId,uid:s.localId,email:s.email||null,displayName:s.displayName};}
function publicSession(s:Session|null){return s?{access_token:s.idToken,refresh_token:s.refreshToken,expires_at:Math.floor(s.expiresAt/1000),user:userOf(s)}:null;}
function emit(event:string,s:Session|null){for(const cb of listeners){try{cb(event,publicSession(s));}catch(e){console.error('Auth listener failed',e);}}}
async function identity(operation:string,body:Record<string,unknown>){
 configured();
 const r=await fetch(`https://identitytoolkit.googleapis.com/v1/${operation}?key=${encodeURIComponent(apiKey)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const d=await r.json().catch(()=>({}));
 if(!r.ok){const code=String(d?.error?.message||'AUTH_ERROR');const msg=code.includes('EMAIL_EXISTS')?'An account already exists with this email.':code.includes('INVALID_LOGIN_CREDENTIALS')||code.includes('EMAIL_NOT_FOUND')||code.includes('INVALID_PASSWORD')?'Email or password is incorrect.':code.includes('WEAK_PASSWORD')?'Password must be at least 6 characters.':code.includes('USER_DISABLED')?'This account has been disabled.':code.includes('TOO_MANY_ATTEMPTS')?'Too many attempts. Please try again later.':code;throw fail(msg,code);}
 return d;
}
async function currentSession():Promise<Session|null>{
 configured();
 const url=new URL(window.location.href),oob=url.searchParams.get('oobCode');
 if(url.searchParams.get('mode')==='signIn'&&oob){
  const email=localStorage.getItem(EMAIL_KEY)||window.prompt('Enter the email that received this sign-in link:')||'';
  if(email.trim()){
   const s=saveSession(await identity('accounts:signInWithEmailLink',{email:email.trim(),oobCode:oob,returnSecureToken:true}));
   localStorage.removeItem(EMAIL_KEY);url.searchParams.delete('mode');url.searchParams.delete('oobCode');url.searchParams.delete('apiKey');url.searchParams.delete('lang');
   window.history.replaceState({},document.title,url.pathname+url.search+url.hash);emit('SIGNED_IN',s);return s;
  }
 }
 let s=readSession();if(!s)return null;if(s.expiresAt>Date.now()+60_000)return s;
 try{
  const r=await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refreshToken})});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw fail(d?.error?.message||'Session refresh failed.');s=saveSession(d);return s;
 }catch{localStorage.removeItem(SESSION_KEY);emit('SIGNED_OUT',null);return null;}
}
function encode(v:any):any{
 if(v===null||v===undefined)return{nullValue:null};if(typeof v==='boolean')return{booleanValue:v};
 if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(Array.isArray(v))return{arrayValue:{values:v.map(encode)}};
 if(typeof v==='object')return{mapValue:{fields:encodeFields(v)}};
 return{stringValue:String(v)};
}
function encodeFields(v:Record<string,any>){return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]));}
function decode(v:any):any{
 if(!v)return null;if('stringValue'in v)return v.stringValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return v.doubleValue;
 if('booleanValue'in v)return v.booleanValue;if('timestampValue'in v)return v.timestampValue;if('nullValue'in v)return null;
 if('arrayValue'in v)return(v.arrayValue?.values||[]).map(decode);if('mapValue'in v)return decodeFields(v.mapValue?.fields||{});return null;
}
function decodeFields(f:Record<string,any>={}){return Object.fromEntries(Object.entries(f).map(([k,v])=>[k,decode(v)]));}
function decodeDoc(d:any):FirestoreDocument{return{id:String(d?.name||'').split('/').pop()||'',...decodeFields(d?.fields||{})};}
function root(path=''){return`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents${path}`;}
async function fsRequest(url:string,init:RequestInit={}){
 configured();const s=await currentSession();const headers=new Headers(init.headers||{});headers.set('Content-Type','application/json');if(s?.idToken)headers.set('Authorization',`Bearer ${s.idToken}`);
 const r=await fetch(url,{...init,headers});const d=await r.json().catch(()=>({}));if(!r.ok)throw fail(d?.error?.message||'Firestore request failed.',d?.error?.status||'firestore/error');return d;
}
function makeFilter(f:Filter){
 const op=f.op==='in'?'IN':f.op==='contains'?(Array.isArray(f.value)&&f.value.length>1?'ARRAY_CONTAINS_ANY':'ARRAY_CONTAINS'):'EQUAL';
 const value=f.op==='contains'&&Array.isArray(f.value)&&f.value.length===1?encode(f.value[0]):encode(f.value);
 return{fieldFilter:{field:{fieldPath:f.field},op,value}};
}
function structured(collectionName:string,filters:Filter[],orders:{field:string;direction:string}[],max?:number){
 const q:any={from:[{collectionId:collectionName}]};if(filters.length===1)q.where=makeFilter(filters[0]);if(filters.length>1)q.where={compositeFilter:{op:'AND',filters:filters.map(makeFilter)}};
 if(orders.length)q.orderBy=orders.map(x=>({field:{fieldPath:x.field},direction:x.direction}));if(max)q.limit=max;return{structuredQuery:q};
}
async function queryDocs(name:string,filters:Filter[],orders:{field:string;direction:string}[],max?:number):Promise<FirestoreDocument[]>{
 const r=await fsRequest(root(':runQuery'),{method:'POST',body:JSON.stringify(structured(name,filters,orders,max))});
 return(Array.isArray(r)?r:[]).filter((x:any)=>x.document).map((x:any)=>decodeDoc(x.document));
}
async function getDoc(name:string,id:string):Promise<FirestoreDocument>{return decodeDoc(await fsRequest(root(`/${encodeURIComponent(name)}/${encodeURIComponent(id)}`)));}
async function createDoc(name:string,row:Record<string,any>){
 const id=String(row.id||(name==='applications'&&row.user_id&&row.opportunity_id?`${row.user_id}__${row.opportunity_id}`:name==='profiles'?row.user_id:crypto.randomUUID()));
 const stored={...row,id};
 const r=await fsRequest(root(`/${encodeURIComponent(name)}?documentId=${encodeURIComponent(id)}`),{method:'POST',body:JSON.stringify({fields:encodeFields(stored)})});return decodeDoc(r);
}
async function patchDoc(name:string,id:string,row:Record<string,any>){
 const fields={...row,id:row.id||id},params=new URLSearchParams();for(const k of Object.keys(fields))params.append('updateMask.fieldPaths',k);
 const r=await fsRequest(`${root(`/${encodeURIComponent(name)}/${encodeURIComponent(id)}`)}?${params}`,{method:'PATCH',body:JSON.stringify({fields:encodeFields(fields)})});return decodeDoc(r);
}
class FirestoreQuery{
 private filters:Filter[]=[];private orders:{field:string;direction:string}[]=[];private max?:number;private action:'select'|'insert'|'upsert'|'update'|'delete'='select';private payload:any;private columns='*';
 constructor(private collectionName:string){}
 select(columns='*'){this.columns=columns;return this;}eq(field:string,value:any){this.filters.push({field,op:'eq',value});return this;}
 in(field:string,value:any[]){this.filters.push({field,op:'in',value});return this;}contains(field:string,value:any[]){this.filters.push({field,op:'contains',value});return this;}
 order(field:string,opts:{ascending?:boolean;nullsFirst?:boolean}={}){this.orders.push({field,direction:opts.ascending===false?'DESCENDING':'ASCENDING'});return this;}limit(n:number){this.max=Math.max(1,Math.min(1000,n));return this;}
 insert(v:any){this.action='insert';this.payload=v;return this;}upsert(v:any,_options?:{onConflict?:string}){this.action='upsert';this.payload=v;return this;}update(v:any){this.action='update';this.payload=v;return this;}delete(){this.action='delete';return this;}
 async maybeSingle(){const r=await this.execute();if(r.error)return r;const rows=Array.isArray(r.data)?r.data:r.data?[r.data]:[];return rows.length>1?{data:null,error:{message:'Expected at most one Firestore document.'}}:{data:rows[0]||null,error:null};}
 async single(){const r=await this.execute();if(r.error)return r;const rows=Array.isArray(r.data)?r.data:r.data?[r.data]:[];return rows.length!==1?{data:null,error:{message:'Expected exactly one Firestore document.'}}:{data:rows[0],error:null};}
 then<TResult1=QueryResult,TResult2=never>(onfulfilled?:((value:QueryResult)=>TResult1|PromiseLike<TResult1>)|null,onrejected?:((reason:any)=>TResult2|PromiseLike<TResult2>)|null):Promise<TResult1|TResult2>{return this.execute().then(onfulfilled??undefined,onrejected??undefined);}
 private async selectRows(){
  let rows=await queryDocs(this.collectionName,this.filters,this.orders,this.max);
  if(this.collectionName==='applications'&&this.columns.includes('opportunities('))rows=await Promise.all(rows.map(async(row:any)=>{if(!row.opportunity_id)return{...row,opportunities:null};try{return{...row,opportunities:await getDoc('opportunities',row.opportunity_id)};}catch{return{...row,opportunities:null};}}));
  if(this.collectionName==='roadmap_phases'&&this.columns.includes('roadmap_goals('))rows=await Promise.all(rows.map(async(row:any)=>({...row,roadmap_goals:await queryDocs('roadmap_goals',[{field:'phase_id',op:'eq',value:row.id}],[{field:'sort_order',direction:'ASCENDING'}])})));
  if(this.columns!=='*'&&!this.columns.includes('*')){const fields=this.columns.split(',').map(x=>x.trim()).filter(x=>/^[a-zA-Z0-9_]+$/.test(x));if(fields.length)rows=rows.map(row=>({...Object.fromEntries(fields.filter(f=>f in row).map(f=>[f,row[f]])),id:row.id,...(row.opportunities!==undefined?{opportunities:row.opportunities}:{}),...(row.roadmap_goals!==undefined?{roadmap_goals:row.roadmap_goals}:{})}));}
  return rows;
 }
 private async execute():Promise<QueryResult>{
  try{
   if(this.action==='select')return{data:await this.selectRows(),error:null};
   const values=Array.isArray(this.payload)?this.payload:[this.payload];
   if(this.action==='insert'){const result=[];for(const row of values)result.push(await createDoc(this.collectionName,row||{}));return{data:Array.isArray(this.payload)?result:result[0],error:null};}
   if(this.action==='upsert'){const result=[];for(const row of values){const id=String(row?.id||(this.collectionName==='profiles'?row?.user_id:'')||(this.collectionName==='applications'&&row?.user_id&&row?.opportunity_id?`${row.user_id}__${row.opportunity_id}`:''));if(id){try{await getDoc(this.collectionName,id);result.push(await patchDoc(this.collectionName,id,row||{}));}catch(error:any){if(/not found|NOT_FOUND|404/i.test(String(error?.message||error?.code||'')))result.push(await createDoc(this.collectionName,{...(row||{}),id}));else throw error;}}else result.push(await createDoc(this.collectionName,row||{}));}return{data:Array.isArray(this.payload)?result:result[0],error:null};}
   const rows=await queryDocs(this.collectionName,this.filters,[],this.max);
   if(this.action==='delete'){for(const row of rows)await fsRequest(root(`/${encodeURIComponent(this.collectionName)}/${encodeURIComponent(row.id)}`),{method:'DELETE'});return{data:rows,error:null};}
   const result=[];for(const row of rows)result.push(await patchDoc(this.collectionName,row.id,this.payload||{}));return{data:result,error:null};
  }catch(e:any){return{data:null,error:{message:e?.message||'Firestore request failed.',code:e?.code}};}
 }
}
export async function uploadFirebaseAvatar(userId:string,file:File):Promise<string>{
 if(!storageBucket)throw fail('Firebase Storage is not configured. Add VITE_FIREBASE_STORAGE_BUCKET to your Vercel environment variables.','storage/not-configured');
 const session=await currentSession();
 if(!session||session.localId!==userId)throw fail('Please sign in again before uploading a profile photo.','auth/required');
 const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
 const path=`${userId}/avatar.${extension}`;
 const token=crypto.randomUUID();
 const boundary=`nextmarga-${crypto.randomUUID().replace(/-/g,'')}`;
 const metadata={name:path,contentType:file.type,metadata:{firebaseStorageDownloadTokens:token}};
 const body=new Blob([
  `--${boundary}\\r\\nContent-Type: application/json; charset=UTF-8\\r\\n\\r\\n${JSON.stringify(metadata)}\\r\\n`,
  `--${boundary}\\r\\nContent-Type: ${file.type}\\r\\n\\r\\n`,
  file,
  `\\r\\n--${boundary}--`
 ]);
 const response=await fetch(`https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(storageBucket)}/o?uploadType=multipart&name=${encodeURIComponent(path)}`,{
  method:'POST',
  headers:{Authorization:`Bearer ${session.idToken}`,'Content-Type':`multipart/related; boundary=${boundary}`},
  body
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw fail(result?.error?.message||'Firebase Storage could not upload this image.',result?.error?.status||'storage/upload-failed');
 return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(storageBucket)}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

async function googleSignIn(){
 if(!googleClientId)throw fail('Google sign-in needs VITE_GOOGLE_CLIENT_ID. Email/password and email-link sign-in work without it.','firebase/google-client-id-missing');
 const src='https://accounts.google.com/gsi/client';
 if(!(window as any).google?.accounts?.oauth2)await new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.async=true;s.defer=true;s.onload=()=>resolve();s.onerror=()=>reject(fail('Could not load Google sign-in.'));document.head.appendChild(s);});
 const accessToken=await new Promise<string>((resolve,reject)=>{const g=(window as any).google;const c=g.accounts.oauth2.initTokenClient({client_id:googleClientId,scope:'openid email profile',callback:(r:any)=>r?.access_token?resolve(r.access_token):reject(fail(r?.error_description||'Google sign-in was cancelled.')),error_callback:(e:any)=>reject(fail(e?.message||'Google sign-in failed.'))});c.requestAccessToken({prompt:'select_account'});});
 const d=await identity('accounts:signInWithIdp',{postBody:new URLSearchParams({access_token:accessToken,providerId:'google.com'}).toString(),requestUri:window.location.origin,returnIdpCredential:true,returnSecureToken:true});
 const s=saveSession(d);emit('SIGNED_IN',s);return{data:{user:userOf(s),session:publicSession(s)},error:null};
}
export const firebase={
 auth:{
  async getUser(){try{const s=await currentSession();return{data:{user:s?userOf(s):null},error:null};}catch(e:any){return{data:{user:null},error:{message:e.message,code:e.code}};}},
  async getSession(){try{const s=await currentSession();return{data:{session:publicSession(s)},error:null};}catch(e:any){return{data:{session:null},error:{message:e.message,code:e.code}};}},
  onAuthStateChange(cb:Listener){listeners.add(cb);return{data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}};},
  async signUp({email,password,options}:any){try{const d=await identity('accounts:signUp',{email,password,returnSecureToken:true});if(options?.data?.full_name){try{await identity('accounts:update',{idToken:d.idToken,displayName:options.data.full_name,returnSecureToken:true});}catch{}d.displayName=options.data.full_name;}const s=saveSession(d);emit('SIGNED_IN',s);return{data:{user:userOf(s),session:publicSession(s)},error:null};}catch(e:any){return{data:{user:null,session:null},error:e};}},
  async signInWithPassword({email,password}:any){try{const s=saveSession(await identity('accounts:signInWithPassword',{email,password,returnSecureToken:true}));emit('SIGNED_IN',s);return{data:{user:userOf(s),session:publicSession(s)},error:null};}catch(e:any){return{data:{user:null,session:null},error:e};}},
  async signInWithOtp({email,options}:any){try{await identity('accounts:sendOobCode',{requestType:'EMAIL_SIGNIN',email,continueUrl:options?.emailRedirectTo||window.location.origin,canHandleCodeInApp:true});localStorage.setItem(EMAIL_KEY,email);return{data:{},error:null};}catch(e:any){return{data:null,error:e};}},
  async signInWithOAuth({provider}:any){if(provider!=='google')return{data:null,error:fail('Only Google sign-in is supported.')};try{return await googleSignIn();}catch(e:any){return{data:null,error:e};}},
  async signOut(){localStorage.removeItem(SESSION_KEY);emit('SIGNED_OUT',null);return{error:null};}
 },
 from(name:string){return new FirestoreQuery(name);}
};
