// Run after a production build: node tests/staging-publication.mjs
// Test the built worker against disposable D1; never edits the live Site.
import { createHmac, randomBytes } from 'node:crypto';
const testKey = randomBytes(32).toString('hex');
const origin = 'https://bazarsport.example.test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Miniflare } from 'miniflare';

const dir = resolve('dist/server');
const mf = new Miniflare({
  modulesRoot: dir,
  modules: ['index.js', ...readdirSync(dir,{recursive:true}).filter(name=>name!=='index.js' && /\.m?js$/.test(name))]
    .map(name=>({type:'ESModule',path:resolve(dir,name)})),
  compatibilityDate: '2026-05-15', compatibilityFlags: ['nodejs_compat'],
  bindings: { BAZARSPORT_AUTH_MODE:'github-oauth', GITHUB_AUTH_ORIGIN:origin, GITHUB_OWNER_ID:'123456', AUTH_SESSION_KEY:testKey, GITHUB_CLIENT_ID:'test', GITHUB_CLIENT_SECRET:'test', OWNER_EMAIL: 'owner@example.test' }, d1Databases: ['DB'],
});
try {
  const db = await mf.getD1Database('DB');
  for (const migration of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()) {
    await db.batch(readFileSync('drizzle/'+migration,'utf8').split('--> statement-breakpoint').map(sql=>db.prepare(sql.trim())));
  }
  const session = Buffer.from(JSON.stringify({version:1,kind:'session',sub:'123456',exp:Math.floor(Date.now()/1000)+300})).toString('base64url');
  const signature = createHmac('sha256',testKey).update(session).digest('base64url');
  const headers = { 'Content-Type':'application/json', origin, cookie:'__Host-bazarsport_session='+session+'.'+signature };
  for (const path of ['/api/admin/backup','/api/drafts']) {
    const denied=await mf.dispatchFetch(origin+path,{headers:{'oai-authenticated-user-id':'forged','oai-authenticated-user-email':'owner@example.test'}});
    assert.ok([401,403].includes(denied.status),path+' must reject unsigned requests');
  }
  assert.equal((await mf.dispatchFetch(origin+'/admin',{headers})).status,200);
  const request = (path, method, data, auth = true) => mf.dispatchFetch('https://bazarsport.example.test'+path,{ method, headers:auth?headers:{origin}, body: data ? JSON.stringify(data) : undefined });
  const json = async (path, method, data, status = 200, auth = true) => {
    const res = await request(path, method, data, auth);
    const body = await res.text();
    assert.equal(res.status, status, path+': '+body);
    return JSON.parse(body);
  };
  const approve = (id, status, extra = {}) => json('/api/drafts/'+id,'POST',{action:'publish',...extra},status);
  const mcp = async (name, args) => {
    const response=await json('/mcp','POST',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
    return response.result;
  };
  const now=new Date().toISOString();
  const stats=(await json('/api/public','GET',undefined,200,false)).metrics;
  const ids=[];
  const cornerPage = async () => {
    const page = await request('/predictions/?category=corner-hunter','GET',undefined,false);
    assert.equal(page.status,200);
    return page.text();
  };
  const strikePage = async () => {
    const page = await request('/predictions/?category=bet-strike','GET',undefined,false);
    assert.equal(page.status,200);
    return page.text();
  };
  assert.match(await strikePage(),/В момента няма публикувана прогноза в BET STRIKE/);
  const home = readFileSync('dist/client/index.html','utf8');
  assert.match(home,/platform-card--bet-strike" href="\/predictions\/\?category=bet-strike"/);
  assert.match(home,/platform-card--corner-hunter" href="\/predictions\/\?category=corner-hunter"/);
  const allPicks = async () => {
    const page = await request('/predictions/','GET',undefined,false);
    assert.equal(page.status,200);
    return (await page.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  };
  const group = (html,id) => html.match(new RegExp('<section[^>]*data-prediction-category="'+id+'"[^>]*>([\\s\\S]*?)</section>'))?.[1];
  const empty = await allPicks();
  assert.match(empty,/Няма активни публикувани прогнози/);
  assert.doesNotMatch(empty,/data-prediction-category/);
  assert.match(await cornerPage(),/В момента няма публикувана прогноза за корнери/);
  for(const category of ['quantbet','elite']) {
    const payload={category,analysis:'Stats and form',risk:'Variance',selections:[{
      home:'SmokeHome-'+category,away:'SmokeAway',league:'Test League',kickoff:new Date(Date.now()+36*3600000).toISOString(),
      market:category==='elite'?'1П корнери (3-way)':'Краен победител',choice:category==='elite'?'W1':'1',odds:1.75,
      oddsSource:'owner_slip',sources:[],slipImage:'data:image/png;base64,dGVzdA==',
    }]};
    const owner=category==='elite'
      ? JSON.parse((await mcp('create_prediction_draft',{title:'Owner '+category,...payload})).content[0].text)
      : await json('/api/drafts','POST',{kind:'prediction',title:'Owner '+category,payload},201);
    assert.deepEqual(owner.validation,[]);
    const check = () => json('/api/public','GET',undefined,200,false);
    assert.ok(!(await check()).predictions.some(p=>p.id===owner.id),'Public response excludes drafts');
    await json('/api/drafts/'+owner.id,'POST',{action:'publish'},403,false);
    if(category==='elite'){
      const published=await mcp('publish_prediction',{id:owner.id,ownerConfirmed:true});
      assert.equal(published.isError,false,JSON.stringify(published));
    } else assert.equal((await approve(owner.id,200)).status,'published');
    ids.push(owner.id);
    const report=await check();
    const publicSlip=report.predictions.find(p=>p.id===owner.id);
    assert.ok(publicSlip,'Public API includes slip immediately, no second approval');
    assert.equal(publicSlip.payload.selections[0].slipImage,undefined);
    assert.deepEqual(report.metrics,stats);
    const page=await request('/predictions','GET',undefined,false);
    assert.equal(page.status,200);
    assert.match(await page.text(),new RegExp('SmokeHome-'+category),'Page renders the new future prediction');
    const grouped = await allPicks();
    const strike = group(grouped,'bet-strike');
    const corner = group(grouped,'corner-hunter');
    assert.match(strike,/SmokeHome-quantbet/);
    assert.doesNotMatch(strike,/SmokeHome-elite/);
    if(category==='elite'){
      assert.match(corner,/SmokeHome-elite/);
      assert.doesNotMatch(corner,/SmokeHome-quantbet/);
      assert.ok(grouped.indexOf('data-prediction-category="bet-strike"') < grouped.indexOf('data-prediction-category="corner-hunter"'));
    } else assert.equal(corner,undefined);
    assert.doesNotMatch(grouped,/Няма активни публикувани прогнози/);
    const strikeHtml = await strikePage();
    assert.match(strikeHtml,/>BET STRIKE<\/h1>/);
    assert.match(strikeHtml,/SmokeHome-quantbet/);
    assert.doesNotMatch(strikeHtml,/SmokeHome-elite|data-prediction-category/);
    const cornerHtml = await cornerPage();
    assert.doesNotMatch(cornerHtml,/SmokeHome-quantbet/);
    if(category==='elite'){
      assert.match(cornerHtml,/SmokeHome-elite/);
      assert.doesNotMatch(cornerHtml,/В момента няма публикувана прогноза за корнери/);
    } else assert.match(cornerHtml,/В момента няма публикувана прогноза за корнери/);
    const ai=structuredClone(payload);
    Object.assign(ai.selections[0],{oddsSource:'independent_urls',oddsCheckedAt:now, fixtureVerified:true, fixtureCheckedAt:now, fixtureSources:['https://fixtures.example.test/page']});
    const draft=await json('/api/drafts','POST',{kind:'prediction',title:'AI '+category,payload:ai},201);
    const list=await json('/api/drafts','GET');
    assert.deepEqual(list.entries.find(e=>e.id===draft.id).validation,draft.validation);
    assert.match(draft.validation.join(' '),/два независими/);
    const denied=await approve(draft.id,400,{manualApproval:true});
    assert.match(denied.error,/два независими/);
    const deniedMcp=await mcp('publish_prediction',{id:draft.id,ownerConfirmed:true});
    assert.equal(deniedMcp.isError,true);
    assert.match(deniedMcp.content[0].text,/два независими/);
    assert.ok(!(await check()).predictions.some(p=>p.id===draft.id));
    ai.selections[0].sources=['https://first.example.test/odds','https://second.example.test/odds'];
    const patched=await json('/api/drafts/'+draft.id,'PATCH',{kind:'prediction',title:'AI '+category,payload:ai});
    assert.deepEqual(patched.validation,[]);
    assert.equal((await approve(draft.id,200)).status,'published');
    ids.push(draft.id);
  }
  const report=await json('/api/public','GET',undefined,200,false);
  assert.deepEqual(report.predictions.map(p=>p.id).sort(),ids.sort());
  assert.deepEqual(report.metrics,stats);
  console.log('PASS: staging Worker + isolated D1: both categories, UI/API and MCP approval, AI gate, immediate public page, no statistics changes');
} finally { await mf.dispose(); }
