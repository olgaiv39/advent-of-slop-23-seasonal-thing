import { cases } from './cases';
import type { File } from './cases';
import type { ArchiveEvent,Confidence } from './archive-model';

export const isConfidence=(value:unknown):value is Confidence=>value==='reserved'||value==='moderate'||value==='strong';
export const evidenceId=(f:File,value:unknown):value is string=>f.evidence.some(e=>e.id===value);
export const hypothesisId=(f:File,value:unknown):value is string=>f.hypotheses.some(h=>h.id===value);
export const distinctIds=(value:unknown,known:(item:unknown)=>boolean):value is string[]=>
  Array.isArray(value)&&value.every(known)&&new Set(value).size===value.length;

export function decodeEvent(value:unknown):ArchiveEvent|null{
  if(!Array.isArray(value))return null;
  const [tag,id,from,to]=value, f=cases.find(f=>f.id===id);
  if(!f)return null;
  switch(tag){
    case 'read':return value.length===3&&evidenceId(f,from)?['read',f.id,from]:null;
    case 'skip':case 'leave':return value.length===2?[tag,f.id]:null;
    case 'theory':return value.length===4&&(from===''||hypothesisId(f,from))&&hypothesisId(f,to)&&from!==to?[tag,f.id,from,to]:null;
    case 'confidence':return value.length===4&&(from===''||isConfidence(from))&&isConfidence(to)&&from!==to?[tag,f.id,from,to]:null;
    case 'exclude':return value.length===4&&evidenceId(f,from)&&typeof to==='boolean'?[tag,f.id,from,to]:null;
    case 'assess':return value.length===4&&distinctIds(from,id=>evidenceId(f,id))&&
      distinctIds(to,id=>f.relations.some(r=>r.id===id&&r.type==='contradicts'&&!from.includes(r.a)&&!from.includes(r.b)))?
      [tag,f.id,from,to]:null;
    default:return null;
  }
}
