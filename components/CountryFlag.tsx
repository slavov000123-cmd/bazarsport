'use client';
import {countries} from '@/lib/countries';
import {useLanguage} from './LanguageProvider';
const regional: Record<string,string> = { 'GB-SCT':'gbsct', 'GB-WLS':'gbwls' };
export default function CountryFlag({code,compact=false}:{code?:string;compact?:boolean}) {
 const {t}=useLanguage();
 if (!code) return null;
 const label=t(countries[code]?.at(-1) || code);
 if(code==='GB-ENG') return <svg role="img" aria-label={label} viewBox="0 0 30 20" className={'inline-block shrink-0 rounded-sm '+(compact?'h-3 w-[1.125rem] align-baseline':'h-4 w-6')}><rect width="30" height="20" fill="white"/><path d="M13 0h4v20h-4zM0 8h30v4H0z" fill="#ce1124"/></svg>;
 const flag=/^[A-Z]{2}$/.test(code) ? [...code].map(c=>String.fromCodePoint(127397+c.charCodeAt(0))).join('')
  : regional[code] ? '🏴'+[...regional[code]].map(c=>String.fromCodePoint(0xe0000+c.charCodeAt(0))).join('')+String.fromCodePoint(0xe007f) : '';
 return flag ? <span role="img" aria-label={label} className={compact?'text-sm leading-none':'text-lg leading-none'}>{flag}</span> : null;
}
