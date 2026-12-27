import { test } from 'node:test';
import assert from 'node:assert/strict';

export async function registerReviewTests(vite){
 const {cases,groundTruth}=await vite.ssrLoadModule('/src/cases.ts');
 const e=await vite.ssrLoadModule('/src/engine.ts');
 const {decodeArchive}=await vite.ssrLoadModule('/src/archive-codec.ts');
 const {observe}=await vite.ssrLoadModule('/src/observation.ts');
 const {investigator}=await vite.ssrLoadModule('/src/investigator.ts');
 const {reportCanvas}=await vite.ssrLoadModule('/src/report.ts');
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
