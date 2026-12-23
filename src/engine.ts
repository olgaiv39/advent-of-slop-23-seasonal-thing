import { cases, groundTruth } from './cases';
import type { Evidence,File,Relation } from './cases';

export type Confidence='reserved'|'moderate'|'strong';
export type Link={a:string;b:string;type:Relation['type']};
export type Stance='support'|'challenge';
export type Outcome={hypothesis:string;confidence:Confidence;coverage:number;considered:string[];excluded?:string[];important:number;missing:string[];links:string[];contradictions:string[];unsupported:number;alignment:boolean;sequence:boolean;context:boolean;judgment:'grounded'|'partial'|'unsupported';alternatives:string[];uncertain:boolean;calibrated:boolean};
export type Progress={opened:Record<string,number>;excluded:string[];pins:string[];links:Link[];note:string;hypothesis:string;initial:Confidence|null;confidence:Confidence;positions:Record<string,Record<string,Stance>>;offsets:Record<string,number>;order:string[];history:string[][];environment:boolean;skipped:boolean;report:Outcome|null};
export type Answer='understand'|'describe'|'less'|'uncertain';
export type ArchiveEvent=
  ['read',string,string]|['theory',string,string,string]|['confidence',string,Confidence|'',Confidence]|
  ['exclude',string,string,boolean]|['assess',string,string[],string[]]|['skip'|'leave',string];
