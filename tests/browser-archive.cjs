const assert=require('node:assert/strict');

module.exports=async function archiveJourney(browser,url,watch){
 const current='river-archive-v2',legacy='river-archive-v1';
 const data=progress=>JSON.stringify({version:2,lang:'en',notice:true,last:'coat',progress,events:[],answer:null,migrated:false});
 const read=(page,key=current)=>page.evaluate(name=>localStorage.getItem(name),key);
 const act=(page,action,id)=>page.locator(`[data-act="${action}"]${id?`[data-id="${id}"]`:''}`);
 const status=(page,value)=>page.locator(`#archive-storage[data-status="${value}"] p[role="status"]`).waitFor();
 const note=page=>page.locator('#notes');
 const board='#case/coat/board';
 const legacyData=JSON.stringify({version:1,lang:'en',notice:true,last:'coat',progress:{coat:{
  note:'Synthetic legacy note',hypothesis:'coat.separate',initial:'reserved',
  report:{hypothesis:'coat.separate',confidence:'reserved',coverage:0,considered:[],important:0,
   missing:['coat.intake','coat.transaction','coat.contact'],links:[],contradictions:[],unsupported:0,
   alignment:true,sequence:false,context:false,judgment:'partial',alternatives:['coat.one'],uncertain:true,calibrated:false}
 }}});
 async function context({seed,fail={},mobile=false}={}){
  const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},
   isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  await c.addInitScript(({seed,fail,current})=>{
   if(!/^https?:$/.test(location.protocol))return;
   // Seed once in each disposable fixture page. The session flag survives reload.
   if(seed&&!sessionStorage.getItem('fixture-seeded')){
    for(const [key,value] of Object.entries(seed))localStorage.setItem(key,value);
    sessionStorage.setItem('fixture-seeded','true');
   }
   window.archiveFixtureFailures={...fail};
   for(const method of ['getItem','setItem','removeItem']){
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(key,...args){
     if(this===window.localStorage&&key===current&&window.archiveFixtureFailures[method]){
      throw new DOMException('Synthetic storage failure','SecurityError');
     }
     return original.call(this,key,...args);
    };
   }
  },{seed,fail,current});
  return c;
 }
 async function page(c,hash=board){
  const p=await c.newPage();watch(p);await p.goto(url+hash);return p;
 }
 let modern;
 let c=await context({seed:{[legacy]:legacyData},mobile:true});
 try{
  const p=await page(c);assert.equal(await note(p).inputValue(),'Synthetic legacy note');
  await act(p,'lang','pl').tap();
  assert.equal(await read(p,legacy),null);assert.deepEqual(JSON.parse(await read(p)).events,[]);
  await p.reload();assert.equal(await note(p).inputValue(),'Synthetic legacy note');
  assert.equal(await p.locator('html').getAttribute('lang'),'pl');
  await act(p,'lang','en').tap();
  await p.evaluate(()=>{location.hash='#case/coat/report';});
  await p.locator('.assessment').waitFor();
  assert.match(await p.locator('.assessment').textContent(),/Historical assessment from the earlier archive format/);
  const historical=JSON.parse(await read(p)).progress.coat.report;
  await p.evaluate(()=>{location.hash='#case/coat/hypothesis';});
  await act(p,'confidence','moderate').tap();
  assert.deepEqual(JSON.parse(await read(p)).progress.coat.report,historical);
  await act(p,'submit').tap();await p.locator('.assessment').waitFor();
  assert.match(await p.locator('.assessment').textContent(),/Last submitted assessment/);
  modern=JSON.parse(await read(p));
  assert.equal(modern.progress.coat.report.confidence,'moderate');
 }finally{await c.close();}

 const malformed=JSON.parse(data({coat:{note:'Synthetic retained note',pins:['photo.image'],report:{hypothesis:'unknown'}},hour:{offsets:{camera:180}}}));
 malformed.events=[['read','coat','photo.image'],['assess','coat',null,[]]];
 const malformedRaw=JSON.stringify(malformed);
 c=await context({seed:{[current]:malformedRaw,[legacy]:legacyData}});
 try{
  const p=await page(c);
  await status(p,'recovery');assert.equal(await note(p).inputValue(),'Synthetic retained note');
  assert.equal(await p.locator('.connections [data-id="photo.image"]').count(),0);
  await act(p,'lang','ru').click();assert.equal(await read(p),malformedRaw);
  await p.evaluate(()=>{location.hash='#case/coat/report';});
  await p.locator('.case-page[data-screen=report]').waitFor();assert.equal(await p.locator('.assessment').count(),0);
  await p.evaluate(()=>{location.hash='#case/hour/map';});
  const pin=p.locator('#map-canvas .map-pin[data-id="hour.camera"]');
  await pin.waitFor();
  const through=p.locator('[data-input=map-through]');
  await through.fill('1440');assert.equal(await pin.count(),0);
  await through.fill(await through.getAttribute('max'));await pin.waitFor();
  await act(p,'lang','en').click();await pin.waitFor();
  await act(p,'storage-replace').click();await p.keyboard.press('Escape');
  assert.equal(await read(p),malformedRaw);assert.equal(await read(p,legacy),legacyData);
  await act(p,'storage-replace').click();await act(p,'yes').click();
  const recovered=JSON.parse(await read(p));
  assert.equal(recovered.progress.coat.note,'Synthetic retained note');assert.deepEqual(recovered.events,[]);
  assert.equal(recovered.progress.coat.report,null);assert.equal(await read(p,legacy),null);
  await p.reload();await pin.waitFor();
  await p.evaluate(()=>{location.hash='#beyond';});await p.locator('.documentary .support-resources').waitFor();
 }finally{await c.close();}

 const repeated=structuredClone(modern);
 repeated.events.unshift(['skip','coat']);
 for(const id of ['photo','identity','hour','december']){
  repeated.progress[id].skipped=true;
  repeated.events.push(['skip',id]);
 }
 repeated.progress.coat.skipped=true;
 repeated.events.push(['skip','coat']);
 c=await context({seed:{[current]:JSON.stringify(repeated)}});
 try{
  const p=await page(c,'#review/gaps');
  const coat=p.locator('.trace-rows > li').filter({hasText:'The Unclaimed Coat'});
  const citation=coat.locator('.trace-references .mono');
  await coat.locator('summary').click();
  assert.equal(await citation.textContent(),`#${repeated.events.length}`);
  await p.reload();
  assert.equal(await citation.textContent(),`#${repeated.events.length}`);
  assert.deepEqual(JSON.parse(await read(p)).events,repeated.events);
 }finally{await c.close();}

 modern.events.push(['assess','coat',null,[]]);
 c=await context({seed:{[current]:JSON.stringify(modern)}});
 try{
  const p=await page(c,'#case/coat/report');
  await status(p,'recovery');await p.locator('.assessment').waitFor();
  assert.match(await p.locator('.assessment').textContent(),/submission could not be verified and does not complete this file/);
 }finally{await c.close();}

 const original=data({coat:{note:'Synthetic saved note'}});
 c=await context({seed:{[current]:original},fail:{getItem:true}});
 try{
  const p=await page(c,'#methods');await status(p,'unavailable');
  await p.evaluate(()=>{window.archiveFixtureFailures.getItem=false;});
  await act(p,'lang','pl').click();assert.equal(await read(p),original);
  await act(p,'storage-retry').click();await act(p,'yes').click();
  await p.evaluate(()=>{location.hash='#case/coat/board';});
  assert.equal(await note(p).inputValue(),'Synthetic saved note');
  assert.equal(await read(p),original);
 }finally{await c.close();}

 const futureLegacy=JSON.stringify({version:500,note:'Synthetic future archive'});
 c=await context({seed:{[current]:original,[legacy]:futureLegacy}});
 try{
  const p=await page(c);
  const notices=[];
  for(const lang of ['en','pl','ru']){
   await act(p,'lang',lang).click();
   await note(p).fill(`Synthetic protected-copy edit ${lang}`);
   await status(p,'legacyProtected');
   assert.equal(await act(p,'storage-retry').count(),0);
   notices.push(await p.locator('#archive-storage [role="status"]').textContent());
   await p.reload();
   await status(p,'legacyProtected');
   assert.equal(await act(p,'storage-retry').count(),0);
   assert.equal(await note(p).inputValue(),`Synthetic protected-copy edit ${lang}`);
   assert.equal(await read(p,legacy),futureLegacy);
  }
  assert.equal(new Set(notices).size,3);
  assert(notices.every(text=>text.trim().length>0));
 }finally{await c.close();}

 c=await context({seed:{[current]:original,[legacy]:legacyData},fail:{setItem:true}});
 try{
  const p=await page(c);await note(p).fill('Synthetic unsaved change');
  await status(p,'unsaved');assert.equal(await read(p),original);
  await p.evaluate(()=>{window.archiveFixtureFailures.setItem=false;});
  await act(p,'storage-retry').click();assert.equal(JSON.parse(await read(p)).progress.coat.note,'Synthetic unsaved change');
  // Give the deletion path both formats in its observed snapshot.
  await p.evaluate(({key,value})=>localStorage.setItem(key,value),{key:legacy,value:legacyData});
  await p.reload();await note(p).waitFor();
  await p.evaluate(()=>{window.archiveFixtureFailures.removeItem=true;location.hash='#methods';});
  await act(p,'delete').click();await act(p,'yes').click();
  await status(p,'deletionIncomplete');assert.equal(await read(p,legacy),null);assert.notEqual(await read(p),null);
  await p.evaluate(()=>{window.archiveFixtureFailures.removeItem=false;});
  await act(p,'delete').filter({hasText:'Retry deletion'}).click();await act(p,'yes').click();
  await status(p,'deleted');assert.equal(await read(p),null);
 }finally{await c.close();}

 c=await context();
 try{
  const left=await page(c,'#methods');
  await left.evaluate(key=>localStorage.setItem(key,'{'),current);
  await left.reload();await status(left,'recovery');
  const writer=await page(c,'#methods');
  await act(left,'storage-replace').click();
  await writer.evaluate(({key,value})=>localStorage.setItem(key,value),{key:current,value:original});
  await status(left,'external');
  await act(left,'yes').click();
  assert.equal(await read(writer),original);
 }finally{await c.close();}

 c=await context();
 try{
  const left=await page(c,'#methods');
  await left.evaluate(({key,value})=>localStorage.setItem(key,value),{key:current,value:original});
  await left.reload();
  const stale=await page(c);
  await note(stale).waitFor();
  await left.evaluate(()=>{location.hash='#case/coat/board';});
  await note(left).fill('Synthetic newer edit');
  await status(stale,'external');
  await note(stale).fill('Synthetic stale edit');
  assert.equal(JSON.parse(await read(left)).progress.coat.note,'Synthetic newer edit');
  await act(stale,'storage-reload').click();await act(stale,'yes').click();
  assert.equal(await note(stale).inputValue(),'Synthetic newer edit');
  await left.evaluate(()=>{location.hash='#methods';});
  await act(left,'delete').click();await act(left,'yes').click();
  await status(left,'deleted');await status(stale,'external');
  await note(stale).fill('Synthetic resurrection attempt');
  await stale.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal(await read(left),null);
 }finally{await c.close();}
};
