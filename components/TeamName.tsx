'use client';
// Explicit club country codes take priority. Name matching is only for national teams.
import {translateTeam} from '@/lib/i18n';
import {useState} from 'react';
import {safeImageUrl} from '@/lib/media';
import {teamCountry} from '@/lib/countries';
import CountryFlag from './CountryFlag';
import {useLanguage} from '@/components/LanguageProvider';
export default function TeamName({name,country,showFlag=true,logo}:{name:string;country?:string;showFlag?:boolean;logo?:string}) {
  const {language}=useLanguage();
  const [failed,setFailed]=useState('');
  const logoUrl=safeImageUrl(logo);
  const code = showFlag ? teamCountry(name,country) : undefined;
  return <span className="inline-flex items-center gap-1.5">{logoUrl && failed!==logoUrl ? <img src={logoUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-5 w-5 shrink-0 object-contain" onError={()=>setFailed(logoUrl)}/> : <CountryFlag code={code}/>}<span>{translateTeam(name,language)}</span></span>;
}
