import {Miniflare} from 'miniflare';
import ts from 'typescript';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("ok")}}',compatibilityDate:'2026-05-22',d1Databases:['DB']});
function load(path,extra={}) {const ctx={exports:{},crypto,TextEncoder,Uint8Array,JSON,Date,Intl,Error,Object,Array,String,Number,Set,...extra};vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8').replace(/^import .*;$/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx.exports;}
try {
const DB=await mf.getD1Database('DB');
await DB.batch([
DB.prepare("CREATE TABLE editorial_entries (id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',title TEXT NOT NULL,payload TEXT NOT NULL,reference_id TEXT,created_by TEXT NOT NULL,approved_by TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,published_at TEXT,revision INTEGER NOT NULL DEFAULT 1)"),
DB.prepare('CREATE TABLE editorial_audit (id TEXT PRIMARY KEY,entry_id TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,at TEXT NOT NULL)')]);
const env={DB};const backup=load('lib/database-backup.ts',{env});
const editorial=load('lib/editorial.ts',{sofiaDay:()=> '2026-12-04'});
const historical=load('lib/historical-results.ts');
const views=load('lib/prediction-views.ts');
const admin=load('lib/admin-management.ts',{env,...backup,...historical,...views,validateStoredInput:editorial.validateStoredInput});
const p={category:'quantbet',analysis:'test',risk:'test',selections:[{home:'A',away:'B',market:'1X2',choice:'1',kickoff:'2026-12-04T15:00:00Z',odds:2}]};
async function insert(id,time,ref=null,status='published'){await DB.prepare('INSERT INTO editorial_entries(id,kind,status,title,payload,reference_id,created_by,created_at,updated_at,published_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id,ref?'result':'prediction',status,id,JSON.stringify(ref?{predictionId:ref,outcome:'WIN',sources:[]}:p),ref,'owner',time,time,status==='published'?time:null).run();}
await insert('old','2026-12-03T21:59:59Z');
await insert('new','2026-12-03T22:00:00Z'); // exactly 04 Dec Sofia midnight
await insert('old-parent-new-result','2026-11-20T12:00:00Z');
await insert('new-result','2026-12-04T12:00:00Z','old-parent-new-result');
await insert('rejected','2026-11-20T12:00:00Z',null,'rejected');
await insert('old-result','2026-12-01T12:00:00Z','old');
const preview=await admin.archiveEntries({before:'2026-12-04'},'owner');
assert.deepEqual([...preview.ids].sort(),['old','old-result','rejected']);
assert.equal((await admin.listManaged()).length,6);
const snap=await backup.databaseBackup();
const restored=new DatabaseSync(':memory:');
for(const r of snap.content.schema.filter(r=>r.type==='table'))restored.exec(r.sql);
for(const [table,rows] of Object.entries(snap.content.tables))for(const r of rows){const cols=Object.keys(r);restored.prepare(`INSERT INTO "${table}" (${cols.map(c=>'"'+c+'"').join(',')}) VALUES (${cols.map(()=>'?').join(',')})`).run(...Object.values(r));}
for(const [table,rows] of Object.entries(snap.content.tables))assert.equal(JSON.stringify(restored.prepare(`SELECT * FROM "${table}" ORDER BY id`).all()),JSON.stringify(rows));
assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');restored.close();
const args={before:'2026-12-04',confirmation:preview.confirmation,backupSha256:snap.sha256};
assert.equal((await admin.archiveEntries(args,'owner')).requiresConfirmation,true,'restore verification is mandatory');
assert.equal((await admin.archiveEntries({...args,restoreVerified:true,backupSha256:'wrong'},'owner')).requiresConfirmation,true);
const done=await admin.archiveEntries({...args,restoreVerified:true},'owner');assert.equal(done.archived,3);
assert.equal((await admin.listManaged()).length,3);
assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM editorial_entries").first()).n,6,'archive retains original rows');
const back=await admin.restoreOperation(done.operationId,'owner');assert.equal(back.restored,3);
assert.equal((await admin.restoreOperation(done.operationId,'owner')).restored,0,'restore is idempotent');
await admin.setResult('new','WIN','owner');await admin.setResult('new','LOSS','owner');await admin.setResult('new','VOID','owner');
let results=(await admin.listManaged()).filter(r=>r.reference_id==='new' && r.status==='published');assert.equal(results.length,1);assert.equal(results[0].payload.outcome,'VOID');
await assert.rejects(()=>admin.setResult('missing','WIN','owner'));
await assert.rejects(()=>admin.setResult('new','UNVERIFIED','owner'));
await admin.updatePrediction('new',{kind:'prediction',title:'Edited',payload:{...p,selections:[{...p.selections[0],odds:2.5}]}},'owner');
assert.equal((await admin.listManaged()).find(r=>r.id==='new').status,'published');
await assert.rejects(()=>admin.updatePrediction('new',{kind:'prediction',title:'Bad',payload:{...p,selections:[{...p.selections[0],odds:-1}]}},'owner'));
const del=await admin.archiveEntries({id:'new',kind:'prediction'},'owner');assert.equal(del.count,2);
const deleted=await admin.archiveEntries({id:'new',kind:'prediction',backupSha256:del.backupSha256,confirmation:del.confirmation,restoreVerified:true},'owner');assert.equal(deleted.archived,2);
assert.ok(!(await admin.listManaged()).some(r=>r.id==='new' || r.reference_id==='new'));
await admin.restoreOperation(deleted.operationId,'owner');
// A concurrent write between snapshot verification and the mutation aborts the entire archive.
const racePreview=await admin.archiveEntries({before:'2026-12-04'},'owner');
const raceAdmin=load('lib/admin-management.ts',{env,...historical,...views,validateStoredInput:editorial.validateStoredInput,digest:backup.digest,databaseBackup:async()=>{const snapshot=await backup.databaseBackup();await DB.prepare("UPDATE editorial_entries SET revision=revision+1 WHERE id='old'").run();return snapshot;}});
await assert.rejects(()=>raceAdmin.archiveEntries({before:'2026-12-04',backupSha256:racePreview.backupSha256,confirmation:racePreview.confirmation,restoreVerified:true},'owner'),/Базата е променена/);
assert.equal((await DB.prepare("SELECT status FROM editorial_entries WHERE id='old'").first()).status,'published');env.DB=DB;
// Real report calculations use current rows, excluding archived/unverified results.
const reports=load('lib/editorial.ts',{sofiaDay:()=> '2026-12-04',presentEntry:x=>x,entries:{status:1,createdAt:2},eq:()=>null,desc:()=>null,getDb:()=>({select:()=>({from:()=>({where:()=>({orderBy:async()=> (await DB.prepare("SELECT * FROM editorial_entries WHERE status='published'").all()).results.map(r=>({...r,createdAt:r.created_at,publishedAt:r.published_at}))})})})})});
await admin.setResult('new','WIN','owner');
let report=await reports.publicReport();assert.equal(report.metrics.wins,3);assert.equal(report.metrics.roi,116.7);
await admin.setResult('new','LOSS','owner');report=await reports.publicReport();assert.equal(report.metrics.losses,1);assert.equal(report.metrics.winRate,66.7);
await admin.setResult('new','VOID','owner');report=await reports.publicReport();assert.equal(report.metrics.voids,1);assert.equal(report.metrics.winRate,100);
const historic={date:'2026-12-04',category:'elite',outcome:'WIN',totalOdds:1.79,selections:[
  {home:'Галатасарай',away:'Ризеспор',market:'1П корнери',choice:'W1',odds:1.41},
  {home:'Спортинг',away:'Маритимо',market:'1П корнери',choice:'W1',odds:1.27}]};
await assert.rejects(()=>admin.addHistoricalResult({...historic,date:'2026-02-31'},'owner'),/валидна дата/);
await assert.rejects(()=>admin.addHistoricalResult({...historic,date:'9999-12-04'},'owner'),/валидна дата/);
await assert.rejects(()=>admin.addHistoricalResult({...historic,outcome:'UNVERIFIED'},'owner'),/WIN, LOSS или VOID/);
await assert.rejects(()=>admin.addHistoricalResult({...p,date:'2026-12-04',outcome:'WIN',totalOdds:2.5},'owner'),/вече е публикуван/);
const oldPredictionCount=report.predictions.length;
const saved=await admin.addHistoricalResult(historic,'owner');
await assert.rejects(()=>admin.addHistoricalResult({...historic,outcome:'LOSS',selections:[...historic.selections].reverse()},'owner'),/вече е добавен/);
report=await reports.publicReport();
assert.equal(report.predictions.length,oldPredictionCount);
assert.equal(report.metrics.wins,3); assert.equal(report.metrics.roi,69.8);
const history=views.resultHistory(report.predictions,report.results,'2026-12-06');
assert.equal(history.find(g=>g.date===historic.date).slips.find(s=>s.result?.id===saved.id).result.payload.historical.totalOdds,1.79);
const removal=await admin.archiveEntries({id:saved.id,kind:'result'},'owner');
const removed=await admin.archiveEntries({id:saved.id,kind:'result',backupSha256:removal.backupSha256,confirmation:removal.confirmation,restoreVerified:true},'owner');
assert.equal((await reports.publicReport()).metrics.wins,2);
assert.equal((await admin.restoreOperation(removed.operationId,'owner')).restored,1);
assert.equal((await reports.publicReport()).metrics.wins,3);
console.log('PASS: real D1 edits/results, backup restore, cutoff/new-parent preservation, archive/undo, stale-backup and concurrent-edit guards, WIN/LOSS/VOID/ROI');
} finally {await mf.dispose();}
// All management API and MCP tools reject anonymous callers before database access.
const api=load('app/api/admin/manage/route.ts',{NextResponse:Response,ownerFromRequest:()=>null});
assert.equal((await api.POST(new Request('https://site.test/api/admin/manage',{method:'POST',body:'{}'}))).status,403);
const mcp=load('app/mcp/route.ts',{NextResponse:Response,ownerFromRequest:()=>null});
for(const name of ['list_predictions','update_prediction','delete_prediction','set_result','add_historical_result','delete_result','reset_statistics','publish_prediction']) {
 const response=await mcp.POST(new Request('https://site.test/mcp',{method:'POST',body:JSON.stringify({id:1,method:'tools/call',params:{name,arguments:{}}})}));
 assert.ok((await response.json()).error);
}
console.log('PASS: every administrative MCP operation and endpoint rejects anonymous callers');
