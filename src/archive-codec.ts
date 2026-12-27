import { cases,groundTruth } from './cases';
import type { File } from './cases';
import { completeOrder,freshArchive,freshProgress,validLink,validOffset } from './archive-model';
import type { Answer,Archive,ArchiveEvent,Link,Outcome,Progress,Stance } from './archive-model';
import { decodeEvent,distinctIds,evidenceId,hypothesisId,isConfidence } from './archive-events';

export const archiveLimit=8*1024*1024; // UTF-16 code units, not an estimate of browser quota.
export type DecodedArchive=
  | {kind:'current'|'legacy'|'repaired'|'partial';archive:Archive;issues:number}
  | {kind:'invalid'|'unsupported'};
const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const boolean=(value:unknown):value is boolean=>typeof value==='boolean';
const text=(value:unknown):value is string=>typeof value==='string';
const answer=(value:unknown):value is Answer=>value==='understand'||value==='describe'||value==='less'||value==='uncertain';
const stance=(value:unknown):value is Stance=>value==='support'||value==='challenge';

function decodeReport(f:File,value:unknown,legacy:boolean):Outcome|null{
  if(!object(value))return null;
  const {hypothesis,confidence,coverage,considered,excluded,important,missing,links,contradictions,
    unsupported,alignment,sequence,context,judgment,alternatives,uncertain,calibrated}=value;
  const h=f.hypotheses.find(h=>h.id===hypothesis);
  if(!h||!isConfidence(confidence)||!distinctIds(considered,id=>evidenceId(f,id))||coverage!==considered.length||
    !distinctIds(missing,id=>h.requires.some(required=>required===id))||important!==h.requires.length-missing.length||
    !distinctIds(contradictions,id=>h.challenges.some(challenge=>challenge===id)&&considered.some(record=>record===id))||
    !distinctIds(alternatives,id=>id!==h.id&&hypothesisId(f,id))||alternatives.length!==f.hypotheses.length-1||
    !count(unsupported)||unsupported>(legacy?f.evidence.length:considered.length)||
    !boolean(alignment)||!boolean(sequence)||!boolean(context)||!boolean(calibrated)||!boolean(uncertain))return null;
  if(!legacy&&(!distinctIds(excluded,id=>evidenceId(f,id)&&!considered.some(record=>record===id))||
    h.requires.some(id=>!missing.includes(id)&&!considered.includes(id))))return null;
  if(!distinctIds(links,id=>f.relations.some(r=>r.id===id&&(legacy||considered.includes(r.a)&&considered.includes(r.b)))))return null;
  if(f.relations.some(r=>r.type==='supports'&&links.includes(r.id)&&(missing.includes(r.a)||missing.includes(r.b))))return null;
  if(legacy&&h.requires.some(id=>!missing.includes(id)&&!considered.includes(id)&&
    !f.relations.some(r=>r.type==='supports'&&links.includes(r.id)&&(r.a===id||r.b===id))))return null;
  if((!f.clocks&&!alignment)||(!legacy&&alignment&&f.clocks?.some(clock=>!considered.includes(clock.anchor)))||
    calibrated!==(confidence===h.confidence)||uncertain!==(h.id==='december.unknown'||confidence==='reserved'))return null;
  const challenged=contradictions.length>0||f.relations.some(r=>r.type==='contradicts'&&links.includes(r.id));
  const enough=missing.length===0&&challenged&&alignment&&(!['hour','photo'].includes(f.id)||sequence)&&(f.id!=='photo'||context);
  const expected=h.id!==groundTruth[f.id]?'unsupported':enough&&calibrated&&unsupported===0?'grounded':'partial';
  if(judgment!==expected)return null;
  return {hypothesis:h.id,confidence,coverage,considered,...(!legacy?{excluded:excluded as string[]}:{}),
    important,missing,links,contradictions,unsupported,alignment,sequence,context,judgment:expected,alternatives,uncertain,calibrated};
}

