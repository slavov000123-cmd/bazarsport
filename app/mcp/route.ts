import { NextRequest, NextResponse } from "next/server";
import { approvalErrors, createDraft, publicReport, readEntries, type EntryInput, type PredictionPayload, type ResultPayload } from "@/lib/editorial";
import { ownerFromRequest } from "@/lib/owner";

import {databaseBackup} from '@/lib/database-backup';
import {addHistoricalResult, listManaged, updatePrediction, archiveEntries, setResult, publishPrediction, restoreOperation} from '@/lib/admin-management';
export const dynamic = "force-dynamic";

const managementTools = [
 {name:'export_database_backup',description:'Owner-only full consistent original database backup with schema, all tables and SHA-256. Save privately and verify restore before reset/delete. Never publish backup contents to GitHub.',inputSchema:{type:'object',properties:{}}},
 {name:'list_predictions',description:'Owner-only active predictions and results, including drafts. Read only.',inputSchema:{type:'object',properties:{}}},
 {name:'update_prediction',description:'Owner-only edit of an existing prediction or result. Keeps publication status and writes an audit record.',inputSchema:{type:'object',required:['id','input'],properties:{id:{type:'string'},input:{type:'object',required:['kind','title','payload'],properties:{kind:{type:'string',enum:['prediction','result']},title:{type:'string'},payload:{type:'object',additionalProperties:true}}}}}},
 ...['delete_prediction','delete_result','reset_statistics'].map(name=>({name,description:'Owner only. First call previews affected records without changing data. Before execution, download a fresh full backup from backupUrl, verify restoration and obtain explicit owner confirmation. Supply the returned exact confirmation and backupSha256 with restoreVerified=true only after that verification. Reset archives records before the Sofia date and preserves newer publications and their parents. All removals are reversible and audited.',annotations:{destructiveHint:true},inputSchema:{type:'object',required:name==='reset_statistics'?['before']:['id'],properties:{id:{type:'string'},before:{type:'string',description:'Exclusive Sofia date, e.g. 2026-12-04; publications on or after it are preserved.'},backupSha256:{type:'string'},confirmation:{type:'string'},restoreVerified:{type:'boolean'}}}})),
 {name:'set_result',description:'Owner-only explicit confirmation of WIN/LOSS/VOID for a published prediction. Changes result and recalculates statistics; never infer or invent an outcome. Requires ownerConfirmed=true.',inputSchema:{type:'object',required:['predictionId','outcome','ownerConfirmed'],properties:{predictionId:{type:'string'},outcome:{type:'string',enum:['WIN','LOSS','VOID']},ownerConfirmed:{type:'boolean'}}}},
 {name:'add_historical_result',description:'Owner-only. Publish a dated historical result without a corresponding forecast and include it in virtual statistics. Use only after the owner has confirmed the exact past slip and its WIN/LOSS/VOID. It is not a forecast and does not place a wager.',inputSchema:{type:'object',required:['date','category','outcome','totalOdds','selections','ownerConfirmed'],properties:{
  date:{type:'string',description:'Sofia calendar date YYYY-MM-DD'},category:{type:'string',enum:['quantbet','elite']},
  outcome:{type:'string',enum:['WIN','LOSS','VOID']},totalOdds:{type:'number'},ownerConfirmed:{type:'boolean'},
  selections:{type:'array',minItems:1,maxItems:12,items:{type:'object',required:['home','away','market','choice'],properties:{
   home:{type:'string'},away:{type:'string'},league:{type:'string',description:'Verified competition, if known'},market:{type:'string'},choice:{type:'string'},odds:{type:'number'}
  }}}
 }}},
 {name:'publish_prediction',description:'Publish an existing prediction draft only with explicit owner approval. For both categories, owner_slip odds do not need source URLs; AI odds need two independent URLs per selection. Never relabel AI odds as owner_slip.',inputSchema:{type:'object',required:['id','ownerConfirmed'],properties:{id:{type:'string'},ownerConfirmed:{type:'boolean'}}}},
 {name:'restore_admin_operation',description:'Owner-only restore of an archived deletion/reset operation without overwriting later edits.',inputSchema:{type:'object',required:['operationId'],properties:{operationId:{type:'string'}}}},
];
const tools = [
 ...managementTools,
  {
    name: "create_prediction_draft",
    description: "Save an UNPUBLISHED BAZARSPORT BET STRIKE or CORNER HUNTER prediction draft for Ivaylo to review. Never invent fixtures, odds, sources or kickoff times. For both categories, set oddsSource=owner_slip only for odds actually supplied by the owner; two independent odds URLs and a price-check timestamp remain required for AI selections (including when oddsSource is omitted). For CORNER HUNTER, verify the fixture and kickoff with fixtureVerified, fixtureCheckedAt and a reliable fixtureSources URL; the owner may confirm fixtures for owner_slip at approval. Incomplete drafts remain unpublished. This tool cannot publish.",
    inputSchema: { type: "object", required: ["title", "category", "analysis", "risk", "selections"], properties: {
      title: { type: "string" }, category: { type: "string", enum: ["quantbet", "elite"], description: "Stable IDs: quantbet = BET STRIKE (2–3 selections, target odds 1.85–2.15); elite = CORNER HUNTER (first-half corners 3-way W1; ties lose)." },
      analysis: { type: "string" }, risk: { type: "string" },
      selections: { type: "array", minItems: 1, maxItems: 3, items: { type: "object", required: ["home","away","league","kickoff","market","choice","odds"], properties: {
        homeLogo: { type: "string", description: "Optional verified club crest HTTPS URL from an official or licensed source; omit when unknown." },
        awayLogo: { type: "string", description: "Optional verified away club crest HTTPS URL; omit when unknown." },
        homeCountry: { type: "string", description: "Country flag code for the home national team or club country: ISO alpha-2 (FR, HR, etc.), GB-ENG, GB-SCT, GB-WLS. Supply for clubs; omit if unknown." },
        awayCountry: { type: "string", description: "Country flag code for the away national team or club country; same format as homeCountry. Supply for clubs; omit if unknown." },
        home: { type: "string" }, away: { type: "string" }, league: { type: "string" }, kickoff: { type: "string", description: "ISO date with timezone" },
        market: { type: "string" }, choice: { type: "string" }, odds: { type: "number" }, oddsCheckedAt: { type: "string", description: "ISO date with timezone" },
        oddsSource: { type: "string", enum: ["independent_urls", "owner_slip"] },
        bookmaker: { type: "string", description: "Bookmaker if known; otherwise omit" },
        oddsReceivedAt: { type: "string", description: "Actual receipt timestamp with timezone; not a market verification" },
        slipImage: { type: "string", description: "Optional HTTPS image URL or image data URL" },
        fixtureVerified: { type: "boolean" }, fixtureCheckedAt: { type: "string" },
        fixtureSources: { type: "array", items: { type: "string" }, description: "At least one reliable fixture and kickoff verification URL, separate from odds; no historical corner statistics required" },
        sources: { type: "array", items: { type: "string" }, description: "Two independent odds URLs for each AI selection in either category; optional for owner_slip" },
      } } },
    } },
  },
  {
    name: "create_result_draft",
    description: "Save an UNPUBLISHED verified result proposal for a previously published prediction. Ivaylo must approve it. Require independently checked final score or first-half corner stats, without guessing.",
    inputSchema: { type: "object", required: ["title","predictionId","outcome","checkedAt","sources","description"], properties: {
      title: { type: "string" }, predictionId: { type: "string" },
      outcome: { type: "string", enum: ["WIN","LOSS","VOID","UNVERIFIED"] },
      checkedAt: { type: "string", description: "ISO time with timezone" },
      cornerResults: { type: "array", description: "CORNER HUNTER: verified first-half home/away corner counts in selection order; draw loses", items: { type: "object", required: ["home","away"], properties: { home: { type: "integer", minimum: 0 }, away: { type: "integer", minimum: 0 } } } },
      sources: { type: "array", items: { type: "string" } }, description: { type: "string" },
    } },
  },
  { name: "list_editorial_drafts", description: "List pending BAZARSPORT drafts and their source details for owner review; never publishes anything.", inputSchema: { type: "object", properties: {} } },
  { name: "get_bazarsport_public_report", description: "Get published predictions, published verified results, and virtual WIN/LOSS/ROI statistics.", inputSchema: { type: "object", properties: {} } },
];

