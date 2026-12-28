import { archiveCopy } from './archive-copy';
import { cases } from './cases';
import { editorial as copy, answers, reopening } from './editorial';
import { labels, local } from './i18n';
import { reviewStage } from './engine';
import { observe, observationRecords } from './observation';
import type { ObservationRecord } from './observation';
import type { Archive, ArchiveEvent, Answer } from './engine';

export function investigator(a:Archive,record?:string){
  const stage=reviewStage(a), complete=stage==='complete';
  const available=complete?observationRecords:(['reading'] as const);
  const selected=available.find(id=>id===record)??'reading';
  const {entries,reads,firsts,recovered,changes,confidence,assessments}=observe(a);
  const w=(key:keyof typeof copy)=>local(a.lang,copy[key]);
  const l=(key:keyof typeof labels)=>local(a.lang,labels[key]);
  const file=(id:string)=>cases.find(f=>f.id===id);
  const title=(id:string)=>{const entry=file(id.split('.')[0]!)?.evidence.find(e=>e.id===id);return entry?local(a.lang,entry.title):'—';};
  const theory=(f:string,id:string)=>{const value=file(f)?.hypotheses.find(h=>h.id===id);return value?local(a.lang,value.title):'—';};
  const recordNum=(n:number)=>String(n).padStart(2,'0');
  const firstRef=(id:string)=>reads.get(id)?.[0]??0;
  const sources=(refs:number[],detail='')=>refs.length?`<details class="trace-source"><summary>${w('explanation')}</summary>${detail?`<p>${detail}</p>`:''}<p class="eyebrow">${w('sources')}</p><ol class="trace-references">${(refs.length>24?[refs[0]!,...refs.slice(-23)]:refs).map(n=>{
    const source=entries[n-1];
    return source?`<li><span class="mono">#${n}</span> · ${eventName(source.event)}</li>`:'';
  }).join('')}</ol>${refs.length>24?`<p>${local(a.lang,archiveCopy.firstRecentSources)}</p>`:''}</details>`:'';
  const row=(text:string,refs:number[]=[],detail='')=>`<li><p>${text}</p>${sources(refs,detail)}</li>`;
  const rows=(items:string[])=>items.length?`<ul class="trace-rows">${items.join('')}</ul>`:`<p class="trace-empty">${w('empty')}</p>`;
  const readings=()=>rows([...firsts.entries()].map(([id,items])=>{
    const records=complete?items:items.slice(0,2);
    return row(`<strong>${local(a.lang,file(id)!.title)}</strong><br>${records.map(title).join(' → ')}`,records.map(firstRef),w('order'));
  }).slice(0,complete?5:1));
  const returns=()=>rows([...reads].filter(([,n])=>n.length>1).map(([id,n])=>row(reopening(a.lang,title(id),n.length-1),n,w('repeated'))));
  const recent=(length:number)=>length>24?`<p class="eyebrow">${local(a.lang,archiveCopy.recentSources)}</p>`:'';
  const theories=()=>recent(changes.length)+rows(changes.slice(-24).flatMap(({entry,prior})=>{
    const e=entry.event;
    if(e[0]!=='theory')return [];
    return row(`${theory(e[1],e[2])} → <strong>${theory(e[1],e[3])}</strong>`,[...(prior?[prior.number]:[]),entry.number],prior?.event[0]==='read'?`${w('after')} “${title(prior.event[2])}”.`:'');
  }));
  const revisions=()=>recent(confidence.length)+rows(confidence.slice(-24).flatMap(entry=>{const e=entry.event;return e[0]==='confidence'&&e[2]?row(`${local(a.lang,file(e[1])!.title)} · ${l(e[2])} → <strong>${l(e[3])}</strong>`,[entry.number]):[];}));
  const disputes=()=>rows([...assessments.values()].flatMap(({event,number})=>{
    if(event[0]!=='assess')return [];
    return event[3].flatMap(id=>{const r=file(event[1])?.relations.find(r=>r.id===id);return r?row(`${title(r.a)} ↔ ${title(r.b)}`,[number],w('pairs')):[];});
  }));
  const gaps=()=>rows([
    ...[...recovered].map(([id,refs])=>row(`${w('later')} · <strong>${title(id)}</strong>`,refs,w('submittedGap'))),
    ...cases.flatMap(f=>{
      const p=a.progress[f.id]!;
      if(p.skipped){
        if(a.observationGaps?.includes(f.id))return [];
        const decision=entries.findLast(({event})=>event[1]===f.id&&(event[0]==='skip'||event[0]==='assess'));
        return decision?.event[0]==='skip'?[row(`${w('skip')} · ${local(a.lang,f.title)}`,[decision.number])]:[];
      }
      const excluded=p.excluded.flatMap(id=>{
        const action=entries.findLast(x=>x.event[0]==='exclude'&&x.event[1]===f.id&&x.event[2]===id);
        return action?.event[0]==='exclude'&&action.event[3]?row(`${w('excluded')} · <strong>${title(id)}</strong>`,[action.number]):[];
      });
      const assessment=assessments.get(f.id);
      const unexamined=assessment?.event[0]==='assess'?assessment.event[2].filter(id=>!p.opened[id]&&!p.excluded.includes(id)):[];
      return [...excluded,...unexamined.map(id=>row(`${w('never')} · <strong>${title(id)}</strong>`,assessment?[assessment.number]:[]))];
    }),
  ]);
  function eventName(e:ArchiveEvent){
    if(e[0]==='read')return `${w('read')} · ${title(e[2])}`;
    if(e[0]==='theory')return `${w('theory')} · ${theory(e[1],e[3])}`;
    if(e[0]==='confidence')return e[2]?`${w('confidence')} · ${l(e[2])} → ${l(e[3])}`:`${l('confidence')} · ${l(e[3])}`;
    if(e[0]==='exclude')return `${w(e[3]?'excluded':'restored')} · ${title(e[2])}`;
    return w(e[0]);
  }
  const sequence=()=>`<p>${w('numbered')}</p>${entries.length>24?`<p class="eyebrow">${w('recent')}</p>`:''}${rows(entries.slice(-24).map(({event,number})=>row(`<span class="mono">#${number}</span> · ${local(a.lang,file(event[1])!.title)}<br><strong>${eventName(event)}</strong>`)))}`;
  const panels:Record<ObservationRecord,()=>string>={reading:readings,returns,theories,confidence:revisions,disputes,gaps,sequence};
  return `<section class="page investigator-page" data-stage="${stage}">
    <nav class="crumb"><a href="#archive">← ${l('index')}</a><span>${w('file')} 06</span><a href="#home">${l('exit')}</a></nav>
    <div class="case-head"><div><p class="eyebrow">${w('subject')}</p><h1>${w('investigator')}</h1></div><span class="tag review-stamp">${w(complete?'complete':'underReview')}</span></div>
    ${complete?`<div class="review-intro"><p>${w('revealA')}</p><p>${w('revealB')}</p></div>`:''}
    <div class="investigator-workspace"><nav class="record-list review-records" aria-label="${l('records')}"><div class="section-top"><span class="eyebrow">${l('records')}</span><span class="mono">${recordNum(available.length)}</span></div><div>
      ${available.map((id,i)=>`<a class="record-row ${id===selected?'selected':''}" data-review-record="${id}" href="#review/${id}" ${id===selected?'aria-current="page"':''}><span class="record-num">${recordNum(i+1)}</span><b>${w(id)}</b><span aria-hidden="true">↗</span></a>`).join('')}</div></nav>
      <article class="document review-document"><div class="doc-eyebrow"><span class="tag">${l('observation')}</span><span class="mono">${w('file')} 06</span></div><h2>${w(selected)}</h2>${panels[selected]()}
        ${complete?'':`<p class="trace-empty">${w('provisional')}</p>`}${a.observationGaps?.length?`<p class="trace-note">${local(a.lang,archiveCopy.gaps)}</p>`:''}${a.migrated?`<p class="trace-note">${w('migrated')}</p>`:''}</article></div>
    ${complete?`<section class="panel archive-question"><h2>${w('question')}</h2><div class="answer-options">${(Object.keys(answers) as Answer[]).map(id=>`<button class="quiet" type="button" data-act="answer" data-id="${id}" aria-pressed="${a.answer===id}">${local(a.lang,answers[id][0])}</button>`).join('')}</div>
    <div class="question-result" aria-live="polite">${a.answer?`<p>${local(a.lang,answers[a.answer][1])}</p><a class="primary" href="#ending">${w('closeFile')} ↗</a>`:''}</div></section>`:''}
  </section>`;
}
