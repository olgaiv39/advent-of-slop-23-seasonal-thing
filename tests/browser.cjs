const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const archiveJourney=require('./browser-archive.cjs');
const url=process.env.PLAY_URL || 'http://127.0.0.1:4173/advent-of-slop-23-seasonal-thing/';
const capture=process.env.CAPTURE==='1';
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('river-archive-v2')));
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
 const fits=async page=>{
  const state=await page.evaluate(()=>({lang:document.documentElement.lang,route:location.hash,width:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert(state.scroll<=state.width,JSON.stringify(state));
 };
 const nav=async(p,id,screen='evidence')=>{await p.evaluate(hash=>location.hash=hash,`#case/${id}/${screen}`);await visible(p,`.case-page[data-case="${id}"][data-screen="${screen}"]`);};
 const section=async(p,id)=>{
  await p.locator(`[data-review-record="${id}"]`).click();
  await visible(p,`[data-review-record="${id}"][aria-current="page"]`);
 };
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
  await p.locator('.opening-actions .primary').click();await visible(p,'dialog[open]');
  assert.match(await p.locator('dialog').textContent(),/possible suicide/);
  await act(p,'yes').click();await visible(p,'.case-row');
  assert.equal(await p.locator('.case-row').count(),5);
  assert.equal(await p.locator('a[href^="#review"]').count(),0);
  await p.evaluate(()=>location.hash='#review/returns');await visible(p,'.index-page');
  assert.equal(await p.locator('.investigator-page').count(),0);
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
    const before=(await read(p)).events;
    await p.reload({waitUntil:'networkidle'});assert.deepEqual((await read(p)).events,before);
    for(const name of names.filter(name=>name!=='coat.witness'))await act(p,'record',name).first().click();
    if(id==='coat'){
      const afterOpen=(await read(p)).events;
      await act(p,'record','coat.contact').first().click();assert.deepEqual((await read(p)).events,afterOpen);
      await p.locator('.crumb a[href="#archive"]').click();await visible(p,'.index-page');
      assert.deepEqual((await read(p)).events.at(-1),['leave','coat']);
      await nav(p,id);
      await act(p,'record','coat.transport').first().click();await act(p,'exclude','coat.transport').click();
    }
    for(const name of pair){await act(p,'record',name).first().click();await act(p,'pin',name).click();}
    if(id==='photo'){
      await act(p,'record','photo.image').first().click();
      await act(p,'zoom','photo.image').click();await visible(p,'#zoom-img');
      await p.locator('[data-input="photo-zoom"]').fill('2');
      assert.equal(await p.locator('#zoom-img').evaluate(el=>el.style.width),'200%');
      await p.keyboard.press('Escape');
      await p.locator('.weather-source summary').first().click();
      assert.match(await p.locator('[data-weather=model]').innerText(),/15:00.*100%/s);
      await p.locator('.weather-source summary').last().click();
      assert.match(await p.locator('[data-weather=station]').innerText(),/15:00 \/ 14:00/);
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
      await act(p,'environment','hour').click();
    }
    await act(p,'sort',id).click();
    if(id==='hour')await snap(p,'timeline');
    await p.locator('.tabs a[href$="/hypothesis"]').click();await visible(p,'.theory');
    if(id==='coat'){
      await act(p,'hypothesis','coat.one').click();await nav(p,id);
      await act(p,'record','coat.intake').first().click();await nav(p,id,'hypothesis');
    }
    await act(p,'hypothesis',theory).click();
    for(const need of needs)await p.locator(`select[data-change="stance"][data-id="${need}"]`).selectOption('support');
    if(id==='coat')await act(p,'confidence','reserved').click();
    await act(p,'confidence',confidence).click();await act(p,'submit').click();
    await visible(p,'.assessment');
    const state=await read(p);
    assert.equal(state.progress[id].report.judgment,'grounded');
    for(const lang of ['pl','ru','en']){
      await act(p,'lang',lang).click();
      assert.equal(await p.locator('html').getAttribute('lang'),lang);
      assert.deepEqual((await read(p)).progress,state.progress);
      assert.deepEqual((await read(p)).events,state.events);
      if(id==='photo'){
        const download=p.waitForEvent('download');await act(p,'download',id).click();const file=await download;
        assert.equal(file.suggestedFilename(),`river-photo-${lang}.png`);
        const png=await fs.readFile(await file.path());
        assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      }
    }
    if(id==='december'){
      const download=p.waitForEvent('download');await act(p,'download',id).click();const file=await download;
      const png=await fs.readFile(await file.path());
      assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),1000);
      if(capture&&id==='december')await file.saveAs('qa-output/investigation-report.png');
    }
    if(id==='coat'){
      assert.deepEqual(state.progress.coat.report.excluded,['coat.transport']);
      assert.deepEqual(state.events.at(-1),['assess','coat',['coat.witness'],[]]);
      await nav(p,id);await act(p,'record','coat.witness').first().click();
    }
    if(id==='hour'){
      await p.locator('.crumb a[href="#archive"]').click();await visible(p,'.investigator-row');
      assert.equal(await p.locator('.case-row').count(),6);
      await p.locator('.investigator-row').click();await visible(p,'.investigator-page[data-stage=partial]');
      assert.equal(await p.locator('[data-review-record]').count(),1);
      assert.equal(await act(p,'answer').count(),0);
      await snap(p,'spoiler-file-06-provisional');
    }
  }
  const state=await read(p);await p.reload({waitUntil:'networkidle'});assert.deepEqual((await read(p)).progress.december.report,state.progress.december.report);
  assert.equal((await read(p)).progress.december.note,state.progress.december.note);
  assert.deepEqual((await read(p)).events,state.events);
  await p.evaluate(()=>location.hash='#review');await visible(p,'.investigator-page[data-stage=complete]');
  assert.equal(await p.locator('[data-review-record]').count(),7);
  await section(p,'returns');await visible(p,'.trace-source');
  assert.match(await p.locator('.review-document').textContent(),/was reopened \d+ times?\./);
  await p.locator('.trace-source summary').first().click();
  assert.match(await p.locator('.trace-references').first().innerText(),/#\d+ · Record opened/);
  await snap(p,'spoiler-file-06-inventory');
  await section(p,'theories');await visible(p,'.trace-source');
  await p.locator('.trace-source summary').first().click();
  assert.match(await p.locator('.review-document').textContent(),/previous logged action.*Property receipt/);
  await section(p,'gaps');await visible(p,'.trace-rows');
  assert.match(await p.locator('.review-document').textContent(),/First examined after an assessment.*Statement at the bench/s);
  assert.match(await p.locator('.review-document').textContent(),/Deliberately set aside.*Ticket validation/s);
  for(const lang of ['pl','ru','en']){
    await act(p,'lang',lang).click();assert.deepEqual((await read(p)).events,state.events);
    assert.equal(await act(p,'answer').count(),4);
  }
  const responses=new Set();
  for(const answer of ['understand','describe','less','uncertain']){
    await act(p,'answer',answer).click();responses.add(await p.locator('.question-result p').textContent());
  }
  assert.equal(responses.size,4);
  await p.locator('.question-result a').click();await visible(p,'.ending');
  assert.match(await p.locator('.ending').textContent(),/We reconstructed every minute of their last known day/);
  await p.locator('.ending a[href="#beyond"]').click();await visible(p,'.documentary');
  assert.match(await p.locator('.documentary-lead').textContent(),/All five investigations were fictional/);
  assert.equal(await p.locator('.documentary img,.documentary canvas,[data-act=sound]').count(),0);
  assert.equal(await p.locator('.support-resources a[target="_blank"]').count(),3);
  assert.deepEqual((await read(p)).events,state.events);
  await snap(p,'beyond-the-archive');
  await p.setViewportSize({width:390,height:844});
  for(const lang of ['pl','ru','en']){
    await act(p,'lang',lang).click();await fits(p);
  }
  await snap(p,'beyond-mobile');
  await p.evaluate(()=>location.hash='#review/returns');await visible(p,'.investigator-page');
  for(const lang of ['pl','ru','en']){
    await act(p,'lang',lang).click();await fits(p);
  }
  await snap(p,'spoiler-file-06-mobile');
  await p.setViewportSize({width:1440,height:900});
  await p.evaluate(()=>location.hash='#methods');await visible(p,'.methods-page');
  await p.locator('.methods-page a[href="#beyond"]').click();await visible(p,'.documentary');
  await p.locator('.documentary a[href="#methods"]').click();await visible(p,'.methods-page');
  const sound=act(p,'sound');await sound.click();await p.locator('[data-act=sound][aria-pressed=true]').waitFor();await sound.click();
  const badge=p.locator('advent-badge');assert.equal(await badge.getAttribute('day'),'23');
  await badge.getByText('Share',{exact:true}).click();
  assert(await badge.getByText(/Copy/).count()||await badge.getByText(/LinkedIn/).count());
  await p.evaluate(()=>localStorage.setItem('river-archive-v1','{}'));
  await p.reload({waitUntil:'networkidle'});await visible(p,'.methods-page');
  await act(p,'delete').click();await act(p,'yes').click();await visible(p,'.opening');
  assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('river-archive'))),[]);
  await p.close();
  for(const [width,height] of [[1280,800],[768,1024],[390,844],[375,667]]){
    const mobile=width<500;
    const q=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});watch(q);
    if(width===375){
      await q.goto(url+'#methods',{waitUntil:'networkidle'});await visible(q,'.methods-page');
      await q.locator('.methods-page a[href="#beyond"]').tap();await visible(q,'.documentary');
      assert.equal(await q.locator('dialog[open]').count(),0);assert.equal(await read(q),null);
    }
    await q.goto(url+'#case/coat/evidence',{waitUntil:'networkidle'});await visible(q,'dialog[open]');
    await act(q,'yes').click();await visible(q,'.document');
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390)await snap(q,'mobile');
    await q.locator('.tabs a[href$="/map"]').click();await visible(q,'#map-canvas svg');
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await act(q,'skip','coat').click();await act(q,'yes').click();await visible(q,'.case-row');
    assert.equal((await read(q)).progress.coat.skipped,true);
    assert.deepEqual((await read(q)).events,[['skip','coat']]);
    if(width===390){
      for(const [id] of tours.slice(1)){
        await nav(q,id);
        if(id==='photo'){
          await fits(q);
          for(const summary of await q.locator('.weather-source summary').all()){
            await summary.evaluate(el=>el.scrollIntoView({block:'center'}));
            await summary.tap();
          }
          await fits(q);
          assert.equal(await q.locator('.weather-source[open]').count(),2);
        }
        await act(q,'skip',id).click();await act(q,'yes').click();await visible(q,'.index-page');
      }
      await q.locator('.investigator-row').click();await visible(q,'.investigator-page[data-stage=complete]');
      await section(q,'gaps');await visible(q,'.trace-rows');
      assert.equal(await q.locator('.trace-rows > li').count(),5);
      assert.doesNotMatch(await q.locator('.review-document').textContent(),/Unexamined|First examined/);
      await act(q,'answer','describe').click();await q.locator('.question-result a').click();await visible(q,'.ending');
    }
    if(width===375){
      await q.evaluate(()=>{
        localStorage.removeItem('river-archive-v2');
        localStorage.setItem('river-archive-v1',JSON.stringify({version:1,lang:'pl',notice:true,last:'coat',
          progress:{coat:{note:'Wcześniejsza notatka',opened:{'coat.inventory':9},pins:['coat.inventory']}}}));
        location.hash='#case/coat/board';
      });
      await q.reload({waitUntil:'networkidle'});await visible(q,'#notes');
      assert.equal(await q.locator('#notes').inputValue(),'Wcześniejsza notatka');
      await act(q,'lang','ru').tap();assert.deepEqual((await read(q)).events,[]);
      assert.equal(await q.evaluate(()=>localStorage.getItem('river-archive-v1')),null);
    }
    await q.close();
  }
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    const mobile=viewport.width<500;
    const q=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});watch(q);
    await q.goto(url);
    await visible(q,'.opening h1');
    for(const lang of ['en','pl','ru']){
      await act(q,'lang',lang).click();
      const layout=await q.locator('.opening').evaluate(opening=>{
        const status=opening.querySelector(':scope > #archive-storage');
        const heading=opening.querySelector('h1');
        const height=status.getBoundingClientRect().height;
        const headingTop=()=>heading.getBoundingClientRect().top-opening.getBoundingClientRect().top;
        const actual=headingTop();
        const next=status.nextSibling;
        const previousRows=opening.style.gridTemplateRows;

        // Compare with the original three in-flow items in this same viewport.
        status.remove();
        opening.style.gridTemplateRows='auto 1fr auto';
        try{return {height,actual,original:headingTop()};}
        finally{
          opening.style.gridTemplateRows=previousRows;
          opening.insertBefore(status,next);
        }
      });
      const description=`${viewport.width}×${viewport.height} ${lang}`;
      assert.equal(layout.height,0,`Empty archive status occupies space at ${description}`);
      assert(Math.abs(layout.actual-layout.original)<1,`Opening heading shifted at ${description}: ${JSON.stringify(layout)}`);
    }
    await q.close();
  }
  await archiveJourney(browser,url,watch);
  assert.deepEqual(errors,[]);
  console.log('Chromium passed all five cases, source-backed behaviour, reveal milestones and skips, the documentary epilogue, all three locales, reload and reset, audio, PNG exports, Advent sharing and five viewports.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
