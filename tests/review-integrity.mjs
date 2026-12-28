import { test } from 'node:test';
import assert from 'node:assert/strict';

export async function registerReviewTests(vite){
 const {cases,groundTruth}=await vite.ssrLoadModule('/src/cases.ts');
 const e=await vite.ssrLoadModule('/src/engine.ts');
 const {decodeArchive}=await vite.ssrLoadModule('/src/archive-codec.ts');
 const {observe}=await vite.ssrLoadModule('/src/observation.ts');
 const {investigator}=await vite.ssrLoadModule('/src/investigator.ts');
 const {reportCanvas}=await vite.ssrLoadModule('/src/report.ts');
 const {editorial}=await vite.ssrLoadModule('/src/editorial.ts');
 const {local}=await vite.ssrLoadModule('/src/i18n.ts');
 const coat=cases.find(f=>f.id==='coat'), other=cases.find(f=>f.id==='photo');
 const a0=()=>{const a=e.freshArchive();a.notice=true;return a;};
 const restore=a=>decodeArchive(JSON.stringify(a)).archive;

 function submit(a,f,id=groundTruth[f.id]){
  const p=a.progress[f.id];e.event(a,['theory',f.id,p.hypothesis,id]);e.selectTheory(p,id);
  e.chooseConfidence(a,f,'moderate');p.report=e.evaluate(f,p);e.finishPass(a,f,p,p.report);return p;
 }
 function skipOtherCases(a,f){
  for(const other of cases.filter(other=>other!==f)){
   a.progress[other.id].skipped=true;e.event(a,['skip',other.id]);
  }
 }
 function skip(a,f){
  a.progress[f.id].skipped=true;
  e.event(a,['skip',f.id]);
  return a.events.length;
 }
 function skipCitation(a,f){
  const html=investigator(a,'gaps');
  const label=`<li><p>${local(a.lang,editorial.skip)} · ${local(a.lang,f.title)}</p>`;
  const start=html.indexOf(label);
  if(start<0)return null;
  return Number(html.slice(start+label.length).match(/^<details[\s\S]*?#(\d+)<\/span>/)?.[1]);
 }
 test('repeated skips cite the effective decision after assessments, reloads and language changes',()=>{
  let a=a0();
  skipOtherCases(a,coat);
  const photoSkip=a.events.findIndex(event=>event[0]==='skip'&&event[1]===other.id)+1;
  function verify(coatSkip){
   const log=structuredClone(a.events);
   const report=structuredClone(a.progress.coat.report);
   for(const lang of ['en','pl','ru']){
    a.lang=lang;
    a=restore(a);
    assert.deepEqual(a.events,log);
    assert.deepEqual(a.progress.coat.report,report);
    assert.equal(e.reviewStage(a),'complete');
    assert.equal(skipCitation(a,coat),coatSkip);
    assert.equal(skipCitation(a,other),photoSkip);
   }
  }
  verify(skip(a,coat));
  for(let n=0;n<3;n++){
   submit(a,coat,coat.hypotheses[n%coat.hypotheses.length].id);a.progress.coat.skipped=false;verify(null);
   const effectiveSkip=skip(a,coat);
   const record=other.evidence[0].id;
   e.openRecord(a.progress.photo,record);e.event(a,['read',other.id,record]);
   verify(effectiveSkip);
   assert.equal(observe(a).reads.get(record).length,n+1);
  }
  verify(skip(a,coat));
  e.chooseConfidence(a,coat,'strong');
  const latestSkip=a.events.findLastIndex(event=>event[0]==='skip'&&event[1]===coat.id)+1;
  verify(latestSkip);
 });
 test('an assessment blocks a superseded skip citation while leaving the historical report eligible',()=>{
  const a=a0();
  skipOtherCases(a,coat);skip(a,coat);
  submit(a,coat);
  assert.equal(e.reviewStage(a),'complete');
  assert.equal(skipCitation(a,coat),null);
  a.progress.coat.skipped=false;
  assert.equal(skipCitation(restore(a),coat),null);
 });
 test('incomplete histories withhold unsupported skip claims and keep unrelated action citations',()=>{
  const a=a0();skipOtherCases(a,coat);skip(a,coat);
  e.event(a,['skip',coat.id,'unexpected extra field']);
  const recovered=restore(a);
  assert.deepEqual(recovered.observationGaps,[coat.id]);
  assert.equal(skipCitation(recovered,coat),null);
  assert.equal(skipCitation(recovered,other),1);
  assert.equal(recovered.events.length,cases.length);
  assert.deepEqual(restore(recovered).events,recovered.events);
  e.event(a,['assess',coat.id,null,[]]);
  assert.equal(restore(a).progress.coat.skipped,false);
  assert.equal(e.reviewStage(restore(a)),'hidden');
 });
 test('a malformed latest submission cannot borrow eligibility from an older assessment',()=>{
  const a=a0(),p=submit(a,coat);skipOtherCases(a,coat);
  assert.equal(e.reviewStage(restore(a)),'complete');
  e.event(a,['assess',coat.id,null,[]]);
  let recovered=restore(a);
  assert.deepEqual(recovered.progress.coat.report,p.report);
  assert.equal(e.reviewStage(recovered),'hidden');
  recovered=restore(recovered);
  assert.equal(e.reviewStage(recovered),'hidden');
  const next=coat.hypotheses.find(h=>h.id!==p.hypothesis);
  const updated=submit(recovered,coat,next.id);delete updated.reportVerified;
  assert.equal(e.reviewStage(restore(recovered)),'complete');
 });
 test('modern reports must agree with recorded theory and confidence at submission',()=>{
  const a=a0(),p=submit(a,coat);skipOtherCases(a,coat);
  const original=structuredClone(p.report);
  const alternate=coat.hypotheses.find(h=>h.id!==p.hypothesis);
  e.event(a,['theory',coat.id,p.hypothesis,alternate.id]);e.selectTheory(p,alternate.id);e.chooseConfidence(a,coat,'reserved');
  assert.equal(e.reviewStage(restore(a)),'complete');
  assert.deepEqual(restore(a).progress.coat.report,original);
  p.report=e.evaluate(coat,p);
  const result=restore(a);
  assert.equal(e.reviewStage(result),'hidden');assert.equal(result.progress.coat.reportVerified,false);
 });
 test('a skip preceding a later submission cannot complete a damaged file',()=>{
  const a=a0(),p=a.progress.coat;
  p.skipped=true;e.event(a,['skip',coat.id]);
  submit(a,coat);skipOtherCases(a,coat);
  p.report={hypothesis:'foreign evidence'};
  const repaired=restore(a);
  assert.equal(repaired.progress.coat.skipped,false);
  assert.equal(e.reviewStage(repaired),'hidden');
 });
 test('migration does not let a modern snapshot or superseded skip use the v1 exception',()=>{
  const a=a0();a.migrated=true;skipOtherCases(a,coat);
  const p=submit(a,coat);delete p.report.excluded;
  assert.equal(e.reviewStage(restore(a)),'hidden');
  p.skipped=true;a.events.unshift(['skip',coat.id]);a.events.pop();
  e.event(a,['assess',coat.id,null,[]]);
  const recovered=restore(a);
  assert.equal(recovered.progress.coat.skipped,false);
  assert.equal(e.reviewStage(recovered),'hidden');
  assert.equal(e.reviewStage(restore(recovered)),'hidden');
 });
 test('a report cannot list a required record missing while crediting its supporting relationship',()=>{
  const a=a0();
  const f=cases.find(f=>f.relations.some(r=>r.type==='supports'&&f.hypotheses.find(h=>h.id===groundTruth[f.id]).requires.some(id=>id===r.a||id===r.b)));
  const h=f.hypotheses.find(h=>h.id===groundTruth[f.id]);
  const link=f.relations.find(r=>r.type==='supports'&&h.requires.some(id=>id===r.a||id===r.b));
  const p=a.progress[f.id];
  for(const id of [link.a,link.b]){e.openRecord(p,id);e.event(a,['read',f.id,id]);p.pins.push(id);}
  e.linkRecords(p,{a:link.b,b:link.a,type:link.type});
  submit(a,f);
  assert(e.hasSubmittedReport(restore(a).progress[f.id]));
  const credited=h.requires.find(id=>id===link.a||id===link.b);
  p.report.missing.push(credited);p.report.important--;
  assert.equal(restore(a).progress[f.id].report,null);
 });
 test('a monotonic order with one duplicated ID and one omission cannot earn sequence credit',()=>{
  const f=cases.find(f=>f.id==='hour'),a=a0(),p=a.progress.hour;
  e.selectTheory(p,groundTruth.hour);e.sortOrder(f,p);
  assert.equal(e.evaluate(f,p).sequence,true);
  p.order[p.order.length-1]=p.order.at(-2);
  assert.equal(e.evaluate(f,p).sequence,false);
  assert.equal(restore(a).progress.hour.orderNeedsReview,true);
 });
 test('a completed recovery expires consent even before another external update',async()=>{
  const {openArchive,currentKey}=await vite.ssrLoadModule('/src/archive-storage.ts');
  const raw=new Map([[currentKey,'{']]), store={
   getItem:key=>raw.get(key)??null,setItem:(key,value)=>raw.set(key,value),removeItem:key=>raw.delete(key)
  };
  const tab=openArchive(()=>store), previous=tab.consent;
  const a=a0();a.progress.coat.note='Synthetic approved work';
  assert.equal(tab.save(a,previous),'saved');
  const saved=raw.get(currentKey);
  assert.equal(tab.save(a0(),previous),'recovery');
  assert.equal(raw.get(currentKey),saved);
 });
 test('gap detection respects prior exclusion and keeps healthy unrelated observations',()=>{
  const a=a0(),id=coat.evidence[0].id,otherId=other.evidence[0].id;
  a.progress.coat.opened[id]=1;a.progress.photo.opened[otherId]=2;
  a.events=[['exclude',coat.id,id,true],['assess',coat.id,[id],[]],['read',coat.id,id],
    ['read',other.id,otherId],['read',other.id,otherId]];
  const recovered=restore(a), facts=observe(recovered);
  assert.equal(facts.recovered.has(id),false);
  assert.deepEqual(facts.reads.get(otherId),[3,4]);assert.deepEqual(facts.firsts.get(other.id),[otherId]);
  assert.deepEqual(recovered.observationGaps,[coat.id]);
 });
 test('a superseded exclusion cannot serve as a citation for a current exclusion claim',()=>{
  const a=a0(),id=coat.evidence[0].id,p=a.progress.coat;
  skipOtherCases(a,coat);e.openRecord(p,id);
  e.event(a,['read',coat.id,id]);e.event(a,['exclude',coat.id,id,true]);e.event(a,['exclude',coat.id,id,false]);
  p.excluded=[id];submit(a,coat);
  const loaded=restore(a);
  assert.equal(e.reviewStage(loaded),'complete');
  assert.doesNotMatch(investigator(loaded,'gaps'),/Deliberately set aside/);
 });
 test('bounded return citations keep the first recorded opening they describe',()=>{
  const a=a0(),id=coat.evidence[0].id;
  for(let n=0;n<40;n++){e.openRecord(a.progress.coat,id);e.event(a,['read',coat.id,id]);}
  submit(a,coat);skipOtherCases(a,coat);
  const html=investigator(restore(a),'returns');
  assert.match(html,/#1<\/span>/);assert.match(html,/#40<\/span>/);
  assert.match(html,/first and most recent references/);
  assert.equal((html.match(/<span class="mono">#\d+<\/span>/g)??[]).length,24);
 });
 test('an unverifiable downloaded historical report identifies its provenance and unknown initial confidence',()=>{
  const a=a0(),p=submit(a,coat);a.events.pop();p.initial=null;
  const recovered=restore(a).progress.coat;
  const previous=globalThis.document, lines=[];
  const ctx={fillRect(){},fillText(value){lines.push(value);},measureText(){return {width:0};},
   beginPath(){},moveTo(){},lineTo(){},stroke(){}};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{reportCanvas(coat,recovered,'en');}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
  assert(lines.some(line=>line.includes('Submission unverified')));
  assert(lines.some(line=>line.startsWith('—  →  ')));
 });
}
