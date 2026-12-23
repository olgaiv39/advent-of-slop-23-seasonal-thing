import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite=await createServer({server:{middlewareMode:true,watch:null},appType:'custom'});
after(()=>vite.close());
const {cases,groundTruth}=await vite.ssrLoadModule('/src/cases.ts');
const e=await vite.ssrLoadModule('/src/engine.ts');
const {labels,local}=await vite.ssrLoadModule('/src/i18n.ts');
const {environment,environmentMetadata}=await vite.ssrLoadModule('/src/environment.ts');

test('five stories, unique stable IDs, valid dependencies and translated records',()=>{
 const ids=cases.flatMap(f=>[f.id,...f.evidence.map(x=>x.id),...f.hypotheses.map(x=>x.id),...f.relations.map(x=>x.id)]);
 assert.equal(cases.length,5);assert.equal(ids.length,new Set(ids).size);
 for(const f of cases){
  assert(f.evidence.length>=6&&f.hypotheses.length>=2);
  const keys=new Set(f.evidence.map(x=>x.id));
  assert.deepEqual(new Set(f.timeline),keys);assert.equal(f.timeline.length,keys.size);
  assert(f.hypotheses.some(h=>h.id===groundTruth[f.id]));
  for(const h of f.hypotheses)assert([...h.requires,...h.challenges].every(id=>keys.has(id)));
  for(const r of f.relations)assert(keys.has(r.a)&&keys.has(r.b)&&r.a!==r.b);
  for(const c of f.clocks??[])assert(keys.has(c.anchor));
  for(const lang of ['en','pl','ru'])for(const x of f.evidence)assert(local(lang,x.title)&&local(lang,x.body));
 }
 for(const v of Object.values(labels))assert(v.length===3&&v.every(s=>s.trim()));
});
test('CET timeline reconciles the camera and terminal and handles date rollover',()=>{
 const f=cases.find(x=>x.id==='hour'),p=e.freshProgress(f);
 const camera=f.evidence.find(x=>x.id==='hour.camera'),terminal=f.evidence.find(x=>x.id==='hour.terminal');
 assert.equal(e.stamp(e.evidenceTime(camera,{camera:-60})),'21:14');
 assert.equal(e.stamp(e.evidenceTime(terminal,{terminal:10})),'21:18');
 assert.equal(e.stamp(e.asMinutes('20:24')+60),'21:24');
 assert.equal(e.stamp(-5),'23:55 (-1)');assert.equal(e.stamp(1445),'00:05 (+1)');
 p.offsets={camera:-60,terminal:10};e.sortOrder(f,p);
 assert.deepEqual(p.order.slice(0,4),['hour.camera','hour.anchor','hour.terminal','hour.validation']);
 e.moveOrder(p,'hour.camera',4);e.undoOrder(p);assert.equal(p.order[0],'hour.camera');
 e.resetOrder(f,p);assert.deepEqual(p.order,f.evidence.map(x=>x.id));
});
test('all five resolutions are reachable from exposed evidence',()=>{
 const a=e.freshArchive();
 for(const f of cases){
  const p=a.progress[f.id],h=f.hypotheses.find(h=>h.id===groundTruth[f.id]);
  e.selectTheory(p,h.id);e.changeConfidence(p,h.confidence);
  for(const record of f.evidence)e.openRecord(p,record.id);
  p.positions[h.id]=Object.fromEntries(h.requires.map(id=>[id,'support']));
  const contradiction=f.relations.find(x=>x.type==='contradicts');
  p.pins=[contradiction.a,contradiction.b];e.linkRecords(p,contradiction);
  p.environment=true;
  p.offsets=Object.fromEntries((f.clocks??[]).map(c=>[c.id,c.offset]));
  e.sortOrder(f,p);p.report=e.evaluate(f,p);
  assert.equal(p.report.judgment,'grounded');
  assert.equal(p.report.coverage,f.evidence.length);
  assert.deepEqual(p.report.links,[contradiction.id]);
  assert.equal(p.report.uncertain,f.id==='december');
 }
 assert(e.reviewReady(a));
});
test('a correct guess with poor reasoning receives partial feedback',()=>{
 const f=cases[0],p=e.freshProgress(f);
 e.selectTheory(p,groundTruth[f.id]);e.changeConfidence(p,'strong');
 const r=e.evaluate(f,p);
 assert.equal(r.judgment,'partial');assert.equal(r.missing.length,3);
 e.selectTheory(p,f.hypotheses[1].id);
 assert.equal(e.evaluate(f,p).judgment,'unsupported');
});
test('a reversed correct contradiction is recognised, moving its type revokes it',()=>{
 const f=cases[0],p=e.freshProgress(f),r=f.relations[0];
 e.selectTheory(p,f.hypotheses[0].id);
 p.pins=[r.a,r.b];e.linkRecords(p,{a:r.b,b:r.a,type:r.type});
 assert.deepEqual(e.evaluate(f,p).links,[r.id]);
 e.linkRecords(p,{a:r.a,b:r.b,type:'supports'});
 assert.deepEqual(e.evaluate(f,p).links,[]);
 e.linkRecords(p,{a:r.a,b:r.a,type:'supports'});
 assert.equal(p.links.length,1);
});
test('behavioural observations count only actions and survive language changes and reload',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const a=e.freshArchive(),f=cases[0],p=a.progress[f.id];
 e.openRecord(p,'coat.inventory');e.openRecord(p,'coat.inventory');
 e.selectTheory(p,f.hypotheses[0].id);e.selectTheory(p,f.hypotheses[1].id);e.changeConfidence(p,'moderate');
 p.note='private';p.visits=2;a.lang='pl';e.saveArchive(a,storage);
 const read=e.loadArchive(storage);assert.equal(read.lang,'pl');assert.deepEqual(read,a);
 assert.deepEqual(e.observe(f,p),{revisits:1,unread:'coat.intake',most:'coat.inventory',count:2,changes:1,revisions:1,returns:1});
 e.eraseArchive(storage);assert.equal(e.loadArchive(storage).progress.coat.note,'');
});
test('review opens after intentional skips and data match the source snapshot',()=>{
 const a=e.freshArchive();assert(!e.reviewReady(a));
 for(const k of Object.keys(a.progress))a.progress[k].skipped=true;
 assert(e.reviewReady(a));assert.deepEqual(Object.keys(environment),cases.map(f=>f.date));
 assert.deepEqual(environment['2023-12-13'],{rise:'07:36',set:'15:23',low:.5,high:3});
 assert.equal(environmentMetadata.timezone,'Europe/Warsaw (CET, UTC+01:00)');
});
