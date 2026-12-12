import { NextRequest, NextResponse } from 'next/server';
import { ownerFromRequest } from '@/lib/owner';
import { databaseBackup } from '@/lib/database-backup';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const headers = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
  if (!ownerFromRequest(request)) return NextResponse.json({error:'Забранен достъп.'},{status:403,headers});
  try { return NextResponse.json(await databaseBackup(), {headers:{...headers,'Content-Disposition':'attachment; filename="bazarsport-backup.json"'}}); }
  catch (error) {
    const allowed = ['BACKUP_DB_UNAVAILABLE','BACKUP_SCHEMA_READ_FAILED','BACKUP_REQUIRED_TABLE_MISSING','BACKUP_DATA_READ_FAILED','BACKUP_SCHEMA_CHANGED','BACKUP_DIGEST_FAILED'];
    const code = error instanceof Error && allowed.includes(error.message) ? error.message : 'BACKUP_UNEXPECTED_ERROR';
    console.error('BAZARSPORT_BACKUP_FAILED', code);
    return NextResponse.json({error:'Архивът не е създаден.',code},{status:500,headers});
  }
}
