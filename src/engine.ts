import { cases, groundTruth } from './cases';
import type { Evidence,File,Relation } from './cases';

import type { Archive,ArchiveEvent,Confidence,Link,Outcome,Progress } from './archive-model';
import { completeOrder,validOffset,validLink } from './archive-model';
export { freshProgress,freshArchive } from './archive-model';
export type { Archive,ArchiveEvent,Answer,Confidence,Link,Outcome,Progress,Stance } from './archive-model';
export { loadArchive,saveArchive,eraseArchive } from './archive-storage';

export function event(a:Archive,item:ArchiveEvent){
  a.events.push(item);
  a.last=item[1];
}
export function openRecord(p:Progress,id:string){p.opened[id]=Math.min(Number.MAX_SAFE_INTEGER,(p.opened[id]??0)+1);}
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
export const asMinutes=(time:string)=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return NaN;
  const [h,m]=time.split(':').map(Number);return h!*60+m!;};
export const stamp=(n:number)=>{if(!Number.isSafeInteger(n))return '—';const day=Math.floor(n/1440),m=((n%1440)+1440)%1440;return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}${day?` (${day>0?'+':''}${day})`:''}`;};
export function evidenceTime(e:Evidence,offsets:Progress['offsets']){
  if(e.time===undefined)return null;
  const offset=e.clock&&Object.hasOwn(offsets,e.clock)?offsets[e.clock]:0;
  return validOffset(offset)?asMinutes(e.time)+offset:NaN;
}
export function chronology(f:File,p:Progress){
  return p.order.map(id=>f.evidence.find(e=>e.id===id)).filter((e):e is Evidence=>Boolean(e));
}
function changeOrder(p:Progress,next:string[]){
  delete p.orderNeedsReview;
  if(p.order.join()===next.join())return;
  p.history=[...p.history.slice(-11),p.order];
  p.order=next;
}
export function moveOrder(p:Progress,id:string,destination:number){
  const before=p.order.indexOf(id);
  if(before<0||!Number.isInteger(destination))return;
  const next=p.order.filter(key=>key!==id);
  next.splice(Math.max(0,Math.min(destination,next.length)),0,id);
  changeOrder(p,next);
}
export function sortOrder(f:File,p:Progress){
  const records=completeOrder(f,p.order)?chronology(f,p):f.evidence.slice();
  const time=(e:Evidence)=>{const n=evidenceTime(e,p.offsets);return n!==null&&Number.isFinite(n)?n:Infinity;};
  changeOrder(p,records.sort((a,b)=>time(a)-time(b)).map(e=>e.id));
}
export function undoOrder(p:Progress){
  const previous=p.history.pop(), file=cases.find(f=>completeOrder(f,p.order));
  if(file&&completeOrder(file,previous)){p.order=previous;delete p.orderNeedsReview;}
}
export function resetOrder(f:File,p:Progress){changeOrder(p,f.evidence.map(e=>e.id));}
const paired=(a:Link,b:Relation)=>(a.a===b.a&&a.b===b.b)||(a.a===b.b&&a.b===b.a);
export function linkRecords(p:Progress,link:Link){
  if(!validLink(link,p.pins))return;
  p.links=p.links.filter(l=>!((l.a===link.a&&l.b===link.b)||(l.a===link.b&&l.b===link.a)));
  p.links.push(link);
}
export function evaluate(f:File,p:Progress):Outcome|null{
  const h=f.hypotheses.find(h=>h.id===p.hypothesis);
  if(!h)return null;
  const considered=f.evidence.filter(e=>Number.isSafeInteger(p.opened[e.id])&&p.opened[e.id]!>0&&!p.excluded.includes(e.id)).map(e=>e.id);
  const positions=Object.fromEntries(Object.entries(p.positions[h.id]??{}).filter(([id])=>considered.includes(id)));
  const linked=f.relations.filter(r=>considered.includes(r.a)&&considered.includes(r.b)&&p.links.some(l=>validLink(l,p.pins)&&paired(l,r)&&l.type===r.type));
  const stanceSupports=new Set(Object.entries(positions).filter(([,s])=>s==='support').map(([id])=>id));
  for(const l of linked)if(l.type==='supports')for(const id of [l.a,l.b])if(h.requires.includes(id))stanceSupports.add(id);
  const missing=h.requires.filter(id=>!stanceSupports.has(id));
  const unsupported=Object.entries(positions).filter(([id,s])=>(s==='support'&&!h.requires.includes(id))||(s==='challenge'&&!h.challenges.includes(id))).length;
  const alignment=f.clocks===undefined||f.clocks.every(c=>p.offsets[c.id]===c.offset&&considered.includes(c.anchor));
  const order=chronology(f,p).filter(e=>e.time).map(e=>evidenceTime(e,p.offsets)!);
  const sequence=!p.orderNeedsReview&&completeOrder(f,p.order)&&order.every((n,i)=>Number.isFinite(n)&&(i===0||order[i-1]!<=n));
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
export const hasSubmittedReport=(p:Progress)=>p.report!==null&&p.reportVerified!==false;
export const reviewReady=(a:Archive)=>cases.every(f=>{const p=a.progress[f.id]!;return Boolean(hasSubmittedReport(p)||p.skipped);});
export const reviewStage=(a:Archive)=>reviewReady(a)?'complete':cases.filter(f=>hasSubmittedReport(a.progress[f.id]!)).length>=4?'partial':'hidden';