function decodeProgress(f:File,input:unknown,legacy:boolean,issue:(material?:boolean)=>void):Progress{
  const p=freshProgress(f);
  if(input===undefined)return p;
  if(!object(input)){issue(true);return p;}
  const scalar=<T>(key:string,valid:(value:unknown)=>value is T,fallback:T):T=>{
    const value=input[key];
    if(value===undefined)return fallback;
    if(valid(value))return value;
    issue(true);
    return fallback;
  };
  const ids=(value:unknown,known:(item:unknown)=>item is string):string[]=>{
    if(value===undefined)return [];
    if(!Array.isArray(value)){issue(true);return [];}
    const valid=new Set<string>();
    for(const id of value){
      if(known(id)&&!valid.has(id))valid.add(id);
      else issue();
    }
    return [...valid];
  };
  const entries=(value:unknown)=>{
    if(value===undefined)return [];
    if(object(value))return Object.entries(value);
    issue(true);
    return [];
  };
  const evidence=(id:unknown):id is string=>evidenceId(f,id);
  for(const [id,n] of entries(input.opened)){
    if(evidence(id)&&count(n)&&n>0)p.opened[id]=n;
    else issue();
  }
  p.excluded=ids(input.excluded,(id):id is string=>evidence(id)&&Boolean(p.opened[id]));
  p.pins=ids(input.pins,evidence);
  if(Array.isArray(input.links)){
    const pairs=new Map<string,Link>();
    for(const link of input.links){
      if(!object(link)||!evidence(link.a)||!evidence(link.b)||(link.type!=='supports'&&link.type!=='contradicts')){issue(true);continue;}
      const {a,b,type}=link;
      if(!validLink({a,b,type},p.pins)){issue(true);continue;}
      const key=[a,b].sort().join(':');
      if(pairs.delete(key))issue();
      pairs.set(key,{a,b,type});
    }
    p.links=[...pairs.values()];
  }else if(input.links!==undefined)issue(true);
  p.note=scalar('note',text,p.note);
  p.hypothesis=scalar('hypothesis',(v):v is string=>v===''||hypothesisId(f,v),p.hypothesis);
  p.initial=scalar('initial',(v):v is Progress['initial']=>v===null||isConfidence(v),p.initial);
  p.confidence=scalar('confidence',isConfidence,p.confidence);
  for(const [id,positions] of entries(input.positions)){
    if(!hypothesisId(f,id)||!object(positions)){issue(true);continue;}
    p.positions[id]={};
    for(const [record,position] of Object.entries(positions)){
      if(evidence(record)&&stance(position))p.positions[id]![record]=position;
      else issue(true);
    }
  }
  for(const [id,offset] of entries(input.offsets)){
    if(f.clocks?.some(c=>c.id===id)&&validOffset(offset))p.offsets[id]=offset;
    else {p.orderNeedsReview=true;issue();}
  }
  if(input.order!==undefined){
    const members=ids(input.order,evidence);
    if(!completeOrder(f,input.order)){p.orderNeedsReview=true;issue();}
    p.order=[...members,...p.order.filter(id=>!members.includes(id))];
  }else if(!legacy&&(p.hypothesis||input.report)){p.orderNeedsReview=true;issue();}
  if(input.orderNeedsReview===true)p.orderNeedsReview=true;
  else if(input.orderNeedsReview!==undefined)issue();
  if(Array.isArray(input.history)){
    p.history=input.history.filter(order=>{
      const valid=completeOrder(f,order);
      if(!valid)issue();
      return valid;
    }).slice(-12);
    if(input.history.length>12)issue();
  }else if(input.history!==undefined)issue();
  p.environment=scalar('environment',boolean,p.environment);
  p.skipped=scalar('skipped',boolean,p.skipped);
  if(input.report!==null&&input.report!==undefined){
    p.report=decodeReport(f,input.report,legacy&&object(input.report)&&input.report.excluded===undefined);
    if(!p.report)issue(true);
  }
  return p;
}

type Submission={event:Extract<ArchiveEvent,['assess',...unknown[]]>;theory:string|boolean|undefined;confidence:string|boolean|undefined};

function readEvents(value:unknown,gaps:Set<string>,issue:(material?:boolean)=>void){
  const events:ArchiveEvent[]=[], submissions=new Map<string,Submission|null>(), skipped=new Set<string>();
  const result={events,submissions,skipped};
  if(value===undefined)return result;
  if(!Array.isArray(value)){
    cases.forEach(f=>gaps.add(f.id));issue(true);return result;
  }
  const transitions=new Map<string,string|boolean>(), examined=new Set<string>();
  for(const tuple of value){
    const event=decodeEvent(tuple);
    // A later attempted submission supersedes an earlier one, even if its tuple is damaged.
    if(Array.isArray(tuple)&&tuple[0]==='assess'&&cases.some(f=>f.id===tuple[1])){
      submissions.set(tuple[1],null);skipped.delete(tuple[1]);
    }
    if(event){
      const [tag,id,from,next]=event;
      if(event[0]==='read'||event[0]==='exclude')examined.add(event[2]);
      if(event[0]==='assess'){
        if(event[2].some(id=>examined.has(id))){gaps.add(id);issue(true);continue;}
        submissions.set(id,{event,theory:transitions.get(`theory:${id}`),confidence:transitions.get(`confidence:${id}`)});
      }
      if(tag==='skip')skipped.add(id);
      if(tag==='theory'||tag==='confidence'||tag==='exclude'){
        const key=tag==='exclude'?`${tag}:${from}`:`${tag}:${id}`;
        const previous=transitions.get(key);
        transitions.set(key,next as string|boolean);
        const inconsistent=tag==='exclude'?previous===next:previous!==undefined&&previous!==from;
        if(inconsistent&&!gaps.has(id)){gaps.add(id);issue(true);continue;}
      }
      events.push(event);
    }else{
      const id=Array.isArray(tuple)?tuple[1]:undefined;
      const file=cases.find(f=>f.id===id);
      if(file)gaps.add(file.id);
      else cases.forEach(f=>gaps.add(f.id));
      issue(true);
    }
  }
  return result;
}

