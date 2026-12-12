export type HistoricalLeg = { home: string; away: string; market: string; choice: string; league?: string; odds: number | null };
export type HistoricalSlip = { date: string; category: 'quantbet' | 'elite'; totalOdds: number; selections: HistoricalLeg[] };
export type HistoricalInput = HistoricalSlip & { outcome: 'WIN' | 'LOSS' | 'VOID' };

export const historicalPrefix = 'historical-result:';

export function parseHistoricalInput(input: unknown, today: string): HistoricalInput {
  if (!input || typeof input !== 'object') throw Error('Липсват данни за историческия талон.');
  const { date, category, outcome, totalOdds, selections } = input as Partial<HistoricalInput>;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date || date > today) throw Error('Въведи валидна дата, не по-късна от днес.');
  if (category !== 'quantbet' && category !== 'elite') throw Error('Избери категория.');
  if (outcome !== 'WIN' && outcome !== 'LOSS' && outcome !== 'VOID') throw Error('Избери WIN, LOSS или VOID.');
  if (typeof totalOdds !== 'number' || !Number.isFinite(totalOdds) || totalOdds <= 1 || totalOdds > 1_000_000) throw Error('Въведи валиден общ коефициент над 1.');
  if (!Array.isArray(selections) || selections.length < 1 || selections.length > 12) throw Error('Въведи от 1 до 12 мача.');
  const clean = (v: unknown) => {
    if (typeof v !== 'string' || !v.trim() || v.trim().length > 120) throw Error('Попълни двата отбора, пазара и избора за всеки мач (до 120 знака на поле).');
    return v.trim().replace(/\s+/g,' ');
  };
  const legs = Array.from(selections, s => {
    if (!s || typeof s !== 'object') throw Error('Невалиден мач.');
    const {odds = null} = s;
    if (odds !== null && (typeof odds !== 'number' || !Number.isFinite(odds) || odds <= 1 || odds > 1_000_000)) throw Error('Коефициентът на мач трябва да е над 1 или да остане празен.');
    return { ...(s.league === undefined || s.league === '' ? {} : {league:clean(s.league)}), home: clean(s.home), away: clean(s.away), market: clean(s.market), choice: clean(s.choice), odds };
  });
  return { date, category, outcome, totalOdds, selections: legs };
}

export function historicalKey(slip: Pick<HistoricalSlip, 'date' | 'category'> & { selections: Omit<HistoricalLeg, 'odds'>[] }) {
  const clean = (v: string) => v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  return JSON.stringify([slip.date, slip.category,
    slip.selections.map(s => JSON.stringify([s.home,s.away,s.market,s.choice].map(clean))).sort()]);
}
