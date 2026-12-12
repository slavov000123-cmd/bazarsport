import { env } from 'cloudflare:workers';

const PROJECT = 'appgprj_6aeec37a12208191a7eab5d0b663ed48';
// SQLite and D1's internal state is provider-owned, not application data.
// Include every other table, including migration bookkeeping, without a fixed schema assumption.
const schemaSQL = `SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' ORDER BY type,name`;
type SchemaRow = {type:string;name:string;tbl_name:string;sql:string};
const quoted = (name:string) => '"' + name.replace(/"/g,'""') + '"';
export async function databaseBackup() {
  if (!env.DB) throw Error('BACKUP_DB_UNAVAILABLE');
  let discovered: SchemaRow[];
  try { discovered = (await env.DB.batch([env.DB.prepare(schemaSQL)]))[0].results as SchemaRow[]; }
  catch { throw Error('BACKUP_SCHEMA_READ_FAILED'); }
  const tables = discovered.filter(row => row.type === 'table').map(row => row.name);
  if (!tables.includes('editorial_entries') || !tables.includes('editorial_audit')) throw Error('BACKUP_REQUIRED_TABLE_MISSING');
  let snapshot: D1Result[];
  try {
    // All reads share one transaction. Each row remains separate to avoid D1's per-value limit.
    snapshot = await env.DB.batch([
      env.DB.prepare(schemaSQL),
      ...tables.map(name => env.DB!.prepare(`SELECT * FROM ${quoted(name)}`)),
    ]);
  } catch { throw Error('BACKUP_DATA_READ_FAILED'); }
  if (JSON.stringify(snapshot[0].results) !== JSON.stringify(discovered)) throw Error('BACKUP_SCHEMA_CHANGED');
  const data: Record<string, Record<string,unknown>[]> = Object.create(null);
  tables.forEach((name,index) => {
    const rows = snapshot[index+1].results as Record<string,unknown>[];
    // Stable ordering for application records, without assuming column order or discarding new columns.
    data[name] = [...rows].sort((a,b) => String(a.id ?? JSON.stringify(a)).localeCompare(String(b.id ?? JSON.stringify(b))));
  });
  const content = {project:PROJECT,schema:snapshot[0].results,tables:data};
  let sha256:string;
  try { sha256 = await digest(content); } catch { throw Error('BACKUP_DIGEST_FAILED'); }
  return {format:'bazarsport-backup-v1',createdAt:new Date().toISOString(),content,sha256};
}
export async function digest(value:unknown) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
