import { NextRequest, NextResponse } from 'next/server';
import type { EntryInput } from '@/lib/editorial';
import { ownerFromRequest } from '@/lib/owner';
import { addHistoricalResult, archiveEntries, setResult, restoreOperation, updatePrediction } from '@/lib/admin-management';
export const dynamic='force-dynamic';
export async function POST(request:NextRequest) {
  const actor=ownerFromRequest(request);
  if(!actor || request.headers.get('origin')!==new URL(request.url).origin) return NextResponse.json({error:'Забранен достъп.'},{status:403});
  try {
    const a=await request.json() as {action:string;historical?:unknown;id:string;outcome:string;input:EntryInput;operationId:string;before?:string;kind?:string;backupSha256?:string;confirmation?:string;restoreVerified?:boolean};
    let result;
    if(a.action==='set_result') result=await setResult(a.id,a.outcome,actor);
    else if(a.action==='add_historical_result') result=await addHistoricalResult(a.historical,actor);
    else if(a.action==='update') result=await updatePrediction(a.id,a.input,actor);
    else if(a.action==='delete' || a.action==='reset') result=await archiveEntries(a,actor);
    else if(a.action==='restore') result=await restoreOperation(a.operationId,actor);
    else throw Error('Непознато действие.');
    return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch(e) { return NextResponse.json({error:e instanceof Error?e.message:'Грешка.'},{status:400}); }
}
