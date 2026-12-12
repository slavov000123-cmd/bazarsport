import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const cache={};
function load(name){if(cache[name])return cache[name];const context={exports:{},require:p=>load(p.replace('./',''))};vm.runInNewContext(ts.transpileModule(readFileSync('lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);return cache[name]=context.exports;}
const {translate:t,normalizeLanguage,languageKey}=load('i18n');
assert.equal(languageKey,'bazarsport-language');
assert.equal(normalizeLanguage('en'),'en');assert.equal(normalizeLanguage('invalid'),'bg');
assert.equal(t('Прогнози','en'),'Predictions');assert.equal(t('Прогнози','bg'),'Прогнози');
assert.equal(t('QuantBet ELITE — Двойка 2.02 — 15.11.2026','en'),'QuantBet ELITE — Double 2.02 — 15.11.2026');
assert.equal(t('1П корнери (3-way)','en'),'1H corners (3-way)');
assert.equal(t('Франция','en'),'France');assert.equal(t('Хърватия','en'),'Croatia');
assert.equal(t('QuantBet 2.0 — 15.11.2026 — Хърватия 1 + Испания 1X (1.96)','en'),'QuantBet 2.0 — 15.11.2026 — Croatia 1 + Spain 1X (1.96)');
assert.equal(t('W1','en'),'W1');assert.equal(t('2.0234','en'),'2.0234');
assert.equal(t('Непознат авторски текст','en'),'Непознат авторски текст');
// Every translated UI key must be covered by the dictionary.
for(const file of ['app/predictions/PredictionsView.tsx','app/mobile/MobileApp.tsx']){
const src=readFileSync(file,'utf8');for(const match of src.matchAll(/t\("([^"\n]*[А-Яа-я][^"\n]*)"\)/g)) assert.notEqual(t(match[1],'en'),match[1],match[1]);
}
console.log('PASS: EN/BG UI coverage, national teams, slip and market templates, unchanged odds and unknown editorial content');

const {translateTeam}=load('i18n');
for(const [bg,en] of [['Манчестър Сити','Manchester City'],['Челси','Chelsea'],['Селтик','Celtic'],['Леверкузен','Bayer Leverkusen'],['Левски','Levski Sofia'],['ЦСКА','CSKA Sofia'],['Франция','France'],['Хъл Сити','Hull City']]) {
 assert.equal(translateTeam(bg,'en'),en);assert.equal(translateTeam(bg,'bg'),bg);
}
assert.equal(translateTeam('Chelsea','en'),'Chelsea');
assert.equal(translateTeam('  ЧЕЛСИ  ','en'),'Chelsea');
assert.equal(translateTeam('Нов отбор','en'),'Nov otbor');
console.log('PASS: club aliases, national teams, BG preservation and Latin fallback');

assert.equal(translateTeam('Celtic','bg'),'Селтик');
assert.equal(translateTeam('St Johnstone','bg'),'Сейнт Джонстън');
assert.equal(translateTeam('Bayer 04 Leverkusen','bg'),'Байер Леверкузен');
assert.equal(translateTeam('Мидтиланд','en'),'FC Midtjylland');
assert.equal(translateTeam('Ризеспор','en'),'Çaykur Rizespor');
const {resultLeague}=load('result-leagues');
assert.equal(resultLeague('2026-12-05',{home:'Celtic',away:'St Johnstone',league:'Scotland · Premier League'},'bg'),'Шотландия · Премиършип');
assert.equal(resultLeague('2026-12-06',{home:'Мидтиланд',away:'Силкеборг'},'en'),'Denmark · Superliga');
assert.equal(resultLeague('2026-12-04',{home:'Спортинг',away:'Маритимо'},'bg'),'Португалия · Примейра лига');
assert.equal(resultLeague('2026-12-03',{home:'Спортинг',away:'Маритимо'},'bg'),'');
console.log('PASS: both result languages and date-specific competition metadata');
