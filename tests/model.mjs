import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { registerArchiveTests } from './archive-regressions.mjs';
import { registerReviewTests } from './review-integrity.mjs';
// Keep informational Vite output out of the TAP stream on older local Node versions.
describe('Day 23 archive model', async () => {
const vite=await createServer({logLevel:'warn',server:{middlewareMode:true,ws:false,watch:null},appType:'custom'});
after(()=>vite.close());
const {cases,groundTruth}=await vite.ssrLoadModule('/src/cases.ts');
const e=await vite.ssrLoadModule('/src/engine.ts');
const {observe}=await vite.ssrLoadModule('/src/observation.ts');
const {reopening,supportSources}=await vite.ssrLoadModule('/src/editorial.ts');
const {labels,local}=await vite.ssrLoadModule('/src/i18n.ts');
const {environment,environmentMetadata,caseWeather,era5Source,stationSource,stationSchema,hourlyMetadata}=await vite.ssrLoadModule('/src/environment.ts');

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
 e.openRecord(p,r.a);e.openRecord(p,r.b);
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
 e.selectTheory(p,f.hypotheses[0].id);
 e.event(a,['read',f.id,'coat.inventory']);e.event(a,['read',f.id,'coat.inventory']);
 e.event(a,['theory',f.id,f.hypotheses[0].id,f.hypotheses[1].id]);
 e.chooseConfidence(a,f,'reserved');
 assert.equal(observe(a).confidence.length,0);
 e.chooseConfidence(a,f,'moderate');e.chooseConfidence(a,f,'moderate');
 p.note='private';a.lang='pl';e.saveArchive(a,storage);
 const read=e.loadArchive(storage);assert.equal(read.lang,'pl');assert.deepEqual(read,a);
 const facts=observe(a);
 assert.deepEqual(facts.reads.get('coat.inventory'),[1,2]);
 assert.deepEqual(facts.changes[0].prior,{number:2,event:['read','coat','coat.inventory']});
 assert.equal(facts.confidence.length,1);
 assert.deepEqual(a.events.slice(-2),[['confidence','coat','','reserved'],['confidence','coat','reserved','moderate']]);
 assert.match(reopening('en','Record',1),/1 time\./);assert.match(reopening('en','Record',4),/4 times\./);
 assert.match(reopening('pl','Materiał',1),/1 raz\./);assert.match(reopening('pl','Materiał',4),/4 razy\./);
 assert.match(reopening('ru','Запись',3),/3 раза\./);assert.match(reopening('ru','Запись',5),/5 раз\./);
 e.eraseArchive(storage);assert.equal(e.loadArchive(storage).progress.coat.note,'');
});
test('review opens after intentional skips and data match the source snapshot',()=>{
 const a=e.freshArchive();assert(!e.reviewReady(a));assert.equal(e.reviewStage(a),'hidden');
 for(const f of cases.slice(0,4)){
  const p=a.progress[f.id];e.selectTheory(p,groundTruth[f.id]);p.report=e.evaluate(f,p);
 }
 assert.equal(e.reviewStage(a),'partial');
 for(const k of Object.keys(a.progress))a.progress[k].skipped=true;
 assert(e.reviewReady(a));assert.equal(e.reviewStage(a),'complete');assert.deepEqual(Object.keys(environment),cases.map(f=>f.date));
 assert.deepEqual(environment['2023-12-13'],{rise:'07:36',set:'15:23',low:.5,high:3});
 assert.equal(environmentMetadata.timezone,'Europe/Warsaw (CET, UTC+01:00)');
});
test('only an assessment followed by a first open establishes a previously unexamined record',()=>{
 const a=e.freshArchive(),f=cases[0],p=a.progress[f.id];
 e.selectTheory(p,'coat.separate');
 e.openRecord(p,'coat.inventory');e.event(a,['read',f.id,'coat.inventory']);
 e.event(a,['leave',f.id]);e.event(a,['skip',f.id]);
 assert.equal(observe(a).recovered.size,0);
 e.openRecord(p,'coat.transport');p.excluded=['coat.transport'];e.event(a,['exclude',f.id,'coat.transport',true]);
 e.openRecord(p,'coat.intake');e.event(a,['read',f.id,'coat.intake']);
 const outcome=e.evaluate(f,p);assert.deepEqual(outcome.excluded,['coat.transport']);assert(!outcome.considered.includes('coat.transport'));
 e.finishPass(a,f,p,outcome);
 assert.deepEqual(a.events.at(-1),['assess','coat',['coat.witness','coat.transaction','coat.contact'],['coat.chain']]);
 e.openRecord(p,'coat.witness');e.event(a,['read',f.id,'coat.witness']);
 assert.deepEqual([...observe(a).recovered],[['coat.witness',[6,7]]]);
});
test('legacy saves preserve working files and discard unreliable counters from the observation log',()=>{
 const legacy={version:1,lang:'ru',last:'coat',notice:true,progress:{coat:{note:'Preserved',opened:{'coat.inventory':6},overlooked:['coat.witness'],visits:3}}};
 const data=new Map([['river-archive-v1',JSON.stringify(legacy)]]);
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const a=e.loadArchive(storage);
 assert.equal(a.version,2);assert.equal(a.progress.coat.note,'Preserved');assert.equal(a.progress.coat.opened['coat.inventory'],6);
 assert.deepEqual(a.events,[]);assert(a.migrated);assert.equal(observe(a).reads.size,0);
 assert(e.saveArchive(a,storage));assert(!data.has('river-archive-v1'));
 data.set('river-archive-v1',JSON.stringify(legacy));e.eraseArchive(storage);assert.equal(data.size,0);
});
test('documentary resources are direct organisation-level links',()=>{
 assert.deepEqual(Object.values(supportSources).map(url=>new URL(url).hostname),['www.zaginieni.pl','zaginieni.pl','zaginieni.pl','policja.pl']);
 assert(Object.values(supportSources).every(url=>url.startsWith('https://')&&!url.includes('/osoba/')));
});
test('the weather record separates gridded estimates, station instruments and astronomical dates',()=>{
 const era5=new URL(era5Source);
 assert.equal(era5.searchParams.get('models'),'era5');
 assert.equal(era5.searchParams.get('timezone'),'Europe/Warsaw');
 assert.equal(era5.searchParams.get('hourly'),'precipitation,snowfall,wind_speed_10m,wind_direction_10m,cloud_cover');
 assert.deepEqual(hourlyMetadata.model.grid,[52.25,21]);
 assert(stationSource.endsWith('/2023/2023_375_s.zip'));assert(stationSchema.endsWith('s_t_format.txt'));
 assert.deepEqual(caseWeather.hour.model[0],{cet:'21:00',precip:.1,snow:0,wind:18.1,direction:276,cloud:100});
 assert.deepEqual(caseWeather.photo.station[1],{utc:'14:00',visibility:6256,wind:3,direction:76});
 for(const [file,window] of Object.entries(caseWeather)){
  assert(cases.some(f=>f.id===file));
  assert.deepEqual(window.station.map(s=>e.stamp(e.asMinutes(s.utc)+60)),window.model.map(m=>m.cet));
 }
});

await registerArchiveTests(vite);
await registerReviewTests(vite);
});
