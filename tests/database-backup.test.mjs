import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(`CREATE TABLE editorial_entries (id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',title TEXT NOT NULL,payload TEXT NOT NULL,reference_id TEXT,created_by TEXT NOT NULL,approved_by TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,published_at TEXT,revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE editorial_audit (id TEXT PRIMARY KEY,entry_id TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,at TEXT NOT NULL);`);
const insert=(id,ref=null)=>sqlite.prepare('INSERT INTO editorial_entries VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(id,ref?'result':'prediction','published','Тест',JSON.stringify({description:'Ж'.repeat(5000),image:'x'.repeat(10000)}),ref,'owner','owner','now','now','now',1);
insert('p');insert('r','p');
sqlite.prepare('INSERT INTO editorial_audit VALUES (?,?,?,?,?)').run('a','r','owner','publish','now');
let race=null;
const DB={prepare(sql){let args=[];return {bind(...a){args=a;return this;},sql,get args(){return args;},async first(){return sqlite.prepare(sql).get(...args);}};},async batch(statements){if(race){const cb=race;race=null;cb();}sqlite.exec('BEGIN');try{const results=statements.map(s=>{const stmt=sqlite.prepare(s.sql);if(s.sql.trim().startsWith('SELECT')) return {results:stmt.all(...s.args),meta:{changes:0}};return {results:[],meta:{changes:Number(stmt.run(...s.args).changes)}};});sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const context={exports:{},env:{DB},crypto,TextEncoder,Uint8Array,JSON,Date,Error,Object,Array,String};
vm.runInNewContext(ts.transpileModule(readFileSync('lib/database-backup.ts','utf8').replace(/^import .*;$/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
const {databaseBackup}=context.exports;
let backup=await databaseBackup();assert.equal(backup.content.tables.editorial_entries.length,2);assert.ok(backup.content.tables.editorial_entries[0].payload.length>15000);
// Restore the exact archive into a separate SQLite database and compare every row.
const restored=new DatabaseSync(':memory:');
for(const row of backup.content.schema.filter(r=>r.type==='table'))restored.exec(row.sql);
for(const row of backup.content.schema.filter(r=>r.type!=='table'))restored.exec(row.sql);
for(const [table,rows] of Object.entries(backup.content.tables))for(const row of rows){const cols=Object.keys(row);restored.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(()=>'?').join(',')})`).run(...Object.values(row));}
for(const table of Object.keys(backup.content.tables)) assert.equal(JSON.stringify(restored.prepare(`SELECT * FROM ${table} ORDER BY id`).all()),JSON.stringify(backup.content.tables[table]));

assert.equal(backup.sha256, await context.exports.digest(backup.content));
assert.equal(sqlite.prepare('SELECT count(*) n FROM editorial_entries').get().n,2);
sqlite.exec("CREATE TABLE extra (id TEXT); INSERT INTO extra VALUES ('preserved')");
const extended=await databaseBackup();assert.equal(extended.content.tables.extra[0].id,'preserved');
sqlite.exec("ALTER TABLE editorial_entries ADD COLUMN extra_note TEXT DEFAULT 'keep me'");
assert.equal((await databaseBackup()).content.tables.editorial_entries[0].extra_note,'keep me');
console.log('PASS: full archive restores all Unicode/image payloads and rows; source unchanged; additional tables and columns preserved');

let exportsCalled=0;
const routeContext={exports:{},ownerFromRequest:()=>null,databaseBackup:async()=>{exportsCalled++;return backup;},NextResponse:{json:(body,options={})=>({body,status:options.status??200,headers:options.headers})}};
vm.runInNewContext(ts.transpileModule(readFileSync('app/api/admin/backup/route.ts','utf8').replace(/^import .*;$/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,routeContext);
assert.equal((await routeContext.exports.GET(new Request('https://example.test/api/admin/backup'))).status,403);
assert.equal(exportsCalled,0);
routeContext.ownerFromRequest=()=> 'owner';
const download=await routeContext.exports.GET(new Request('https://example.test/api/admin/backup'));
assert.equal(download.status,200);assert.equal(download.headers['Cache-Control'],'private, no-store');assert.match(download.headers['Content-Disposition'],/attachment/);
assert.equal(routeContext.exports.DELETE,undefined);
console.log('PASS: archive endpoint denies anonymous access before database read and supports no destructive method');
