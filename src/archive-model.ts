import { cases } from './cases';
import type { File,Relation } from './cases';

export type Confidence='reserved'|'moderate'|'strong';
export type Link={a:string;b:string;type:Relation['type']};
export type Stance='support'|'challenge';
export type Outcome={hypothesis:string;confidence:Confidence;coverage:number;considered:string[];excluded?:string[];important:number;missing:string[];links:string[];contradictions:string[];unsupported:number;alignment:boolean;sequence:boolean;context:boolean;judgment:'grounded'|'partial'|'unsupported';alternatives:string[];uncertain:boolean;calibrated:boolean};
export type Progress={opened:Record<string,number>;excluded:string[];pins:string[];links:Link[];note:string;hypothesis:string;initial:Confidence|null;confidence:Confidence;positions:Record<string,Record<string,Stance>>;offsets:Record<string,number>;order:string[];history:string[][];environment:boolean;skipped:boolean;report:Outcome|null;reportVerified?:false;orderNeedsReview?:true};
export type Answer='understand'|'describe'|'less'|'uncertain';
export type ArchiveEvent=
  ['read',string,string]|['theory',string,string,string]|['confidence',string,Confidence|'',Confidence]|
  ['exclude',string,string,boolean]|['assess',string,string[],string[]]|['skip'|'leave',string];
export type Archive={version:2;lang:'en'|'pl'|'ru';notice:boolean;last:string;progress:Record<string,Progress>;events:ArchiveEvent[];answer:Answer|null;migrated:boolean;observationGaps?:string[]};
export function freshProgress(f:File):Progress{
  return {opened:{},excluded:[],pins:[],links:[],note:'',hypothesis:'',initial:null,confidence:'reserved',positions:{},offsets:{},
    order:f.evidence.map(e=>e.id),history:[],environment:false,skipped:false,report:null};
}
export function freshArchive():Archive{
  return {version:2,lang:'en',notice:false,last:'',progress:Object.fromEntries(cases.map(f=>[f.id,freshProgress(f)])),events:[],answer:null,migrated:false};
}

export function completeOrder(f:File, value:unknown):value is string[]{
  return Array.isArray(value)&&value.length===f.evidence.length&&new Set(value).size===value.length&&
    value.every(id=>f.evidence.some(e=>e.id===id));
}
export function validOffset(value:unknown):value is number{
  return typeof value==='number'&&Number.isInteger(value)&&Math.abs(value)<=180;
}
export function validLink(link:Link,pins:string[]){
  return (link.type==='supports'||link.type==='contradicts')&&link.a!==link.b&&pins.includes(link.a)&&pins.includes(link.b);
}
