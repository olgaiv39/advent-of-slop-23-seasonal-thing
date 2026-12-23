const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const url=process.env.PLAY_URL || 'http://127.0.0.1:4173/advent-of-slop-23-seasonal-thing/';
const capture=process.env.CAPTURE==='1';
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('river-archive-v1')));
const act=(page,action,id)=>page.locator(`[data-act="${action}"]${id?`[data-id="${id}"]`:''}`);
const tours=[
 ['coat','coat.separate','strong',['coat.intake','coat.transaction','coat.contact'],['coat.inventory','coat.intake']],
 ['photo','photo.separate','moderate',['photo.image','photo.exif','photo.export','photo.share'],['photo.share','photo.witness']],
 ['identity','identity.split','strong',['identity.missing','identity.intake','identity.audit','identity.reception','identity.passes'],['identity.match','identity.audit']],
 ['hour','hour.aligned','moderate',['hour.anchor','hour.camera','hour.terminal','hour.validation'],['hour.camera','hour.anchor']],
 ['december','december.unknown','reserved',['december.witness','december.correction','december.library','december.review'],['december.summary','december.witness']],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
 const errors=[];
 function watch(p){p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().startsWith(url)&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});}
 const snap=async(p,id)=>{if(capture){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`qa-output/${id}.jpg`,quality:87});}};
 const visible=(p,selector)=>p.locator(selector).first().waitFor({state:'visible'});
 const nav=async(p,id,screen='evidence')=>{await p.evaluate(hash=>location.hash=hash,`#case/${id}/${screen}`);await visible(p,`.case-page[data-case="${id}"][data-screen="${screen}"]`);};
 try{
  if(capture)await fs.mkdir('qa-output',{recursive:true});
  const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true,reducedMotion:'reduce'});watch(p);
  await p.goto(url,{waitUntil:'networkidle'});
  await visible(p,'.opening h1');
  assert.match(await p.locator('h1').textContent(),/THE RIVER/);
  const riverLoaded=await p.locator('.opening').evaluate(async el=>{
    const url=getComputedStyle(el).backgroundImage.match(/url\("?([^"\)]+)"?\)/)?.[1];
    if(!url?.endsWith('/art/river.webp'))return false;
    const image=new Image();image.src=url;await image.decode();return image.naturalWidth>1000;
  });
  assert(riverLoaded);
  await snap(p,'opening-desktop');
  if(capture){
    await p.setViewportSize({width:1200,height:630});
    const hideBadge=await p.addStyleTag({content:'advent-badge{visibility:hidden}'});
    await p.waitForTimeout(200);
    await p.screenshot({path:'qa-output/preview.png'});
    await hideBadge.evaluate(tag=>tag.remove());
    await p.setViewportSize({width:1440,height:900});
  }
  await p.locator('.opening-actions .primary').click();await visible(p,'dialog[open]');
  assert.match(await p.locator('dialog').textContent(),/possible suicide/);
  await act(p,'yes').click();await visible(p,'.case-row');
  assert.equal(await p.locator('.case-row').count(),5);
  await p.locator('.index-map .section-top a').click();await visible(p,'#map-canvas svg');
  const box=await p.locator('#map-canvas svg').getAttribute('viewBox');
  await act(p,'map-in').click();assert.notEqual(await p.locator('#map-canvas svg').getAttribute('viewBox'),box);
  await p.locator('#map-canvas').focus();await p.keyboard.press('ArrowRight');
  await act(p,'map-reset').click();assert.equal(await p.locator('#map-canvas svg').getAttribute('viewBox'),box);
  await snap(p,'warsaw-map');
  for(const [id,theory,confidence,needs,pair] of tours){
    await nav(p,id);await visible(p,'.record-row');
    const names=await p.locator('.record-row').evaluateAll(rows=>rows.map(r=>r.dataset.id));
    assert(names.length>=6);
    for(const name of names)await act(p,'record',name).first().click();
    for(const name of pair){await act(p,'record',name).first().click();await act(p,'pin',name).click();}
    if(id==='photo'){
      await act(p,'record','photo.image').first().click();
      await act(p,'zoom','photo.image').click();await visible(p,'#zoom-img');
      await p.locator('[data-input="photo-zoom"]').fill('2');
      assert.equal(await p.locator('#zoom-img').evaluate(el=>el.style.width),'200%');
      await p.keyboard.press('Escape');
      await act(p,'environment','photo').click();
      await snap(p,'evidence-workspace');
    }
    if(id==='identity'){
      await act(p,'record','identity.missing').first().click();
      await act(p,'compare','identity.missing').click();
      await p.locator('#compare-with').selectOption('identity.intake');
      assert.equal(await p.locator('dialog .comparison .facts').count(),2);
      await p.keyboard.press('Escape');
    }
    await p.locator('.tabs a[href$="/board"]').click();await visible(p,'#link-form');
    await p.locator('#link-form select[name=first]').selectOption(pair[0]);
    await p.locator('#link-form select[name=second]').selectOption(pair[1]);
    await p.locator('#link-form select[name=kind]').selectOption('contradicts');
    await p.locator('#link-form button').click();
    assert.equal(await p.locator('.connections path.contradicts').count(),1);
    await p.locator('#notes').fill('Browser-only note.');
    await p.locator('.tabs a[href$="/timeline"]').click();await visible(p,'.timeline-list');
    const order=(await read(p)).progress[id].order;
    await p.locator('.timeline-list li').first().getByRole('button',{name:'Move later'}).click();
    assert.notDeepEqual((await read(p)).progress[id].order,order);
    await act(p,'undo',id).click();assert.deepEqual((await read(p)).progress[id].order,order);
    if(id==='hour'){
      await p.locator('input[data-id=camera]').fill('-60');await p.locator('input[data-id=camera]').press('Tab');
      await p.locator('input[data-id=terminal]').fill('10');await p.locator('input[data-id=terminal]').press('Tab');
    }
    await act(p,'sort',id).click();
    if(id==='hour')await snap(p,'timeline');
    await p.locator('.tabs a[href$="/hypothesis"]').click();await visible(p,'.theory');
    await act(p,'hypothesis',theory).click();
    for(const need of needs)await p.locator(`select[data-change="stance"][data-id="${need}"]`).selectOption('support');
    await act(p,'confidence',confidence).click();await act(p,'submit').click();
    await visible(p,'.assessment');
    const state=await read(p);
    assert.equal(state.progress[id].report.judgment,'grounded');
    for(const lang of ['pl','ru','en']){
      await act(p,'lang',lang).click();
      assert.equal(await p.locator('html').getAttribute('lang'),lang);
      assert.deepEqual((await read(p)).progress,state.progress);
    }
    if(id==='photo'||id==='december'){
      const download=p.waitForEvent('download');await act(p,'download',id).click();const file=await download;
      const png=await fs.readFile(await file.path());
      assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),1000);
      if(capture&&id==='december')await file.saveAs('qa-output/investigation-report.png');
    }
  }
  const state=await read(p);await p.reload({waitUntil:'networkidle'});assert.deepEqual((await read(p)).progress.december.report,state.progress.december.report);
  assert.equal((await read(p)).progress.december.note,state.progress.december.note);
  await p.evaluate(()=>location.hash='#review');await visible(p,'.ending');
  assert.match(await p.locator('.ending').textContent(),/We reconstructed every minute of their last known day/);
  await p.evaluate(()=>location.hash='#methods');await visible(p,'.methods-page');
  const sound=act(p,'sound');await sound.click();await p.locator('[data-act=sound][aria-pressed=true]').waitFor();await sound.click();
  const badge=p.locator('advent-badge');assert.equal(await badge.getAttribute('day'),'23');
  await badge.getByText('Share',{exact:true}).click();
  assert(await badge.getByText(/Copy/).count()||await badge.getByText(/LinkedIn/).count());
  await p.close();
  for(const [width,height] of [[1280,800],[768,1024],[390,844],[375,667]]){
    const mobile=width<500;
    const q=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});watch(q);
    await q.goto(url+'#case/coat/evidence',{waitUntil:'networkidle'});await visible(q,'dialog[open]');
    await act(q,'yes').click();await visible(q,'.document');
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390)await snap(q,'mobile');
    await q.locator('.tabs a[href$="/map"]').click();await visible(q,'#map-canvas svg');
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await act(q,'skip','coat').click();await act(q,'yes').click();await visible(q,'.case-row');
    assert.equal((await read(q)).progress.coat.skipped,true);
    await q.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium passed all five playable cases, protected notice and skipping, evidence comparison and zoom, timeline ordering and clock changes, keyboard map navigation, evidence board, all three locales, persistence, audio, PNG exports, Advent sharing and five viewports.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
