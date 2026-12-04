import { Miniflare } from 'miniflare';
import ts from 'typescript';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("ok")}}',compatibilityDate:'2026-05-22',d1Databases:['DB']});
try {
const DB=await mf.getD1Database('DB');
await DB.batch([
DB.prepare("CREATE TABLE editorial_entries (id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',title TEXT NOT NULL,payload TEXT NOT NULL,reference_id TEXT,created_by TEXT NOT NULL,approved_by TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,published_at TEXT,revision INTEGER NOT NULL DEFAULT 1)"),
DB.prepare('CREATE TABLE editorial_audit (id TEXT PRIMARY KEY,entry_id TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,at TEXT NOT NULL)')]);
await DB.prepare('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT)').run();
await DB.prepare("INSERT INTO d1_migrations VALUES (1,'initial.sql')").run();
const payload=JSON.stringify({image:'a'.repeat(800000)});
for(let i=0;i<4;i++) await DB.prepare('INSERT INTO editorial_entries (id,kind,title,payload,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').bind(String(i),'prediction','Тест',payload,'owner','now','now').run();
const context={exports:{},env:{DB},crypto,TextEncoder,Uint8Array,JSON,Date,Error,Object,Array,String};
vm.runInNewContext(ts.transpileModule(readFileSync('lib/database-backup.ts','utf8').replace(/^import .*;$/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
const backup=await context.exports.databaseBackup();
assert.equal(backup.content.tables.editorial_entries.length,4);
assert.equal(backup.content.tables.d1_migrations[0].name,'initial.sql');
for(const row of backup.content.tables.editorial_entries) assert.equal(row.payload,payload);
console.log('PASS: actual D1 runtime exports >3MB without truncating records');
} finally {await mf.dispose();}
