import type {Language} from './i18n';

// Fixture-specific labels for legacy historical slips without a competition field.
const fixtureLeagues: Record<string,string> = {
 '2026-12-04|галатасарай|ризеспор':'Turkey · Süper Lig',
 '2026-12-04|спортинг|маритимо':'Portugal · Primeira Liga',
 '2026-12-06|бешикташ|самсунспор':'Turkey · Süper Lig',
 '2026-12-06|мидтиланд|силкеборг':'Denmark · Superliga',
};
const labels = [
 ['Scotland · Premier League','Шотландия · Премиършип','Scotland · Premiership'],
 ['England · Championship','Англия · Чемпиъншип','England · Championship'],
 ['Germany · Bundesliga','Германия · Бундеслига','Germany · Bundesliga'],
 ['Turkey · Süper Lig','Турция · Суперлига','Turkey · Süper Lig'],
 ['Denmark · Superliga','Дания · Суперлига','Denmark · Superliga'],
 ['Portugal · Primeira Liga','Португалия · Примейра лига','Portugal · Primeira Liga'],
 ['Ла Лига','Испания · Ла Лига','Spain · La Liga'],
 ['Серия А','Италия · Серия А','Italy · Serie A'],
 ['Лига 1','Франция · Лига 1','France · Ligue 1'],
];
const key=(name:string)=>name.trim().replace(/\s+/g,' ').toLowerCase();
export function resultLeague(date:string,match:{home:string;away:string;league?:string},language:Language):string {
 const fixture=[date,key(match.home),key(match.away)].join('|');
 const raw=match.league?.trim() || fixtureLeagues[fixture] || '';
 const label=labels.find(row=>row.some(value=>key(value)===key(raw)));
 return label ? label[language==='en'?2:1] : raw;
}