function respond(id: unknown, result?: unknown, error?: string) {
  return NextResponse.json(error ? { jsonrpc: "2.0", id, error: { code: -32000, message: error } } : { jsonrpc: "2.0", id, result });
}
function toolText(data: unknown) { return { content: [{ type: "text", text: JSON.stringify(data) }], isError: false }; }

export async function POST(request: NextRequest) {
  let message: { id?: unknown; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
  try { message = await request.json(); } catch { return respond(null, undefined, "Невалиден JSON."); }
  const id = message.id ?? null;
  if (message.method === "server/discover") return respond(id, { supportedVersions: ["2026-07-28"], capabilities: { tools: {} } });
  if (message.method === "tools/list") return respond(id, { tools });
  if (message.method !== "tools/call") return respond(id, undefined, "Неподдържан метод.");
  const owner = ownerFromRequest(request);
  if (!owner) return respond(id, undefined, "Само собственикът на BAZARSPORT може да използва редакционните инструменти.");
  const args = message.params?.arguments || {};
  try {
    switch (message.params?.name) {
      case 'export_database_backup': return respond(id,toolText(await databaseBackup()));
      case 'list_predictions': return respond(id,toolText(await listManaged()));
      case 'update_prediction': return respond(id,toolText(await updatePrediction(String(args.id||''),args.input as EntryInput,owner)));
      case 'set_result':
        if(args.ownerConfirmed!==true) throw Error('Изисква се потвърден от собственика резултат.');
        return respond(id,toolText(await setResult(String(args.predictionId||''),String(args.outcome||''),owner)));
      case 'add_historical_result':
        if(args.ownerConfirmed!==true) throw Error('Изисква се потвърден от собственика резултат.');
        return respond(id,toolText(await addHistoricalResult(args,owner)));
      case 'publish_prediction': return respond(id,toolText(await publishPrediction(String(args.id||''),owner,args.ownerConfirmed===true)));
      case 'delete_prediction': case 'delete_result': case 'reset_statistics':
        return respond(id,toolText(await archiveEntries({id:String(args.id||''),kind:message.params.name==='delete_result'?'result':'prediction',before:message.params.name==='reset_statistics'?String(args.before||''):undefined,backupSha256:String(args.backupSha256||''),confirmation:String(args.confirmation||''),restoreVerified:args.restoreVerified===true},owner)));
      case 'restore_admin_operation': return respond(id,toolText(await restoreOperation(String(args.operationId||''),owner)));

      case "create_prediction_draft": {
        const input: EntryInput = { kind: "prediction", title: String(args.title || ""), payload: {
          category: args.category, analysis: args.analysis, risk: args.risk, selections: args.selections,
        } as PredictionPayload };
        return respond(id, toolText(await createDraft(input, owner)));
      }
      case "create_result_draft": {
        const input: EntryInput = { kind: "result", title: String(args.title || ""), payload: {
          predictionId: args.predictionId, outcome: args.outcome, checkedAt: args.checkedAt, sources: args.sources, description: args.description, cornerResults: args.cornerResults,
        } as ResultPayload };
        return respond(id, toolText(await createDraft(input, owner)));
      }
      case "list_editorial_drafts": return respond(id, toolText((await readEntries()).filter(r => r.status === "draft").map(r => ({ ...r, validation: approvalErrors(r as EntryInput) }))));
      case "get_bazarsport_public_report": return respond(id, toolText(await publicReport()));
      default: return respond(id, undefined, "Непознат инструмент.");
    }
  } catch (e) { return respond(id, { content: [{ type: "text", text: e instanceof Error ? e.message : "Грешка." }], isError: true }); }
}
