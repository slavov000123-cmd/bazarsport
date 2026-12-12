export const countries: Record<string, string[]> = {
  FR: ['France','Франция'], TR: ['Turkey','Türkiye','Турция'], HR: ['Croatia','Хърватия'], CZ: ['Czechia','Czech Republic','Чехия'], ES: ['Spain','Испания'],
  'GB-ENG': ['England','Англия'], 'GB-SCT': ['Scotland','Шотландия'], 'GB-WLS': ['Wales','Уелс'], 'GB-NIR': ['Northern Ireland','Северна Ирландия'],
  BG: ['Bulgaria','България'], DE: ['Germany','Германия'], IT: ['Italy','Италия'], PT: ['Portugal','Португалия'], NL: ['Netherlands','Нидерландия','Холандия'], BE: ['Belgium','Белгия'],
  GR: ['Greece','Гърция'], RS: ['Serbia','Сърбия'], RO: ['Romania','Румъния'], HU: ['Hungary','Унгария'], PL: ['Poland','Полша'], UA: ['Ukraine','Украйна'], RU: ['Russia','Русия'],
  AT: ['Austria','Австрия'], CH: ['Switzerland','Швейцария'], DK: ['Denmark','Дания'], SE: ['Sweden','Швеция'], NO: ['Norway','Норвегия'], FI: ['Finland','Финландия'], IS: ['Iceland','Исландия'],
  IE: ['Ireland','Republic of Ireland','Ирландия'], SK: ['Slovakia','Словакия'], SI: ['Slovenia','Словения'], AL: ['Albania','Албания'], MK: ['North Macedonia','Северна Македония'],
  BA: ['Bosnia and Herzegovina','Bosnia-Herzegovina','Босна и Херцеговина'], ME: ['Montenegro','Черна гора'], XK: ['Kosovo','Косово'], CY: ['Cyprus','Кипър'],
  EE: ['Estonia','Естония'], LV: ['Latvia','Латвия'], LT: ['Lithuania','Литва'], GE: ['Georgia','Грузия'], AM: ['Armenia','Армения'], IL: ['Israel','Израел'],
  BR: ['Brazil','Бразилия'], AR: ['Argentina','Аржентина'], US: ['USA','United States','САЩ'], CA: ['Canada','Канада'], MX: ['Mexico','Мексико'], JP: ['Japan','Япония'],
  KR: ['South Korea','Южна Корея'], AU: ['Australia','Австралия'], MA: ['Morocco','Мароко'], EG: ['Egypt','Египет'], SA: ['Saudi Arabia','Саудитска Арабия'],
};
export const teamCountry=(name:string,country?:string)=>country?.trim().toUpperCase() || Object.entries(countries).find(([,names])=>names.some(n=>n.toLowerCase()===name.trim().toLowerCase()))?.[0];

// Results may predate country fields. Use exact, unambiguous aliases only.
const clubCountries: Record<string,string[]> = {
 TR:['Бешикташ','Beşiktaş','Besiktas','Самсунспор','Samsunspor','Галатасарай','Galatasaray','Ризеспор','Rizespor','Çaykur Rizespor','Чайкур Ризеспор'],
 DK:['Мидтиланд','Midtjylland','FC Midtjylland','Силкеборг','Silkeborg','Silkeborg IF'],
 PT:['Sporting CP','Sporting Lisbon','Спортинг Лисабон','Маритимо','Marítimo','Maritimo','CS Marítimo'],
};
const normalizeClub=(name:string)=>name.normalize('NFKD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
const aliases=new Map(Object.entries(clubCountries).flatMap(([code,names])=>names.map(name=>[normalizeClub(name),code] as const)));
const maritimo=new Set(['маритимо','maritimo','cs maritimo']);
export function resultTeamCountries(home:string,away:string,homeCountry?:string,awayCountry?:string) {
 const code=(team:string,opponent:string,explicit?:string)=>{
  const key=normalizeClub(team);
  return teamCountry(team,explicit) ?? aliases.get(key) ??
   ((key==='sporting' || key==='спортинг') && maritimo.has(normalizeClub(opponent)) ? 'PT' : undefined);
 };
 return [code(home,away,homeCountry),code(away,home,awayCountry)] as const;
}
