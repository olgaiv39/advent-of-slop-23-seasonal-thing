import { test } from 'node:test';
import assert from 'node:assert/strict';

export async function registerArchiveTests(vite){
 const e=await vite.ssrLoadModule('/src/engine.ts');
 const {cases,groundTruth}=await vite.ssrLoadModule('/src/cases.ts');
 const {observe}=await vite.ssrLoadModule('/src/observation.ts');
 const {investigator}=await vite.ssrLoadModule('/src/investigator.ts');
 const {initialMap,mapRange,mapSvg}=await vite.ssrLoadModule('/src/map.ts');
 const {decodeArchive,archiveLimit}=await vite.ssrLoadModule('/src/archive-codec.ts');
 const {currentKey,legacyKey,openArchive}=await vite.ssrLoadModule('/src/archive-storage.ts');
 const [coat,photo,,hour]=cases;
 const item=coat.evidence[0].id, foreign=photo.evidence[0].id;
 const clone=value=>JSON.parse(JSON.stringify(value));
 const decode=value=>decodeArchive(JSON.stringify(value));
 const fixture=()=>{const a=e.freshArchive();a.notice=true;return a;};
 const saved=(note='Previous note')=>{
  const a=fixture();a.progress.coat.note=note;return JSON.stringify(a);
 };
 function storage(current=null,legacy=null){
  const values=new Map([[currentKey,current],[legacyKey,legacy]].filter(([,v])=>v!==null));
  const failures={read:new Set(),write:false,remove:new Set(),verifyWrite:false,verifyErase:false};
  const operations=[];
  const store={
   getItem(key){if(failures.read.has(key))throw Error('read');return values.get(key)??null;},
   setItem(key,value){operations.push(['set',key]);if(failures.write)throw new Error('quota');values.set(key,value);if(failures.verifyWrite)failures.read.add(currentKey);},
   removeItem(key){operations.push(['remove',key]);if(failures.remove.has(key))throw Error('remove');values.delete(key);if(failures.verifyErase)failures.read.add(currentKey);},
  };
  return {values,failures,operations,store,open:()=>openArchive(()=>store)};
 }
 function ready(f,a=fixture()){
  const p=a.progress[f.id], h=f.hypotheses.find(h=>h.id===groundTruth[f.id]);
  e.selectTheory(p,h.id);e.changeConfidence(p,h.confidence);
  for(const record of f.evidence){e.openRecord(p,record.id);e.event(a,['read',f.id,record.id]);}
  p.positions[h.id]=Object.fromEntries(h.requires.map(id=>[id,'support']));
  const r=f.relations.find(r=>r.type==='contradicts');
  p.pins=[r.a,r.b];e.linkRecords(p,{a:r.b,b:r.a,type:r.type});
  p.environment=true;p.offsets=Object.fromEntries((f.clocks??[]).map(c=>[c.id,c.offset]));
  e.sortOrder(f,p);
  return p;
 }
 function submit(a,f,p){
  p.report=e.evaluate(f,p);p.skipped=false;e.finishPass(a,f,p,p.report);return p.report;
 }

 test('archive kinds distinguish missing, valid current and legacy, corruption and unsupported versions',()=>{
  assert.equal(storage().open().loaded.kind,'missing');
  assert.equal(storage(saved()).open().loaded.kind,'current');
  assert.equal(storage(null,JSON.stringify({version:1,lang:'pl'})).open().loaded.kind,'legacy');
  for(const raw of ['null','[]','{','{"version":-2}','{"version":1.5}'])assert.equal(decodeArchive(raw).kind,'invalid');
  assert.equal(decodeArchive('{"version":3}').kind,'unsupported');
  const malformed=fixture();malformed.lang='xx';malformed.last='other';malformed.notice=null;malformed.answer={answer:'understand'};
  const result=decode(malformed);
  assert.equal(result.kind,'partial');assert.equal(result.archive.lang,'en');assert.equal(result.archive.last,'');
  assert.equal(result.archive.notice,false);assert.equal(result.archive.answer,null);
 });
 test('repair keeps independent case notes and removes malformed and cross-case working fields',()=>{
  const a=fixture(),p=a.progress.coat;
  p.note='Synthetic į π 雪 <markup>';a.progress.photo.note='Independent';
  p.pins=[item,foreign,item];p.opened={[item]:2,[foreign]:5,'coat.intake':-2,'coat.witness':'1'};
  p.excluded=[item,foreign,'coat.contact'];p.links=[null,{a:item,b:foreign,type:'supports'}];
  p.hypothesis='photo.separate';p.initial={};p.confidence='very';
  p.positions={'coat.separate':{[item]:'support',[foreign]:'challenge','coat.intake':'invalid'},'photo.separate':{[item]:'support'}};
  p.offsets={camera:2};p.environment='true';p.skipped={};a.progress.december=null;
  const result=decode(a),working=result.archive.progress.coat;
  assert.equal(result.kind,'partial');assert.equal(working.note,p.note);assert.equal(result.archive.progress.photo.note,'Independent');
  assert.deepEqual(working.opened,{[item]:2});assert.deepEqual(working.excluded,[item]);assert.deepEqual(working.pins,[item]);
  assert.deepEqual(working.links,[]);assert.deepEqual(working.positions,{'coat.separate':{[item]:'support'}});
  assert.equal(working.hypothesis,'');assert.equal(working.initial,null);assert.equal(working.confidence,'reserved');
  assert.deepEqual(working.offsets,{});assert.equal(working.environment,false);assert.equal(working.skipped,false);
  assert.deepEqual(result.archive.progress.december,e.freshProgress(cases.at(-1)));
  assert.deepEqual(decode(result.archive).archive,result.archive);
 });
 test('decoded links need declared, eligible pins and never grant unsupported credit',()=>{
  const a=fixture(),p=ready(coat,a),link=p.links[0];
  assert.equal(e.evaluate(coat,p).judgment,'grounded');
  e.linkRecords(p,{...link,type:'other'});
  assert.deepEqual(p.links,[link]);
  p.links=[{...link,type:'supports'},link,{...link,a:link.b,b:link.a}];
  const repaired=decode(a);
  assert.equal(repaired.kind,'repaired');assert.equal(repaired.archive.progress.coat.links.length,1);
  assert.deepEqual(e.evaluate(coat,repaired.archive.progress.coat).links,['coat.chain']);
  p.pins=[];
  assert.deepEqual(e.evaluate(coat,p).links,[]);
  assert.deepEqual(decode(a).archive.progress.coat.links,[]);
 });
 test('malformed report scalars, unknown refs and internally inconsistent judgments cannot unlock review',()=>{
  const a=fixture(),p=ready(coat,a);
  const report=submit(a,coat,p);
  for(const f of cases.slice(1)){a.progress[f.id].skipped=true;e.event(a,['skip',f.id]);}
  assert.equal(e.reviewStage(decode(a).archive),'complete');
  for(const bad of [{hypothesis:'foreign'},{coverage:0,considered:[]},{coverage:'6'},{calibrated:false},{links:['foreign']},{alternatives:[]},{important:1}]){
   p.report={...report,...bad};
   const recovered=decode(a).archive;
   assert.equal(recovered.progress.coat.report,null);
   assert.equal(e.reviewStage(recovered),'hidden');
  }
  p.skipped=true;
  assert.equal(decode(a).archive.progress.coat.skipped,false);
 });
 test('valid submitted report survives draft changes and remains separately evaluated',()=>{
  const a=fixture(),p=ready(coat,a);
  const report=submit(a,coat,p);
  e.selectTheory(p,coat.hypotheses.find(h=>h.id!==report.hypothesis).id);
  e.changeConfidence(p,'reserved');p.links=[];p.note='Later working note';
  const restored=decode(a);
  assert.equal(restored.kind,'current');assert.deepEqual(restored.archive.progress.coat.report,report);
  assert.notDeepEqual(e.evaluate(coat,restored.archive.progress.coat),report);
  assert.equal(e.hasSubmittedReport(restored.archive.progress.coat),true);
 });
 test('plausible v2 snapshot needs matching submission evidence for review access',()=>{
  const a=fixture(),p=ready(coat,a);
  const report=submit(a,coat,p);
  a.events.pop();
  const recovered=decode(a);
  assert.equal(recovered.kind,'partial');
  assert.deepEqual(recovered.archive.progress.coat.report,report);
  assert.equal(e.hasSubmittedReport(recovered.archive.progress.coat),false);
  assert.equal(e.reviewStage(recovered.archive),'hidden');
  assert.deepEqual(decode(recovered.archive).archive,recovered.archive);
 });
 test('all five authored judgments and reset permutations remain valid in every language',()=>{
  for(const lang of ['en','pl','ru']){
   const a=fixture();a.lang=lang;
   for(const f of cases){
    const p=ready(f,a),r=submit(a,f,p);
    assert.equal(r.judgment,'grounded');assert.equal(r.coverage,f.evidence.length);
   }
   a.answer='uncertain';
   const restored=decode(a);
   assert.equal(restored.kind,'current');assert.deepEqual(restored.archive,a);
   assert.equal(e.reviewStage(restored.archive),'complete');
  }
 });
 test('incomplete or duplicated orders deny credit for both hour and photo until corrected',()=>{
  for(const f of [hour,photo]){
   const a=fixture(),p=ready(f,a);
   const full=[...p.order];
   assert.equal(e.evaluate(f,p).sequence,true);
   for(const order of [[],['fixture.invalid'],[...full.slice(1),full[1]],[...full.slice(1),foreign]]){
    p.order=order;
    assert.equal(e.evaluate(f,p).sequence,false);
    assert.equal(e.evaluate(f,p).judgment,'partial');
    const fixed=decode(a).archive.progress[f.id];
    assert.deepEqual(new Set(fixed.order),new Set(full));assert.equal(fixed.order.length,full.length);
    assert.equal(e.evaluate(f,fixed).sequence,false);
    e.sortOrder(f,fixed);
    assert.equal(e.evaluate(f,fixed).sequence,true);
   }
  }
 });
 test('excluded records stay in chronology and invalid undo and clock values cannot change membership',()=>{
  const a=fixture(),p=ready(hour,a), full=[...p.order];
  p.excluded=['hour.camera'];p.history=[['hour.camera'],[...full].reverse(),null];
  p.offsets.camera='180';p.offsets.terminal=181;p.offsets.foreign=1;
  const serialized=JSON.stringify(a).replace('"foreign":1','"foreign":1e400');
  const restored=decodeArchive(serialized).archive.progress.hour;
  assert.deepEqual(restored.offsets,{});assert.equal(restored.history.length,1);
  assert.equal(e.chronology(hour,restored).length,full.length);
  assert(e.chronology(hour,restored).some(record=>record.id==='hour.camera'));
  e.undoOrder(restored);assert.deepEqual(restored.order,[...full].reverse());
  restored.history.push(['hour.camera']);e.undoOrder(restored);assert.deepEqual(restored.order,[...full].reverse());
  const camera=hour.evidence.find(x=>x.id==='hour.camera');
  for(const offset of [Infinity,NaN,null,'-60',181,1.2]){
   assert(Number.isNaN(e.evidenceTime(camera,{camera:offset})));
  }
 });
 test('map all times is independent of midnight with legal positive and negative clock offsets',()=>{
  const p=e.freshProgress(hour), view=initialMap(), camera=hour.evidence.find(x=>x.id==='hour.camera');
  const has=(lang,through)=>mapSvg(lang,{...view,through},hour,p).includes('data-id="hour.camera"');
  for(const [offset,time,stamp] of [[105,1439,'23:59'],[106,1440,'00:00 (+1)'],[107,1441,'00:01 (+1)'],[180,1514,'01:14 (+1)'],[-180,1154,'19:14']]){
   p.offsets.camera=offset;
   assert.equal(e.evidenceTime(camera,p.offsets),time);assert.equal(e.stamp(time),stamp);
   for(const lang of ['en','pl','ru']){
    assert(has(lang,null));assert(has(lang,time));assert(!has(lang,time-1));
   }
  }
  const timed={...camera,time:'00:05'};
  assert.equal(e.stamp(e.evidenceTime(timed,{camera:-6})),'23:59 (-1)');
  assert(mapRange(hour).all>1514);assert.equal(e.asMinutes('24:00'),NaN);
 });
 test('malformed action unions are isolated without false observations or incorrect citations',()=>{
  const a=fixture();
  a.events=[['read','coat',foreign],['assess','coat',[foreign],[]],['read','coat',item],null,
   ['confidence','photo','reserved',false],['theory','photo','',coat.hypotheses[0].id],
   ['exclude','coat',item,'no'],['skip','coat','extra'],['leave','other'],['read','coat',item]];
  const loaded=decode(a);
  assert.equal(loaded.kind,'partial');
  assert.deepEqual(loaded.archive.events,[['read','coat',item],['read','coat',item]]);
  const r=observe(loaded.archive);
  assert.deepEqual(r.reads.get(item),[1,2]);assert.equal(r.recovered.size,0);assert.equal(r.firsts.size,0);
  assert.equal(r.entries[1].event[2],item);assert.doesNotThrow(()=>investigator(loaded.archive,'sequence'));
  assert.deepEqual(decode(loaded.archive).archive,loaded.archive);
 });
 test('assessment followed by genuine first read is traceable, while an already-read record is ineligible',()=>{
  const a=fixture(),p=a.progress.coat, another=coat.evidence[1].id;
  a.events=[['read','coat',item],['assess','coat',[another],[]],['read','coat',item],['read','coat',another]];
  const r=observe(decode(a).archive);
  assert.deepEqual([...r.recovered],[[another,[2,4]]]);assert.deepEqual(r.reads.get(item),[1,3]);
  const incomplete=clone(a);incomplete.progress.coat.opened[another]=3;
  assert.equal(observe(decode(incomplete).archive).recovered.size,0);
  const omitted=clone(a);delete omitted.events;omitted.progress.coat.opened[item]=1;
  assert.equal(decode(omitted).kind,'partial');assert(decode(omitted).archive.observationGaps.includes('coat'));
  const inconsistent=clone(a);inconsistent.events[1][2].push(item);
  assert.equal(decode(inconsistent).kind,'partial');
  assert.equal(observe(decode(inconsistent).archive).recovered.size,0);
  e.event(a,['leave',coat.id]);p.skipped=true;e.event(a,['skip',coat.id]);
  assert.deepEqual(observe(decode(a).archive).entries.slice(-2).map(i=>i.event[0]),['leave','skip']);
 });
 test('legacy aggregates and unexpected action data cannot become behavioural history',()=>{
  const value={version:1,lang:'ru',notice:true,last:'coat',events:[['read','coat',item]],
   progress:{coat:{note:'Legacy',opened:{[item]:4},pins:[item],revisions:3,visits:9}}};
  const first=decode(value);
  assert.equal(first.kind,'legacy');assert.equal(first.archive.progress.coat.note,'Legacy');
  assert.deepEqual(first.archive.events,[]);assert.equal(observe(first.archive).reads.size,0);
  assert.deepEqual(decode(first.archive).archive,first.archive);
 });
 test('storage getter failure and failure on either key never authorize a later write',()=>{
  const denied=openArchive(()=>{throw Error('blocked');});assert.equal(denied.loaded.kind,'unavailable');
  assert.equal(denied.save(fixture()),'unavailable');
  for(const key of [currentKey,legacyKey]){
   const data=storage(saved());data.failures.read.add(key);
   const session=data.open();data.failures.read.clear();
   assert.equal(session.loaded.kind,'unavailable');assert.equal(session.save(fixture()),'unavailable');
   assert.equal(data.values.get(currentKey),saved());assert.deepEqual(data.operations,[]);
   assert.equal(data.open().loaded.archive.progress.coat.note,'Previous note');
  }
 });
 test('write failure keeps the last checkpoint and can be retried without losing the draft',()=>{
  const data=storage(saved()),owner=data.open();
  const a=owner.loaded.archive;a.progress.coat.note='Retry me';
  data.failures.write=true;assert.equal(owner.save(a),'unsaved');assert.equal(data.values.get(currentKey),saved());
  data.failures.write=false;assert.equal(owner.save(a),'saved');assert.equal(data.values.get(currentKey),saved('Retry me'));
 });
 test('damaged or future current data keeps both originals until a confirmed replacement',()=>{
  const legacy=JSON.stringify({version:1,lang:'pl',progress:{coat:{note:'Recoverable legacy'}}});
  for(const current of ['{','{"version":4,"future":true}']){
   const data=storage(current,legacy),session=data.open();
   assert.equal(session.loaded.kind,current==='{'?'invalid':'unsupported');
   assert.equal(session.loaded.fallback.progress.coat.note,'Recoverable legacy');
   assert.equal(session.save(session.loaded.archive),'recovery');
   assert.deepEqual([...data.values],[[currentKey,current],[legacyKey,legacy]]);
   assert.equal(session.save(session.loaded.fallback,session.consent),'saved');
   assert.equal(data.open().loaded.archive.progress.coat.note,'Recoverable legacy');
   assert(!data.values.has(legacyKey));
  }
 });
 test('consent is bound to the reviewed record and expires when external data changes',()=>{
  const data=storage('{'),owner=data.open(),consent=owner.consent;
  data.values.set(currentKey,saved('Changed after dialog opened'));
  assert.equal(owner.save(fixture(),consent),'external');
  assert.equal(owner.erase(consent),'external');
  assert.equal(data.values.get(currentKey),saved('Changed after dialog opened'));
  assert.deepEqual(data.operations,[]);
  const other=storage('{'),tab=other.open(),token=tab.consent;
  tab.observeChange(currentKey); // A change can be observed even if the bytes now match.
  assert.equal(tab.save(fixture(),token),'external');
  assert.equal(other.values.get(currentKey),'{');
 });
 test('two sessions cannot overwrite the last visible external update or recreate deleted data',()=>{
  const data=storage(saved()),left=data.open(),right=data.open();
  left.loaded.archive.progress.coat.note='Newer edit';assert.equal(left.save(left.loaded.archive),'saved');
  right.loaded.archive.progress.photo.note='Unsaved stale edit';assert.equal(right.save(right.loaded.archive),'external');
  assert.equal(data.values.get(currentKey),saved('Newer edit'));
  const delayed=data.open();assert.equal(left.erase(left.consent),'deleted');assert.equal(data.values.size,0);
  assert.equal(delayed.save(delayed.loaded.archive),'external');assert.equal(data.values.size,0);
 });
 test('failed migration preserves legacy, distinguishes cleanup failure and is safe to retry',()=>{
  const legacy=JSON.stringify({version:1,lang:'en',progress:{coat:{note:'Keep'}}});
  const data=storage(null,legacy),owner=data.open();
  data.failures.write=true;
  assert.equal(owner.save(owner.loaded.archive),'unsaved');assert.equal(data.values.get(legacyKey),legacy);
  data.failures.write=false;data.failures.remove.add(legacyKey);
  assert.equal(owner.save(owner.loaded.archive),'legacyRetained');assert.equal(data.values.get(legacyKey),legacy);
  const reload=data.open();assert.equal(reload.loaded.kind,'current');assert.equal(reload.loaded.archive.progress.coat.note,'Keep');
  data.failures.remove.clear();assert.equal(reload.save(reload.loaded.archive),'saved');
  assert(!data.values.has(legacyKey));assert.deepEqual(data.open().loaded.archive,reload.loaded.archive);
 });
 test('protected legacy copies are reported separately after saving, retrying and reloading',()=>{
  for(const protectedCopy of ['{"version":500,"note":"Synthetic newer record"}','{','{"version":1,"lang":"en","progress":{"coat":null}}']){
   const data=storage(saved(),protectedCopy), owner=data.open();
   for(const lang of ['en','pl','ru']){
    owner.loaded.archive.lang=lang;
    owner.loaded.archive.progress.coat.note=`Synthetic saved edit ${lang}`;
    assert.equal(owner.save(owner.loaded.archive),'legacyProtected');
    assert.equal(owner.save(owner.loaded.archive),'legacyProtected');
    assert.equal(data.values.get(legacyKey),protectedCopy);
    const reloaded=data.open();
    assert.equal(reloaded.status,'legacyProtected');
    assert.equal(reloaded.loaded.archive.lang,lang);
    assert.equal(reloaded.loaded.archive.progress.coat.note,`Synthetic saved edit ${lang}`);
   }
   assert(!data.operations.some(([op])=>op==='remove'));
   const reopened=e.loadArchive(data.store);
   assert(e.saveArchive(reopened,data.store));
  }
 });
 test('successful protection does not mask read, write or external update failures',()=>{
  const legacy='{"version":500}';
  const data=storage(saved(),legacy),owner=data.open();
  const draft=owner.loaded.archive;
  draft.progress.coat.note='Synthetic new edit';
  data.failures.read.add(currentKey);
  assert.equal(owner.save(draft),'unavailable');
  data.failures.read.clear();data.failures.write=true;
  assert.equal(owner.save(draft),'unsaved');
  assert.equal(data.values.get(currentKey),saved());
  data.failures.write=false;
  assert.equal(owner.save(draft),'legacyProtected');
  assert.equal(data.values.get(currentKey),saved('Synthetic new edit'));
  data.values.set(currentKey,saved('Synthetic external edit'));
  assert.equal(owner.save(draft),'external');
  data.values.delete(currentKey);
  assert.equal(owner.save(draft),'external');
  assert(!data.values.has(currentKey));
  assert.equal(data.values.get(legacyKey),legacy);
 });
 test('authorized legacy cleanup remains retryable after a failed removal',()=>{
  const legacy='{"version":500}';
  const data=storage(saved(),legacy),owner=data.open();
  const consent=owner.consent;
  data.failures.remove.add(legacyKey);
  assert.equal(owner.save(owner.loaded.archive,consent),'legacyRetained');
  assert.equal(owner.save(owner.loaded.archive),'legacyRetained');
  assert.equal(data.values.get(legacyKey),legacy);
  data.failures.remove.clear();
  assert.equal(owner.save(owner.loaded.archive),'saved');
  assert(!data.values.has(legacyKey));
 });
 test('deletion attempts both keys, reports partial failure and refuses intervening saves',()=>{
  for(const failedKey of [currentKey,legacyKey]){
   const data=storage(saved(),'{}'),owner=data.open();data.failures.remove.add(failedKey);
   assert.equal(owner.erase(owner.consent),'deletionIncomplete');
   assert.deepEqual(data.operations,[['remove',currentKey],['remove',legacyKey]]);
   assert.deepEqual([...data.values.keys()],[failedKey]);
   assert.equal(owner.save(owner.loaded.archive),'deletionIncomplete');assert.deepEqual([...data.values.keys()],[failedKey]);
   data.failures.remove.clear();assert.equal(owner.erase(owner.consent),'deleted');assert.equal(data.values.size,0);
  }
 });
 test('temporary verification failure can be retried against the results of our own operation',()=>{
  const data=storage(saved()),owner=data.open();
  const a=owner.loaded.archive;a.progress.coat.note='Confirmed on retry';
  data.failures.verifyWrite=true;
  assert.equal(owner.save(a),'unavailable');
  assert.equal(data.values.get(currentKey),saved('Confirmed on retry'));
  data.failures.verifyWrite=false;data.failures.read.clear();
  assert.equal(owner.save(a),'saved');
  data.failures.verifyErase=true;
  assert.equal(owner.erase(owner.consent),'deletionIncomplete');assert.equal(data.values.size,0);
  data.failures.verifyErase=false;data.failures.read.clear();
  assert.equal(owner.erase(owner.consent),'deleted');assert.equal(data.values.size,0);
 });
 test('archive processing ceiling preserves the checkpoint and never truncates the draft',()=>{
  const data=storage(saved()),owner=data.open(),a=owner.loaded.archive;
  a.progress.coat.note='x'.repeat(archiveLimit);
  assert.equal(owner.save(a),'tooLarge');assert.equal(data.values.get(currentKey),saved());assert.equal(a.progress.coat.note.length,archiveLimit);
  assert.equal(decode(a).kind,'invalid');assert.deepEqual(data.operations,[]);
 });
}
