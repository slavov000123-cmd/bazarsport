// Display aliases only; original editorial records remain unchanged.
export const englishTeams: Record<string,string> = {
 'манчестър сити':'Manchester City','манчестър юнайтед':'Manchester United','ман юнайтед':'Manchester United',
 'арсенал':'Arsenal','челси':'Chelsea','ливерпул':'Liverpool','тотнъм':'Tottenham Hotspur','тотнъм хотспър':'Tottenham Hotspur',
 'нюкасъл':'Newcastle United','нюкасъл юнайтед':'Newcastle United','астън вила':'Aston Villa','евертън':'Everton',
 'фулъм':'Fulham','брентфорд':'Brentford','брайтън':'Brighton & Hove Albion','брайтън енд хоув албиън':'Brighton & Hove Albion',
 'борнемут':'Bournemouth','кристъл палас':'Crystal Palace','нотингам форест':'Nottingham Forest','уест хям':'West Ham United',
 'лийдс':'Leeds United','лийдс юнайтед':'Leeds United','уувърхемптън':'Wolverhampton Wanderers','уулвърхемптън':'Wolverhampton Wanderers',
 'бърнли':'Burnley','съндърланд':'Sunderland','хъл сити':'Hull City','хъл':'Hull City','лестър':'Leicester City','лестър сити':'Leicester City',
 'рединг':'Reading','бромли':'Bromley','плимут':'Plymouth Argyle','плимут аргайл':'Plymouth Argyle','питърбъро':'Peterborough United',
 'шефилд юнайтед':'Sheffield United','шефилд уензди':'Sheffield Wednesday','уигън':'Wigan Athletic','уигън атлетик':'Wigan Athletic',
 'милтън кейнс донс':'Milton Keynes Dons','саутхемптън':'Southampton','ипсуич':'Ipswich Town','ковънтри':'Coventry City',
 'селтик':'Celtic','сейнт мирън':'St. Mirren','ст. мирън':'St. Mirren','рейнджърс':'Rangers','абърдийн':'Aberdeen','хартс':'Hearts',
 'байерн':'Bayern Munich','байерн мюнхен':'Bayern Munich','байер леверкузен':'Bayer Leverkusen','леверкузен':'Bayer Leverkusen',
 'байер 04 леверкузен':'Bayer 04 Leverkusen','падерборн':'SC Paderborn 07','борусия дортмунд':'Borussia Dortmund',
 'борусия мьонхенгладбах':'Borussia Mönchengladbach','айнтрахт франкфурт':'Eintracht Frankfurt','щутгарт':'Stuttgart',
 'фрайбург':'Freiburg','волфсбург':'Wolfsburg','рб лайпциг':'RB Leipzig','майнц':'Mainz','вердер бремен':'Werder Bremen',
 'реал мадрид':'Real Madrid','барселона':'Barcelona','атлетико мадрид':'Atlético Madrid','атлетик билбао':'Athletic Bilbao',
 'виляреал':'Villarreal','валенсия':'Valencia','севиля':'Sevilla','реал бетис':'Real Betis','реал сосиедад':'Real Sociedad',
 'ювентус':'Juventus','интер':'Inter Milan','милан':'AC Milan','рома':'Roma','лацио':'Lazio','наполи':'Napoli',
 'аталанта':'Atalanta','фиорентина':'Fiorentina','болоня':'Bologna','венеция':'Venezia','торино':'Torino',
 'порто':'Porto','бенфика':'Benfica','спортинг':'Sporting CP','спортинг лисабон':'Sporting CP','брага':'Braga',
 'псж':'PSG','пари сен жермен':'Paris Saint-Germain','марсилия':'Marseille','лион':'Lyon','лил':'Lille','монако':'Monaco',
 'аякс':'Ajax','псв':'PSV Eindhoven','фейенорд':'Feyenoord','клуб брюж':'Club Brugge',
 'бешикташ':'Beşiktaş','самсунспор':'Samsunspor','галатасарай':'Galatasaray','ризеспор':'Çaykur Rizespor',
 'мидтиланд':'FC Midtjylland','силкеборг':'Silkeborg IF','маритимо':'Marítimo',
 'сейнт джонстън':'St Johnstone','мидълзбро':'Middlesbrough',
 'удинезе':'Udinese','парма':'Parma','бетис':'Real Betis','ница':'Nice',
 'левски':'Levski Sofia','левски софия':'Levski Sofia','цска':'CSKA Sofia','цска софия':'CSKA Sofia','цска 1948':'CSKA 1948',
 'лудогорец':'Ludogorets','ботев пловдив':'Botev Plovdiv','локомотив пловдив':'Lokomotiv Plovdiv',
 'локомотив софия':'Lokomotiv Sofia','черно море':'Cherno More','славия':'Slavia Sofia','берое':'Beroe',
};
const latin:Record<string,string>={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sht',ъ:'a',ь:'y',ю:'yu',я:'ya',ѝ:'i'};
export function latinTeamName(value:string):string {
 const allCaps=value===value.toUpperCase();
 return [...value].map(c=>{const mapped=latin[c.toLowerCase()];return mapped===undefined?c:c===c.toLowerCase()?mapped:allCaps?mapped.toUpperCase():mapped[0].toUpperCase()+mapped.slice(1);}).join('');
}