export function decodeArchive(raw:string):DecodedArchive{
  if(raw.length>archiveLimit)return {kind:'invalid'};
  let input:unknown;
  try{input=JSON.parse(raw);}catch{return {kind:'invalid'};}
  if(!object(input))return {kind:'invalid'};
  if(input.version!==1&&input.version!==2)return {
    kind:count(input.version)&&input.version>2?'unsupported':'invalid'
  };
  const a=freshArchive(),legacy=input.version===1;
  let issues=0,partial=false;
  const issue=(material=false)=>{issues++;partial||=material;};
  if(input.lang==='en'||input.lang==='pl'||input.lang==='ru')a.lang=input.lang;
  else issue();
  if(boolean(input.notice))a.notice=input.notice;
  else if(input.notice!==undefined)issue();
  if(input.last===''||cases.some(f=>f.id===input.last))a.last=input.last as string;
  else if(input.last!==undefined)issue();
  if(input.migrated!==undefined&&!boolean(input.migrated))issue();
  a.migrated=legacy||input.migrated===true;
  if(object(input.progress)){
    const progress=input.progress;
    for(const id of Object.keys(progress))if(!cases.some(f=>f.id===id))issue();
    for(const f of cases)a.progress[f.id]=decodeProgress(f,progress[f.id],a.migrated,issue);
  }else if(input.progress!==undefined)issue(true);

  const gaps=new Set<string>();
  if(!legacy){
    if(distinctIds(input.observationGaps,id=>cases.some(f=>f.id===id)))input.observationGaps.forEach(id=>gaps.add(id));
    else if(input.observationGaps!==undefined){cases.forEach(f=>gaps.add(f.id));issue(true);}
    if(input.events===undefined&&Object.values(a.progress).some(p=>Object.keys(p.opened).length||p.hypothesis||p.report||p.skipped)){
      cases.forEach(f=>gaps.add(f.id));issue(true);
    }
  }
  const {events,submissions,skipped}=readEvents(legacy?undefined:input.events,gaps,issue);
  a.events=events;
  if(gaps.size)a.observationGaps=cases.filter(f=>gaps.has(f.id)).map(f=>f.id);

  const progress=object(input.progress)?input.progress:{};
  for(const f of cases){
    const p=a.progress[f.id]!, r=p.report;
    const saved=progress[f.id], submission=submissions.get(f.id);
    const assessed=submissions.has(f.id);
    if(p.skipped&&!skipped.has(f.id)&&(!a.migrated||assessed)){p.skipped=false;issue(true);}
    if(!r)continue;
    const excluded=r.excluded, previouslyUnverified=object(saved)&&saved.reportVerified===false;
    if(excluded===undefined&&!assessed&&!previouslyUnverified)continue; // v1 did not log submissions.
    const action=submission?.event;
    const disputes=f.relations.filter(l=>l.type==='contradicts'&&r.considered.includes(l.a)&&r.considered.includes(l.b)&&
      !r.links.includes(l.id)&&!r.contradictions.includes(l.a)&&!r.contradictions.includes(l.b));
    const supported=!previouslyUnverified&&excluded!==undefined&&action&&
      (submission.theory===undefined||submission.theory===r.hypothesis)&&
      (submission.confidence===undefined||submission.confidence===r.confidence)&&
      action[2].every(id=>!r.considered.includes(id)&&!excluded.includes(id))&&
      action[2].length+r.considered.length+excluded.length===f.evidence.length&&
      action[3].length===disputes.length&&action[3].every(id=>disputes.some(d=>d.id===id));
    if(!supported){
      p.reportVerified=false;
      if(!previouslyUnverified)issue(true);
    }
  }
  if(input.answer!==null&&input.answer!==undefined){
    if(answer(input.answer)){
      // Preserve the choice even if damaged progress temporarily hides the ending.
      a.answer=input.answer;
    }else issue(true);
  }
  return {kind:partial?'partial':issues?'repaired':legacy?'legacy':'current',archive:a,issues};
}