export type Archive={version:2;lang:'en'|'pl'|'ru';notice:boolean;last:string;progress:Record<string,Progress>;events:ArchiveEvent[];answer:Answer|null;migrated:boolean};
const legacyKey='river-archive-v1',storageKey='river-archive-v2';
export function freshProgress(f:File):Progress{
  return {opened:{},excluded:[],pins:[],links:[],note:'',hypothesis:'',initial:null,confidence:'reserved',positions:{},offsets:{},
    order:f.evidence.map(e=>e.id),history:[],environment:false,skipped:false,report:null};
}
export function freshArchive():Archive{
  return {version:2,lang:'en',notice:false,last:'',progress:Object.fromEntries(cases.map(f=>[f.id,freshProgress(f)])),events:[],answer:null,migrated:false};
}
export function loadArchive(storage?:Pick<Storage,'getItem'>):Archive{
  const fresh=freshArchive();
  try{
    const source=storage??globalThis.localStorage;
    const saved=JSON.parse(source.getItem(storageKey)??source.getItem(legacyKey)??'null') as (Omit<Archive,'version'>&{version:1|2})|null;
    if(!saved||![1,2].includes(saved.version)||!['en','pl','ru'].includes(saved.lang))return fresh;
    for(const f of cases){
      const current=fresh.progress[f.id]!,previous=saved.progress?.[f.id];
      for(const key of Object.keys(current) as (keyof Progress)[]){
        if(previous?.[key]!==undefined)Object.assign(current,{[key]:previous[key]});
      }
    }
    return {...fresh,lang:saved.lang,last:saved.last,notice:saved.notice,events:saved.events??[],answer:saved.answer??null,migrated:saved.version===1||saved.migrated===true};
  }catch{return fresh;}
}
export function saveArchive(data:Archive,storage?:Pick<Storage,'setItem'|'removeItem'>){
  try{
    const target=storage??globalThis.localStorage;
    target.setItem(storageKey,JSON.stringify(data));
    target.removeItem(legacyKey);
    return true;
  }catch{return false;}
}
export function eraseArchive(storage?:Pick<Storage,'removeItem'>){
  try{const source=storage??globalThis.localStorage;source.removeItem(storageKey);source.removeItem(legacyKey);}catch{/* Storage may be disabled. */}
}
export function event(a:Archive,item:ArchiveEvent){
  a.events.push(item);
  a.last=item[1];
}
export function openRecord(p:Progress,id:string){p.opened[id]=(p.opened[id]??0)+1;}
export function selectTheory(p:Progress,id:string){
  p.hypothesis=id;
  p.initial??=p.confidence;
}
export function changeConfidence(p:Progress,value:Confidence){
  p.confidence=value;
}
export function chooseConfidence(a:Archive,f:File,value:Confidence){
  const previous=a.events.findLast(e=>e[0]==='confidence'&&e[1]===f.id);
  const from=previous?.[0]==='confidence'?previous[3]:'';
  if(from!==value)event(a,['confidence',f.id,from,value]);
  changeConfidence(a.progress[f.id]!,value);
}
export const asMinutes=(time:string)=>{const [h,m]=time.split(':').map(Number);return h!*60+m!;};
export const stamp=(n:number)=>{const day=Math.floor(n/1440),m=((n%1440)+1440)%1440;return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}${day?` (${day>0?'+':''}${day})`:''}`;};
export function evidenceTime(e:Evidence,offsets:Progress['offsets']){
  return e.time===undefined?null:asMinutes(e.time)+(e.clock?offsets[e.clock]??0:0);
}
export function chronology(f:File,p:Progress){
  return p.order.map(id=>f.evidence.find(e=>e.id===id)).filter((e):e is Evidence=>Boolean(e));
}
function changeOrder(p:Progress,next:string[]){
  if(p.order.join()===next.join())return;
  p.history=[...p.history.slice(-11),p.order];
  p.order=next;
}
export function moveOrder(p:Progress,id:string,destination:number){
  const before=p.order.indexOf(id);
  if(before<0)return;
  const next=p.order.filter(key=>key!==id);
  next.splice(Math.max(0,Math.min(destination,next.length)),0,id);
  changeOrder(p,next);
}
export function sortOrder(f:File,p:Progress){
  changeOrder(p,chronology(f,p).sort((a,b)=>(evidenceTime(a,p.offsets)??Infinity)-(evidenceTime(b,p.offsets)??Infinity)).map(e=>e.id));
}
export function undoOrder(p:Progress){const previous=p.history.pop();if(previous)p.order=previous;}
export function resetOrder(f:File,p:Progress){changeOrder(p,f.evidence.map(e=>e.id));}
const paired=(a:Link,b:Relation)=>(a.a===b.a&&a.b===b.b)||(a.a===b.b&&a.b===b.a);
export function linkRecords(p:Progress,link:Link){
  if(link.a===link.b||!p.pins.includes(link.a)||!p.pins.includes(link.b))return;
  p.links=p.links.filter(l=>!((l.a===link.a&&l.b===link.b)||(l.a===link.b&&l.b===link.a)));
  p.links.push(link);
}
export function evaluate(f:File,p:Progress):Outcome|null{
  const h=f.hypotheses.find(h=>h.id===p.hypothesis);
  if(!h)return null;
  const considered=f.evidence.filter(e=>p.opened[e.id]&&!p.excluded.includes(e.id)).map(e=>e.id);
  const positions=Object.fromEntries(Object.entries(p.positions[h.id]??{}).filter(([id])=>considered.includes(id)));
  const linked=f.relations.filter(r=>considered.includes(r.a)&&considered.includes(r.b)&&p.links.some(l=>paired(l,r)&&l.type===r.type));
  const stanceSupports=new Set(Object.entries(positions).filter(([,s])=>s==='support').map(([id])=>id));
  for(const l of linked)if(l.type==='supports')for(const id of [l.a,l.b])if(h.requires.includes(id))stanceSupports.add(id);
  const missing=h.requires.filter(id=>!stanceSupports.has(id));
  const unsupported=Object.entries(positions).filter(([id,s])=>(s==='support'&&!h.requires.includes(id))||(s==='challenge'&&!h.challenges.includes(id))).length;
  const alignment=f.clocks===undefined||f.clocks.every(c=>p.offsets[c.id]===c.offset&&considered.includes(c.anchor));
  const order=chronology(f,p).filter(e=>e.time).map(e=>evidenceTime(e,p.offsets)!);
  const sequence=order.every((n,i)=>i===0||order[i-1]!<=n);
  const contradictions=h.challenges.filter(id=>positions[id]==='challenge'&&p.opened[id]);
  const challenge=linked.some(r=>r.type==='contradicts')||contradictions.length>0;
  const accepted=h.id===groundTruth[f.id];
  const calibrated=p.confidence===h.confidence;
  const enough=missing.length===0&&challenge&&alignment&&(!['hour','photo'].includes(f.id)||sequence)&&(f.id!=='photo'||p.environment);
  return {hypothesis:h.id,confidence:p.confidence,coverage:considered.length,considered,excluded:[...p.excluded],important:h.requires.length-missing.length,
    missing,links:linked.map(l=>l.id),contradictions,unsupported,alignment,sequence,context:p.environment,judgment:accepted?(enough&&calibrated&&unsupported===0?'grounded':'partial'):'unsupported',
    alternatives:f.hypotheses.filter(x=>x.id!==h.id).map(x=>x.id),uncertain:h.id==='december.unknown'||p.confidence==='reserved',calibrated};
}
export function finishPass(a:Archive,f:File,p:Progress,report:Outcome){
  const unexamined=f.evidence.filter(e=>!p.opened[e.id]&&!p.excluded.includes(e.id)).map(e=>e.id);
  const disputes=f.relations.filter(r=>r.type==='contradicts'&&report.considered.includes(r.a)&&report.considered.includes(r.b)&&
    !report.links.includes(r.id)&&!report.contradictions.includes(r.a)&&!report.contradictions.includes(r.b)).map(r=>r.id);
  event(a,['assess',f.id,unexamined,disputes]);
}
export const reviewReady=(a:Archive)=>cases.every(f=>{const p=a.progress[f.id]!;return Boolean(p.report||p.skipped);});
export const reviewStage=(a:Archive)=>reviewReady(a)?'complete':cases.filter(f=>a.progress[f.id]?.report).length>=4?'partial':'hidden';
