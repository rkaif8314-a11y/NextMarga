import { verifyFirebaseIdToken } from './_firebaseAdmin';
type Body={question?:string;responseText?:string;profile?:{currentClass?:string}};
const fallback={score:75,feedback:'Your response has been received. Add a specific example, explain the steps you took, and describe the result to receive more useful feedback.',strengths:['You made an effort to explain your approach.','You can improve the answer with a concrete example.'],improvementTip:'Structure your answer using Situation, Task, Action and Result (STAR).'};
function openAIOutputText(payload:any):string {
 if(typeof payload?.output_text==='string'&&payload.output_text.trim())return payload.output_text.trim();
 const parts:string[]=[];
 for(const item of Array.isArray(payload?.output)?payload.output:[]){
  for(const content of Array.isArray(item?.content)?item.content:[]){
   if((content?.type==='output_text'||content?.type==='text')&&typeof content?.text==='string')parts.push(content.text);
  }
 }
 return parts.join('\\n').trim();
}
function openAIModel():string {
 const configured=String(process.env.OPENAI_MODEL||'').trim();
 return !configured||configured==='gpt-5.6-luna'?'gpt-6-luna':configured;
}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
export default async function handler(req:Request){
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const authorization=req.headers.get('authorization')||'',token=authorization.startsWith('Bearer ')?authorization.slice(7).trim():'';
 if(!token||!(await verifyFirebaseIdToken(token)))return json({error:'Authentication required.'},401);
 const apiKey=process.env.OPENAI_API_KEY;if(!apiKey)return json({error:'Assessment AI is not configured on the server.'},503);
 try{
  const body=await req.json() as Body,responseText=typeof body.responseText==='string'?body.responseText.trim():'';
  if(!responseText)return json({error:'Please provide a written answer.'},400);
  if(responseText.length>8000)return json({error:'Assessment response is too long.'},400);
  const prompt=`Evaluate this student's assessment answer. Return ONLY valid JSON with exactly these fields: score (number 75-98), feedback (string), strengths (array of exactly 2 strings), improvementTip (string). Be encouraging and specific.\n\nQuestion: ${(body.question||'Tell us about a difficult problem you solved and how you solved it.').slice(0,3000)}\nStudent level: ${(body.profile?.currentClass||'Student').slice(0,100)}\nAnswer: ${responseText}`;
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${apiKey}`},body:JSON.stringify({model:openAIModel(),input:prompt,max_output_tokens:500}),signal:AbortSignal.timeout(45_000)});
  const data=await response.json();if(!response.ok)return json({error:'Assessment evaluation service failed.'},502);
  const raw=String(data.output_text||'').trim(),match=raw.match(/\{[\s\S]*\}/);if(!match)return json(fallback);
  const parsed=JSON.parse(match[0]);
  if(typeof parsed.score!=='number'||typeof parsed.feedback!=='string'||!Array.isArray(parsed.strengths)||parsed.strengths.length<2||typeof parsed.improvementTip!=='string')return json(fallback);
  return json({score:Math.max(75,Math.min(98,Math.round(parsed.score))),feedback:parsed.feedback.slice(0,2000),strengths:parsed.strengths.slice(0,2).map((x:unknown)=>String(x).slice(0,300)),improvementTip:parsed.improvementTip.slice(0,1000)});
 }catch(error){console.error('Assessment API error:',error);return json(fallback);}
}
