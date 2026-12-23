const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const production = 'https://olgaiv39.github.io/advent-of-slop-23-seasonal-thing/';
const candidate = process.env.PLAY_URL || 'http://127.0.0.1:4173/advent-of-slop-23-seasonal-thing/';
const titles = { en:'THE RIVER KEEPS NO NAMES', pl:'RZEKA NIE PAMIĘTA IMION', ru:'РЕКА НЕ ХРАНИТ ИМЁН' };
const capture = process.env.CAPTURE === '1';
const sizes = [['desktop', 1440, 900], ['compact-desktop', 1280, 800], ['tablet', 768, 1024], ['wide-mobile', 760, 900], ['mobile', 390, 844], ['small-mobile', 375, 667]];

async function metrics(page) {
  return page.locator('.opening h1').evaluate(title => {
    const style = getComputedStyle(title);
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const range = document.createRange(), lines = new Map();
    let node;
    while ((node = walker.nextNode())) {
      for (let n = 0; n < node.length; n++) {
        if (!node.textContent[n].trim()) continue;
        range.setStart(node,n);
        range.setEnd(node,n+1);
        const bounds = range.getBoundingClientRect();
        const extent = lines.get(bounds.top) || [bounds.left,bounds.right];
        lines.set(bounds.top,[Math.min(extent[0],bounds.left),Math.max(extent[1],bounds.right)]);
      }
    }
    return { title:title.textContent.replace(/\s+/g,' ').trim(), size:parseFloat(style.fontSize),
      height:parseFloat(style.lineHeight), tracking:parseFloat(style.letterSpacing), family:style.fontFamily,
      lines:[...lines.values()], available:innerWidth, scroll:document.documentElement.scrollWidth };
  });
}

(async()=>{
  await fs.mkdir('qa-output',{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
  const failed = [];
  const results = {};
  try {
    const phases = capture ? [['before',production],['after',candidate]] : [['after',candidate]];
    for (const [phase,base] of phases) {
      results[phase] = {};
      for (const [size,width,height] of sizes) {
        const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce',isMobile:width<500,hasTouch:width<500});
        page.on('pageerror', error => failed.push(error.message));
        page.on('response', response => { if(response.url().startsWith(base) && response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
        await page.goto(base,{waitUntil:'networkidle'});
        await page.locator('.opening h1').waitFor();
        const image = await page.locator('.opening').evaluate(async el => {
          const src = getComputedStyle(el).backgroundImage.match(/url\("?([^"\)]+)"?\)/)?.[1];
          const img = new Image();img.src = src;await img.decode();return img.naturalWidth;
        });
        assert(image>1000);
        for (const lang of Object.keys(titles)) {
          await page.locator(`[data-act=lang][data-id=${lang}]`).click();
          const data = await metrics(page);
          results[phase][`${size}-${lang}`] = data;
          if (phase==='after') {
            assert.equal(data.title,titles[lang]);
            assert.equal(data.lines.length,2,JSON.stringify({size,lang,data}));
            assert(data.scroll<=width && data.lines.every(([start,end])=>start>=0&&end<=width),JSON.stringify({size,lang,data}));
            assert(data.height/data.size>=1.05 && data.height/data.size<=1.12);
            if(capture && width>=1280){
              const prior=results.before[`${size}-${lang}`];
              const reduction=1-data.size/prior.size;
              assert(reduction>=.30 && reduction<=.35,JSON.stringify({size,lang,reduction}));
              assert.equal(data.family,prior.family);
              assert(data.tracking/data.size>prior.tracking/prior.size);
            }
          }
          if (capture && ['mobile','desktop'].includes(size)) await page.screenshot({path:`qa-output/${size}-${lang}-${phase}.jpg`,quality:91});
        }
        if(phase==='after'){
          await page.locator('.opening-actions .primary').click();
          await page.locator('dialog[open]').waitFor();
          await page.locator('dialog [data-act=yes]').click();
          await page.locator('.case-row').first().waitFor();
          assert.equal(await page.locator('.case-row').count(),5);
        }
        await page.close();
      }
    }
    if (capture) {
      const page = await browser.newPage({viewport:{width:1200,height:630},reducedMotion:'reduce'});
      await page.goto(candidate,{waitUntil:'networkidle'});
      await page.addStyleTag({content:'advent-badge{visibility:hidden}'});
      await page.screenshot({path:'qa-output/preview.png'});
      await page.close();
    }
    assert.deepEqual(failed,[]);
    await fs.writeFile('qa-output/hero-metrics.json',JSON.stringify(results,null,2));
    for(const [key,data] of Object.entries(results.after)) console.log(key,`${data.size}px`,`${data.lines.length} lines`,data.family);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
