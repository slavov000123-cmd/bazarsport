import type {PredictionPayload,ResultPayload} from './editorial';
export type PublicPrediction = {id:string;title:string;payload:PredictionPayload;publishedAt?:string|null;createdAt?:string};
export type PublicResult = {id:string;title:string;payload:ResultPayload};
export function sofiaDay(value: string | number | Date = Date.now()):string {
 const date=new Date(value);
 if(!Number.isFinite(date.getTime())) return '';
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
function titleDay(p:PublicPrediction):string {
 // Only use the explicitly authored slip date for display when kickoff was left blank.
 // Do not infer missing dates from publication time or label unknown fixtures as verified.
 const m=p.title.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
 if(!m)return '';
 const iso=`${m[3]}-${m[2]}-${m[1]}`;
 const date=new Date(iso+'T12:00:00Z');
 return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===iso ? iso : '';
}
export function selectionDay(p:PublicPrediction,s:{kickoff:string}):string {
 const verified=sofiaDay(s.kickoff);
 // A blank kickoff must not silently hide an owner-approved dated slip.
 return verified || (!s.kickoff?.trim() ? titleDay(p) : '');
}
export function slipDay(p:PublicPrediction):string {
 const days=p.payload.selections.map(s=>selectionDay(p,s));
 return days.length && days.every(Boolean) ? days.sort().at(-1)! : '';
}
export function todayPredictions<T extends PublicPrediction>(predictions:T[],today:string,results:PublicResult[]=[]):T[]{
 const settled=new Set(results.filter(r=>["WIN","LOSS","VOID"].includes(r.payload.outcome)).map(r=>r.payload.predictionId));
 return today ? predictions.filter(p=>!settled.has(p.id) && p.payload.selections.some(s=>selectionDay(p,s)===today)) : [];
}
export function resultHistory(predictions:PublicPrediction[],results:PublicResult[],today:string){
 const resultByPrediction=new Map(results.map(r=>[r.payload.predictionId,r]));
 const groups=new Map<string,{prediction:PublicPrediction;result?:PublicResult}[]>();
 for(const p of predictions){
  const day=slipDay(p),result=resultByPrediction.get(p.id);
  if(!result && day && (!today || day>=today))continue;
  const items=groups.get(day)||[];items.push({prediction:p,result});groups.set(day,items);
 }
 return [...groups].sort(([a],[b])=>b.localeCompare(a)).map(([date,slips])=>({date,slips}));
}
