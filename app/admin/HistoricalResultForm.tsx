"use client";
import {useState,type FormEvent} from 'react';
import {sofiaDay} from '@/lib/prediction-views';
import type {HistoricalInput} from '@/lib/historical-results';

const blankLeg=()=>({home:'',away:'',market:'',choice:'',league:'',odds:''});
const field='w-full rounded-xl border border-white/15 bg-[#141d1d] px-3 py-2 text-base text-white focus:border-lime-400';
export default function HistoricalResultForm({busy,onSave,onClose}:{
  busy:boolean;onSave:(input:HistoricalInput)=>Promise<void>;onClose:()=>void;
}){
 const [date,setDate]=useState('');
 const [category,setCategory]=useState<HistoricalInput['category']>('quantbet');
 const [outcome,setOutcome]=useState<HistoricalInput['outcome']|''>('');
 const [totalOdds,setTotalOdds]=useState('');
 const [legs,setLegs]=useState([blankLeg()]);
 const number=(s:string)=>Number(s.trim().replace(',','.'));
 const submit=(e:FormEvent<HTMLFormElement>)=>{
   e.preventDefault();
   if(busy||!outcome) return;
   void onSave({date,category,outcome,totalOdds:number(totalOdds),selections:legs.map(s=>({...s,league:s.league.trim(),odds:s.odds.trim()?number(s.odds):null}))});
 };
 return <form onSubmit={submit} id="historical-result-form" className="mt-7 space-y-4 rounded-3xl border border-lime-400/25 bg-[#111a1a] p-4 sm:p-7">
  <h2 className="text-xl font-bold">Добави исторически резултат</h2>
  <p className="text-sm text-white/65">Записът ще се вижда в „Резултати“ като въведен със задна дата и ще участва в статистиката и ROI. Няма да се показва като публикувана предварително прогноза.</p>
  <fieldset disabled={busy} className="space-y-4">
  <div className="grid gap-3 sm:grid-cols-2">
   <label className="grid gap-1 text-sm">Дата на талона<input required type="date" max={sofiaDay()} value={date} onChange={e=>setDate(e.target.value)} className={field}/></label>
   <label className="grid gap-1 text-sm">Категория<select className={field} value={category} onChange={e=>setCategory(e.target.value as HistoricalInput['category'])}><option value="quantbet">BET STRIKE</option><option value="elite">CORNER HUNTER</option></select></label>
   <label className="grid gap-1 text-sm">Общ коефициент<input required autoComplete="off" inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" placeholder="Напр. 1.79" value={totalOdds} onChange={e=>setTotalOdds(e.target.value)} className={field}/></label>
   <label className="grid gap-1 text-sm">Резултат<select required className={field} value={outcome} onChange={e=>setOutcome(e.target.value as typeof outcome)}><option value="">Избери резултат</option><option>WIN</option><option>LOSS</option><option>VOID</option></select></label>
  </div>
  {legs.map((s,i)=><fieldset key={i} className="space-y-3 rounded-xl border border-white/15 p-3">
   <legend className="px-2 text-sm font-bold">Мач {i+1}</legend>
   <div className="grid gap-3 sm:grid-cols-2">{([['home','Домакин'],['away','Гост'],['league','Първенство (по желание)'],['market','Пазар'],['choice','Избор'],['odds','Коефициент на мача (по желание)']] as const).map(([key,title])=><label key={key} className="grid gap-1 text-sm">{title}<input required={key!=='odds'&&key!=='league'} maxLength={120} inputMode={key==='odds'?'decimal':undefined} pattern={key==='odds'?'[0-9]+([.,][0-9]+)?':undefined} className={field} value={s[key]} onChange={e=>setLegs(previous=>previous.map((leg,n)=>n===i?{...leg,[key]:e.target.value}:leg))}/></label>)}</div>
   {legs.length>1&&<button type="button" className="min-h-11 text-sm text-red-200" onClick={()=>setLegs(previous=>previous.filter((_,n)=>n!==i))}>Премахни мач {i+1}</button>}
  </fieldset>)}
  <div className="flex flex-wrap gap-2">
   {legs.length<12&&<button type="button" className="min-h-11 rounded-xl border border-white/20 px-4 text-sm" onClick={()=>setLegs(v=>[...v,blankLeg()])}>Добави мач</button>}
   <button type="submit" className="min-h-11 rounded-xl bg-lime-400 px-4 text-sm font-bold text-black">{busy?'Записване…':'Запиши в резултатите'}</button>
   <button type="button" className="min-h-11 px-4 text-sm" onClick={onClose}>Отказ</button>
  </div>
  </fieldset>
 </form>;
}
