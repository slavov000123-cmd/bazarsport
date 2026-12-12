import { historicalKey, historicalPrefix, parseHistoricalInput } from './historical-results';
import { sofiaDay, slipDay } from './prediction-views';
import { env } from 'cloudflare:workers';
import { databaseBackup, digest } from './database-backup';
import { approvalErrors, decideDraft, validateStoredInput, type EntryInput, type PredictionPayload, type ResultPayload } from './editorial';

type Row = {id:string;kind:string;status:string;title:string;payload:string;reference_id:string|null;revision:number;published_at:string|null;created_at:string};
const active = (r:Row) => !['archived','deleted'].includes(r.status);
export function resetCandidates(rows:Row[], before:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before) || !Number.isFinite(Date.parse(before)) || new Date(before).toISOString().slice(0,10)!==before) throw Error('Невалидна начална дата.');
  // Bulgarian civil midnight (including DST), not the browser's timezone.
  const day = (s:string) => Number.isFinite(Date.parse(s)) ? new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s)) : '';
  const candidates = new Set(rows.filter(r=>active(r) && day(r.published_at || r.created_at) && day(r.published_at || r.created_at)<before).map(r=>r.id));
  // A newly published result must keep its parent prediction, even when the parent is older.
  for(const r of rows) if(active(r) && r.kind==='result' && !candidates.has(r.id) && r.reference_id) candidates.delete(r.reference_id);
  return rows.filter(r=>candidates.has(r.id));
}
async function rows():Promise<Row[]> { return (await env.DB!.prepare('SELECT * FROM editorial_entries').all<Row>()).results; }
const audit = (id:string,actor:string,action:unknown) => env.DB!.prepare('INSERT INTO editorial_audit (id,entry_id,actor,action,at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),id,actor,JSON.stringify(action),new Date().toISOString());
export async function listManaged() { return (await rows()).filter(active).map(r=>({...r,payload:JSON.parse(r.payload)})); }
export async function updatePrediction(id:string,input:EntryInput,actor:string) {
  validateStoredInput(input);
  const row=(await rows()).find(r=>r.id===id && active(r));
  if(!row || input.kind!==row.kind || !input.title?.trim()) throw Error('Записът не е наличен или типът е променен.');
  if(JSON.stringify(input).length>2_100_000) throw Error('Талонът е прекалено голям.');
  if(id.startsWith(historicalPrefix)) throw Error('Използвай формата за исторически резултат.');
  if(row.kind==='prediction') {
    const p=input.payload as PredictionPayload;
    if(typeof p.analysis!=='string' || typeof p.risk!=='string') throw Error('Невалиден анализ или риск.');
    if(!['elite','quantbet'].includes(p.category) || !Array.isArray(p.selections) || !p.selections.length || p.selections.length>3 || p.selections.some(s=>!s || !s.home?.trim() || !s.away?.trim() || !s.market?.trim() || !s.choice?.trim() || !Number.isFinite(s.odds) || s.odds<=1 || s.odds>100 || (s.sources!=null && (!Array.isArray(s.sources) || s.sources.some(u=>typeof u!=='string'))) || (s.fixtureSources!=null && (!Array.isArray(s.fixtureSources) || s.fixtureSources.some(u=>typeof u!=='string'))) || !Number.isFinite(Date.parse(s.kickoff)))) throw Error('Провери отборите, пазара, часа и коефициентите.');
  } else {
    const p=input.payload as ResultPayload;
    if(!Array.isArray(p.sources) || p.sources.some(u=>typeof u!=='string') || typeof p.description!=='string') throw Error('Невалидни източници или описание.');
    if(p.predictionId!==row.reference_id || !['WIN','LOSS','VOID','UNVERIFIED'].includes(p.outcome)) throw Error('Невалиден резултат или сменена прогноза.');
    p.approvalMode='owner_confirmation';
  }
  const payload=JSON.stringify(input.payload), now=new Date().toISOString();
  // Audit and edit are one transaction; record before/after for owner recovery.
  const op=crypto.randomUUID();
  const result=await env.DB!.batch([
    env.DB!.prepare('INSERT INTO editorial_audit (id,entry_id,actor,action,at) SELECT ?,id,?,?,? FROM editorial_entries WHERE id=? AND revision=?').bind(op,actor,JSON.stringify({action:'owner_edit',before:{title:row.title,revision:row.revision,payloadSha256:await digest(row.payload)},after:{title:input.title,payloadSha256:await digest(input.payload)}}),now,id,row.revision),
    env.DB!.prepare('UPDATE editorial_entries SET title=?,payload=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM editorial_audit WHERE id=?)').bind(input.title.trim().slice(0,180),payload,now,id,row.revision,op),
  ]);
  if(!result[1].meta.changes) throw Error('Записът е променен. Обнови и опитай отново.');
  return {id,status:row.status, ...(row.status === "draft" ? {validation:approvalErrors(input)} : {})};
}
export async function setResult(predictionId:string,outcome:string,actor:string) {
  if(!['WIN','LOSS','VOID'].includes(outcome)) throw Error('Избери WIN, LOSS или VOID.');
  const all=await rows(), parent=all.find(r=>r.id===predictionId && r.kind==='prediction' && r.status==='published');
  if(!parent) throw Error('Няма публикувана прогноза.');
  const payload:ResultPayload={predictionId,outcome:outcome as ResultPayload['outcome'],checkedAt:new Date().toISOString(),sources:[],description:'Резултат, потвърден лично от собственика.',approvalMode:'owner_confirmation'};
  const id='owner-result:'+predictionId, now=new Date().toISOString();
  // Serialize all direct result decisions to one stable row. Retire legacy results atomically.
  await env.DB!.batch([
    audit(predictionId,actor,{action:'set_result',outcome,previous:all.filter(r=>r.reference_id===predictionId && r.status==='published').map(r=>({id:r.id,revision:r.revision,outcome:JSON.parse(r.payload).outcome}))}),
    env.DB!.prepare("UPDATE editorial_entries SET status='archived',updated_at=?,revision=revision+1 WHERE kind='result' AND reference_id=? AND status='published' AND id<>?").bind(now,predictionId,id),
    env.DB!.prepare(`INSERT INTO editorial_entries(id,kind,status,title,payload,reference_id,created_by,approved_by,created_at,updated_at,published_at,revision) SELECT ?,'result','published',?,?,?,?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM editorial_entries WHERE id=? AND status='published' AND kind='prediction') ON CONFLICT(id) DO UPDATE SET status='published',payload=excluded.payload,title=excluded.title,approved_by=excluded.approved_by,updated_at=excluded.updated_at,published_at=CASE WHEN editorial_entries.status='published' THEN editorial_entries.published_at ELSE excluded.published_at END,revision=editorial_entries.revision+1`).bind(id,parent.title+' — '+outcome,JSON.stringify(payload),predictionId,actor,actor,now,now,now,predictionId),
  ]);
  return {id,outcome};
}
export async function addHistoricalResult(raw: unknown, actor: string) {
  const {outcome,...historical}=parseHistoricalInput(raw,sofiaDay());
  const key=historicalKey(historical);
  const id=historicalPrefix+await digest(key);
  for(const row of await rows()) {
    if(row.kind!=='prediction' || row.status!=='published') continue;
    const payload=JSON.parse(row.payload) as PredictionPayload;
    if(payload.category!==historical.category || !Array.isArray(payload.selections) ||
       payload.selections.some(s=>![s.home,s.away,s.market,s.choice].every(v=>typeof v==='string'))) continue;
    const date=slipDay({id:row.id,title:row.title,payload});
    if(date===historical.date && historicalKey({...payload,date})===key) throw Error('Този талон вече е публикуван. Отбележи резултата към прогнозата.');
  }
  const now=new Date().toISOString();
  const payload:ResultPayload={predictionId:id,historical,outcome,checkedAt:now,sources:[],description:'Исторически резултат, въведен от собственика.',approvalMode:'owner_confirmation'};
  const title=('Исторически резултат · '+historical.date+' · '+historical.selections.map(s=>s.home+' – '+s.away).join(' / ')).slice(0,180);
  const auditId=crypto.randomUUID();
  const [stamp, saved]=await env.DB!.batch([
    env.DB!.prepare("INSERT INTO editorial_audit(id,entry_id,actor,action,at) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM editorial_entries WHERE id=? AND status='published')").bind(auditId,id,actor,JSON.stringify({action:'historical_result_added',date:historical.date,outcome,totalOdds:historical.totalOdds}),now,id),
    env.DB!.prepare("INSERT INTO editorial_entries(id,kind,status,title,payload,reference_id,created_by,approved_by,created_at,updated_at,published_at,revision) SELECT ?,'result','published',?,?,NULL,?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM editorial_audit WHERE id=?) ON CONFLICT(id) DO UPDATE SET status='published',title=excluded.title,payload=excluded.payload,approved_by=excluded.approved_by,updated_at=excluded.updated_at,published_at=excluded.published_at,revision=editorial_entries.revision+1").bind(id,title,JSON.stringify(payload),actor,actor,now,now,now,auditId),
  ]);
  if(!stamp.meta.changes || !saved.meta.changes) throw Error('Този исторически талон вече е добавен.');
  return {id,outcome};
}
export async function publishPrediction(id:string,actor:string,confirmed:boolean) {
  if(confirmed!==true) throw Error('Изисква се изрично одобрение от собственика.');
  return decideDraft(id,'publish',actor,true,false,'prediction');
}
export async function archiveEntries(args:{id?:string;kind?:string;before?:string;backupSha256?:string;confirmation?:string;restoreVerified?:boolean},actor:string) {
  const snapshot=await databaseBackup();
  const all=snapshot.content.tables.editorial_entries as unknown as Row[];
  const bulk=Boolean(args.before);
  const target=bulk?resetCandidates(all,args.before!):all.filter(r=>active(r) && (r.id===args.id || args.kind==='prediction' && r.reference_id===args.id));
  if(!bulk && !all.some(r=>r.id===args.id && r.kind===args.kind && active(r))) throw Error('Записът не е наличен.');
  const phrase=bulk?'ИЗЧИСТИ ПРЕДИ '+args.before:'ИЗТРИЙ '+args.id;
  if(args.restoreVerified!==true || args.confirmation!==phrase || args.backupSha256!==snapshot.sha256) return {requiresConfirmation:true,confirmation:phrase,backupSha256:snapshot.sha256,backupUrl:'/api/admin/backup',count:target.length,ids:target.map(r=>r.id),message:'Първо изтегли пълния архив, провери възстановяването му и после потвърди. Променена база изисква нов архив.'};
  if(!target.length) return {archived:0};
  const op=crypto.randomUUID(),now=new Date().toISOString();
  const versions=JSON.stringify(all.map(r=>({id:r.id,revision:r.revision})));
  const ids=JSON.stringify(target.map(r=>r.id));
  const action=JSON.stringify({action:bulk?'reset_statistics':'delete_entry',before:args.before,backupSha256:snapshot.sha256,restore:target.map(r=>({id:r.id,kind:r.kind,status:r.status,revision:r.revision+1}))});
  const result=await env.DB!.batch([
    // Gate the whole transaction against concurrent edits/new entries, never partially clear a snapshot.
    env.DB!.prepare(`INSERT INTO editorial_audit(id,entry_id,actor,action,at) SELECT ?,'maintenance',?,?,? WHERE (SELECT COUNT(*) FROM editorial_entries)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM editorial_entries e LEFT JOIN json_each(?) j ON e.id=json_extract(j.value,'$.id') WHERE j.value IS NULL OR e.revision<>json_extract(j.value,'$.revision'))`).bind(op,actor,action,now,versions,versions),
    env.DB!.prepare("UPDATE editorial_entries SET status='archived',updated_at=?,revision=revision+1 WHERE id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM editorial_audit WHERE id=?)").bind(now,ids,op),
  ]);
  if(!result[0].meta.changes) throw Error('Базата е променена. Направи нов архив.');
  return {archived:result[1].meta.changes,operationId:op,backupSha256:snapshot.sha256};
}
export async function restoreOperation(operationId:string,actor:string) {
  const event=await env.DB!.prepare('SELECT action FROM editorial_audit WHERE id=?').bind(operationId).first<{action:string}>();
  const data=event?JSON.parse(event.action):null;
  if(!Array.isArray(data?.restore)) throw Error('Няма операция за възстановяване.');
  const now=new Date().toISOString();
  const result=await env.DB!.batch([
    ...data.restore.sort((a:{kind:string},b:{kind:string})=>a.kind===b.kind?0:a.kind==='prediction'?-1:1).map((r:{id:string;status:string;revision:number})=>env.DB!.prepare("UPDATE editorial_entries SET status=?,updated_at=?,revision=revision+1 WHERE id=? AND status='archived' AND revision=? AND (kind<>'result' OR ?<>'published' OR (reference_id IS NULL AND id LIKE 'historical-result:%') OR (EXISTS(SELECT 1 FROM editorial_entries p WHERE p.id=editorial_entries.reference_id AND p.status='published') AND NOT EXISTS(SELECT 1 FROM editorial_entries other WHERE other.reference_id=editorial_entries.reference_id AND other.kind='result' AND other.status='published' AND other.id<>editorial_entries.id)))").bind(r.status,now,r.id,r.revision,r.status)),
    audit('maintenance',actor,{action:'restore_operation',operationId}),
  ]);
  return {restored:result.slice(0,-1).reduce((sum,r)=>sum+Number(r.meta.changes||0),0)};
}
