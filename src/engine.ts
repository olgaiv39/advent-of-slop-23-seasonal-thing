import { cases, groundTruth } from './cases';
import type { Evidence,File,Relation } from './cases';

export type Confidence='reserved'|'moderate'|'strong';
export type Link={a:string;b:string;type:Relation['type']};
export type Stance='support'|'challenge';
export type Outcome={hypothesis:string;confidence:Confidence;coverage:number;considered:string[];important:number;missing:string[];links:string[];contradictions:string[];unsupported:number;alignment:boolean;sequence:boolean;context:boolean;judgment:'grounded'|'partial'|'unsupported';alternatives:string[];uncertain:boolean;calibrated:boolean};
export type Progress={opened:Record<string,number>;overlooked:string[];pins:string[];links:Link[];note:string;hypothesis:string;initial:Confidence|null;confidence:Confidence;positions:Record<string,Record<string,Stance>>;changes:number;revisions:number;offsets:Record<string,number>;order:string[];history:string[][];environment:boolean;visits:number;skipped:boolean;report:Outcome|null};
export type Archive={version:1;lang:'en'|'pl'|'ru';notice:boolean;last:string;progress:Record<string,Progress>};
const storageKey='river-archive-v1';
export function freshProgress(f:File):Progress{
  return {opened:{},overlooked:[],pins:[],links:[],note:'',hypothesis:'',initial:null,confidence:'reserved',positions:{},changes:0,revisions:0,offsets:{},
    order:f.evidence.map(e=>e.id),history:[],environment:false,visits:0,skipped:false,report:null};
}
export function freshArchive():Archive{
  return {version:1,lang:'en',notice:false,last:'',progress:Object.fromEntries(cases.map(f=>[f.id,freshProgress(f)]))};
}
export function loadArchive(storage?:Pick<Storage,'getItem'>):Archive{
  const fresh=freshArchive();
  try{
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(storageKey)??'null') as Archive|null;
    if(saved?.version!==1||!['en','pl','ru'].includes(saved.lang))return fresh;
    for(const f of cases)fresh.progress[f.id]={...fresh.progress[f.id]!,...saved.progress?.[f.id]};
    return {...fresh,lang:saved.lang,last:saved.last,notice:saved.notice};
  }catch{return fresh;}
}
export function saveArchive(data:Archive,storage?:Pick<Storage,'setItem'>){
  try{(storage??globalThis.localStorage).setItem(storageKey,JSON.stringify(data));return true;}catch{return false;}
}
export function eraseArchive(storage?:Pick<Storage,'removeItem'>){
  try{(storage??globalThis.localStorage).removeItem(storageKey);}catch{/* Storage may be disabled. */}
}
export function finishPass(f:File,p:Progress){
  p.overlooked=[...new Set([...p.overlooked,...f.evidence.filter(e=>!p.opened[e.id]).map(e=>e.id)])];
}
export function openRecord(p:Progress,id:string){p.opened[id]=(p.opened[id]??0)+1;}
export function selectTheory(p:Progress,id:string){
  if(p.hypothesis&&p.hypothesis!==id)p.changes++;
  p.hypothesis=id;
  p.initial??=p.confidence;
}
export function changeConfidence(p:Progress,value:Confidence){
  if(p.initial!==null&&p.confidence!==value)p.revisions++;
  p.confidence=value;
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
  const positions=p.positions[h.id]??{};
  const linked=f.relations.filter(r=>p.links.some(l=>paired(l,r)&&l.type===r.type));
  const stanceSupports=new Set(Object.entries(positions).filter(([id,s])=>s==='support'&&(p.opened[id]??0)>0).map(([id])=>id));
  for(const l of linked)if(l.type==='supports')for(const id of [l.a,l.b])if(h.requires.includes(id))stanceSupports.add(id);
  const missing=h.requires.filter(id=>!stanceSupports.has(id));
  const unsupported=Object.entries(positions).filter(([id,s])=>(s==='support'&&!h.requires.includes(id))||(s==='challenge'&&!h.challenges.includes(id))).length;
  const alignment=f.clocks===undefined||f.clocks.every(c=>p.offsets[c.id]===c.offset&&p.opened[c.anchor]);
  const order=chronology(f,p).filter(e=>e.time).map(e=>evidenceTime(e,p.offsets)!);
  const sequence=order.every((n,i)=>i===0||order[i-1]!<=n);
  const contradictions=h.challenges.filter(id=>positions[id]==='challenge'&&p.opened[id]);
  const challenge=linked.some(r=>r.type==='contradicts')||contradictions.length>0;
  const considered=f.evidence.filter(e=>p.opened[e.id]).map(e=>e.id);
  const accepted=h.id===groundTruth[f.id];
  const calibrated=p.confidence===h.confidence;
  const enough=missing.length===0&&challenge&&alignment&&(!['hour','photo'].includes(f.id)||sequence)&&(f.id!=='photo'||p.environment);
  return {hypothesis:h.id,confidence:p.confidence,coverage:considered.length,considered,important:h.requires.length-missing.length,
    missing,links:linked.map(l=>l.id),contradictions,unsupported,alignment,sequence,context:p.environment,judgment:accepted?(enough&&calibrated&&unsupported===0?'grounded':'partial'):'unsupported',
    alternatives:f.hypotheses.filter(x=>x.id!==h.id).map(x=>x.id),uncertain:h.id==='december.unknown'||p.confidence==='reserved',calibrated};
}
export function observe(f:File,p:Progress){
  const revisits=Object.values(p.opened).reduce((sum,n)=>sum+Math.max(0,n-1),0);
  const unread=f.evidence.find(e=>!p.opened[e.id])?.id;
  const most=[...f.evidence].sort((a,b)=>(p.opened[b.id]??0)-(p.opened[a.id]??0))[0]!;
  return {revisits,unread,most:most.id,count:p.opened[most.id]??0,changes:p.changes,revisions:p.revisions,returns:Math.max(p.visits-1,0)};
}
export const reviewReady=(a:Archive)=>cases.every(f=>{const p=a.progress[f.id]!;return Boolean(p.report||p.skipped);});
