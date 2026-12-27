import './style.css';
import { cases, groundTruth } from './cases';
import type { Evidence,File,Text } from './cases';
import { labels, local, langs } from './i18n';
import type { Lang,Word } from './i18n';
import { asMinutes, stamp, freshProgress, freshArchive, evaluate, chronology, openRecord, linkRecords, selectTheory, chooseConfidence, evidenceTime, sortOrder, moveOrder, undoOrder, resetOrder, reviewStage, hasSubmittedReport, finishPass, event as appendEvent } from './engine';
import type { Progress,Link } from './engine';
import { environment,environmentMetadata,weatherSource,caseWeather,era5Source,stationSource,stationSchema,imgwTerms,imgwCredit,hourlyMetadata } from './environment';
import { initialMap,mapSvg,mapSource,mapRange } from './map';
import { downloadReport } from './report';
import { Atmosphere,Snow } from './ambient';
import { editorial, answers, reopening, supportSources } from './editorial';
import { observe } from './observation';
import { investigator } from './investigator';
import type { Answer } from './engine';
import { currentKey,legacyKey,openArchive } from './archive-storage';
import { archiveCopy } from './archive-copy';
import { hypothesisId,isConfidence } from './archive-events';

const app=document.querySelector<HTMLElement>('#app')!;
const dialog=document.querySelector<HTMLDialogElement>('#dialog')!;
const audio=new Atmosphere(),snow=new Snow();
let storage=openArchive(),archive=storage.loaded.archive;
let active:File|undefined;
const selected:Record<string,string>={};
let examinedView='';
let map=initialMap(), dragId='';
let closeFocus:HTMLElement|null=null;
let decision:(()=>void)|null=null;
let gated=false;
const renderers=['summary','evidence','timeline','board','hypothesis','map','report'] as const;
type Screen=typeof renderers[number];
const w=(key:Word)=>local(archive.lang,labels[key]);
const l=(text:Text)=>local(archive.lang,text);
const edit=(key:keyof typeof editorial)=>l(editorial[key]);
const esc=(text:string)=>text.replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]!));
const asset=(id:string)=>`./art/${id}.webp`;
const riverArt=new URL('./art/river.webp',document.baseURI).href;
document.documentElement.style.setProperty('--river-art',`url("${riverArt}")`);
const route=(id:string,screen:Screen='evidence')=>`#case/${id}/${screen}`;
const go=(hash:string)=>{if(location.hash===hash)render();else location.hash=hash;};
const current=(f:File)=>archive.progress[f.id]!;
const persist=()=>{storage.save(archive);renderStorageNotice();};
const button=(caption:string,action:string,value='',css='')=>`<button type="button" class="${css}" data-act="${action}"${value?` data-id="${value}"`:''}>${esc(caption)}</button>`;
const tab=(id:Screen,f:File,screen:Screen)=>`<a href="${route(f.id,id)}" ${id===screen?'aria-current="page"':''}>${w(id)}</a>`;
const tag=(key:Word,kind='')=>`<span class="tag ${kind}">${w(key)}</span>`;
const nn=(n:number)=>String(n).padStart(2,'0');
const date=(value:string)=>new Intl.DateTimeFormat(archive.lang==='en'?'en-GB':archive.lang,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const stage=(f:File)=>{const p=current(f);return hasSubmittedReport(p)?'finished':p.skipped?'skipped':p.hypothesis||Object.keys(p.opened).length?'working':'pending';};
const badge='<span aria-hidden="true" class="mark"><i></i><i></i><i></i></span>';
const siteMark=()=>`<a class="wordmark" href="#home">${badge}<span>${w('title')}</span></a>`;
const header=(home=false,quiet=false)=>`<header class="topbar ${home?'topbar-home':''}">${siteMark()}<nav aria-label="${w('index')}" class="top-actions">
 <a href="#archive">${w('index')}</a><a href="#methods">${w('methods')}</a>
 ${quiet?'':`<button type="button" data-act="sound" class="sound-toggle" aria-pressed="${audio.active}"><span class="sound-dot"></span>${w(audio.active?'mute':'sound')}</button>`}
 <nav class="language" aria-label="${w('language')}">${langs.map(v=>`<button type="button" data-act="lang" data-id="${v}" lang="${v}" aria-pressed="${archive.lang===v}">${v.toUpperCase()}</button>`).join('')}</nav>
 </nav></header><aside id="archive-storage" class="archive-storage"><p role="status" aria-atomic="true"></p><div data-storage-actions></div></aside>`;
const footer=()=>`<footer class="footer"><span>${w('fiction')}</span><a href="#methods">${w('privacy')}</a><a href="#home">${w('exit')} ↗</a></footer>`;

function home(){
 const words=w('title').toLocaleUpperCase(archive.lang).split(' ');
 const title=[words.slice(0,2).join(' '),words.slice(2).join(' ')];
 const prev=cases.find(f=>f.id===archive.last);
 return `<div class="opening"><div class="opening-film"></div><canvas id="snow" aria-hidden="true"></canvas>${header(true)}
   <div class="opening-content"><p class="eyebrow hero-label"><span></span>${w('fiction')}</p>
   <h1>${title.map(line=>`<span>${esc(line)}</span>`).join(' ')}</h1><p class="subtitle">${w('subtitle')}</p>
   <p class="opening-line">“${w('opening')}”</p>
   <div class="opening-actions"><a class="primary" href="#archive">${w('open')} <span>↗</span></a>
   ${prev?`<a class="text-link" href="${route(prev.id)}">${w('resume')}</a>`:''}</div></div>
   <div class="opening-caption"><span>WARSZAWA</span><span class="caption-line"></span><span>52°13′ N &nbsp;·&nbsp; 21°01′ E</span></div>
 </div>`;
}
function archiveIndex(){
 const stage06=reviewStage(archive);
 return `${header()}<section class="page index-page"><div class="page-intro"><p class="eyebrow">${w('fiction')}</p><h1>${w('index')}</h1><p>${w('subtitle')}</p></div>
 <div class="index-layout"><div class="case-list">${cases.map((f,i)=>`<a class="case-row" href="${route(f.id)}">
 <span class="case-number">${nn(i+1)}</span><img src="${asset(f.image)}" alt="" loading="lazy"><div><span class="eyebrow">${date(f.date)}</span><h2>${l(f.title)}</h2><p>${l(f.person)}</p></div><div class="case-right">${tag(stage(f),stage(f))}<span aria-hidden="true">↗</span></div></a>`).join('')}
 ${stage06==='hidden'?'':`<a class="case-row investigator-row" href="#review"><span class="case-number">06</span><span class="archive-drawer" aria-hidden="true"></span><div><span class="eyebrow">${edit('subject')}</span><h2>${edit('investigator')}</h2></div><div class="case-right"><span class="tag review-stamp">${edit(stage06==='complete'?'complete':'underReview')}</span><span aria-hidden="true">↗</span></div></a>`}</div>
 <aside class="index-map"><div class="section-top"><span class="eyebrow">${w('regional')}</span><a href="#map">${w('openMap')} ↗</a></div>${mapSvg(archive.lang,initialMap())}</aside></div>
 </section>${footer()}`;
}
function caseHead(f:File,screen:Screen){
 const i=cases.indexOf(f);
 return `<nav class="crumb"><a href="#archive">← ${w('index')}</a><span>${w('case')} ${nn(i+1)} / 05</span><a href="#home">${w('exit')}</a></nav>
 <div class="case-head"><div><p class="eyebrow">${date(f.date)}</p><h1>${l(f.title)}</h1></div><div class="case-head-actions">${tag(stage(f),stage(f))}${['finished','skipped'].includes(stage(f))?'':button(w('skip'),'skip',f.id,'quiet')}</div></div>
 <nav class="tabs" aria-label="${w('case')}">${renderers.map(x=>tab(x,f,screen)).join('')}</nav>`;
}
function dossier(f:File){
 return `<section class="document dossier"><img class="dossier-art" src="${asset(f.image)}" alt=""><div class="paper-copy">${tag('fictionEvidence')}<h2>${w('brief')}</h2><p class="lead">${l(f.intro)}</p><dl class="facts"><dt>${w('person')}</dt><dd>${l(f.person)}</dd><dt>${w('question')}</dt><dd>${l(f.question)}</dd></dl>
 <a class="primary" href="${route(f.id)}">${w('evidence')} ↗</a> ${button(w('restart'),'restart',f.id,'quiet')}</div></section>`;
}
function marginalia(f:File){
 const {reads}=observe(archive), most=f.evidence.reduce((record,e)=>(reads.get(e.id)?.length??0)>(reads.get(record.id)?.length??0)?e:record);
 const count=reads.get(most.id)?.length??0;
 return `<aside class="marginalia"><p class="eyebrow"><span class="indicator"></span>${w('observe')}</p><p class="system-fragment">${l(f.pattern)}</p><div class="marginal-rule"></div>
 <p class="eyebrow">${w('observation')}</p>
 ${count>=2?`<p>${reopening(archive.lang,l(most.title),count-1)}</p>`:`<p>${w('readerHint')}</p>`}
 <a href="#methods">${w('privacy')} ↗</a></aside>`;
}
function fields(e:Evidence){return e.fields?`<dl class="facts field-grid">${e.fields.map(([label,value])=>`<dt>${l(label)}</dt><dd>${l(value)}</dd>`).join('')}</dl>`:'';}
function weatherCard(f:File,p:Progress){
 const e=environment[f.date];if(!e)return '';
 const format=new Intl.NumberFormat(archive.lang,{maximumFractionDigits:1,minimumFractionDigits:1}), hour=caseWeather[f.id];
 const modelNum=(n:number)=>format.format(n), vis=new Intl.NumberFormat(archive.lang);
 const context=f.id==='photo'?'photoContext':'hourContext';
 return `<section class="weather-card"><div class="doc-eyebrow">${tag('verified','confirmed')}<span class="tag">${edit('daylightSource')}</span></div><h2>${w('weather')}</h2>
  <div class="weather-values"><span>${w('sunrise')} <b>${e.rise}</b></span><span>${w('sunset')} <b>${e.set}</b></span>
  <span>${w('daylight')} <b>${asMinutes(e.set)-asMinutes(e.rise)} min</b></span><span>${w('temperature')} <b>${format.format(e.low)} / ${format.format(e.high)} °C</b></span></div>
  <p>${w('weatherNote')}</p>
  ${hour?`<p class="weather-context">${edit(context)}</p>
  <details class="weather-source"><summary>${edit('modelHour')} · ERA5</summary><table data-weather="model"><caption>${edit('modelHour')} · CET</caption><thead><tr><th scope="col">CET</th><th scope="col">${edit('precip')}</th><th scope="col">${edit('snow')}</th><th scope="col">${edit('wind')}</th><th scope="col">${edit('cloud')}</th></tr></thead><tbody>
  ${hour.model.map(v=>`<tr><th scope="row">${v.cet}</th><td>${modelNum(v.precip)} mm</td><td>${modelNum(v.snow)} cm</td><td>${modelNum(v.wind)} km/h · ${v.direction}°</td><td>${v.cloud}%</td></tr>`).join('')}</tbody></table><p>${edit('previousHour')}</p></details>
  <details class="weather-source"><summary>${edit('stationMeasure')} · Warszawa-Okęcie</summary><table data-weather="station"><caption>${edit('observations')} · ${hourlyMetadata.station.name}</caption><thead><tr><th scope="col">CET / UTC</th><th scope="col">${edit('visibility')}</th><th scope="col">${edit('wind')}</th></tr></thead><tbody>
  ${hour.station.map(v=>`<tr><th scope="row">${stamp(asMinutes(v.utc)+60)} / ${v.utc}</th><td>${vis.format(v.visibility)} m</td><td>${v.wind} m/s · ${v.direction}°</td></tr>`).join('')}</tbody></table><p>${edit('stationNote')}</p><p class="source-credit" lang="pl">${imgwCredit}</p></details>`:''}
  <a href="#methods">${w('licence')} ↗</a>
  ${hour?`<div class="weather-action">${button(w(p.environment?'weatherUsed':'weatherUse'),'environment',f.id,'quiet')}</div>`:''}</section>`;
}
function evidence(f:File,p:Progress){
 const idx=Math.max(0,f.evidence.findIndex(v=>v.id===selected[f.id])),e=f.evidence[idx]!;
 const next=f.evidence[idx+1];
 return `<div class="workspace"><aside class="record-list"><div class="section-top"><span class="eyebrow">${w('records')}</span><span class="mono">${Object.keys(p.opened).length}/${f.evidence.length}</span></div>
 <div role="list">${f.evidence.map((v,i)=>`<button class="record-row ${v.id===e.id?'selected':''}" type="button" data-act="record" data-id="${v.id}" aria-current="${v.id===e.id?'true':'false'}">
 <span class="record-num">${nn(i+1)}</span><span><small>${w(v.kind)}</small><b>${l(v.title)}</b></span><span class="read-dot ${p.opened[v.id]?'seen':''}" aria-label="${p.opened[v.id]?w('coverage'):w('unread')}"></span></button>`).join('')}</div>
 <a class="folder-link" href="${route(f.id,'summary')}">${w('brief')} ↗</a></aside>
 <div class="evidence-center"><article class="document" aria-label="${w('reader')}">
 <div class="doc-eyebrow">${tag('fictionEvidence')}${tag(e.status,e.status)}<span class="mono">${nn(idx+1)} / ${nn(f.evidence.length)}</span></div>
 <h2>${l(e.title)}</h2>${e.time?`<p class="doc-time">${e.time}${e.clock?' · '+w('raw'):' CET'}</p>`:''}
 ${e.image?`<button class="photo-button" type="button" data-act="zoom" data-id="${e.id}" aria-label="${w('zoom')}"><img src="${asset(e.image)}" alt="${l(e.title)}"><span>${w('zoom')} ⊕</span></button>`:''}
 <p class="record-body">${l(e.body)}</p>${fields(e)}
 <div class="doc-actions">${!p.opened[e.id]?button(edit('mark'),'record',e.id,'quiet'):''}${button(w(p.pins.includes(e.id)?'unpin':'pin'),'pin',e.id,'quiet')}${button(w('compare'),'compare',e.id,'quiet')}${p.opened[e.id]?button(edit(p.excluded.includes(e.id)?'include':'exclude'),'exclude',e.id,'quiet'):''}${next?button(w('next')+' →','record',next.id,'quiet'):''}</div></article>
 ${['photo','hour'].includes(f.id)?weatherCard(f,p):''}</div>${marginalia(f)}</div>`;
}
function times(f:File,p:Progress){
 return `<div class="time-layout"><section class="panel timeline-panel"><div class="section-top"><div><p class="eyebrow">${w('model')}</p><h2>${w('timeline')}</h2></div><span class="mono">CET · UTC+01:00</span></div>
 <p class="panel-note">${w('timelineIntro')}</p>${p.orderNeedsReview?`<p class="panel-note">${l(archiveCopy.orderReview)}</p>`:''}<div class="toolbar">${button(w('sort'),'sort',f.id,'quiet')}${button(w('undo'),'undo',f.id,'quiet')}${button(w('reset'),'reset-order',f.id,'quiet')}</div>
 <ol class="timeline-list">${chronology(f,p).map((e,i)=>{
  const at=evidenceTime(e,p.offsets);
  return `<li draggable="true" data-timeline-id="${e.id}" class="${e.status}"><span class="time-chip">${at===null?'—':stamp(at)}</span>
    <div><button type="button" data-act="record" data-id="${e.id}" class="line-button">${l(e.title)}</button><small>${w(e.status)}${e.clock?' · '+w('raw')+' '+e.time:''}</small></div>
    <div class="time-arrows"><button type="button" data-act="order-up" data-id="${e.id}" aria-label="${w('up')}" ${i===0?'disabled':''}>↑</button><button type="button" data-act="order-down" data-id="${e.id}" aria-label="${w('down')}" ${i===p.order.length-1?'disabled':''}>↓</button></div>
  </li>`;
 }).join('')}</ol><a class="text-link" href="${route(f.id,'map')}">${w('openMap')} ↗</a></section>
 <div class="time-aside">${f.clocks?`<section class="panel"><div class="section-top"><h2>${w('offset')}</h2></div>
 ${f.clocks.map(c=>`<label class="offset-control">${l(c.name)}<span><button type="button" data-act="offset-down" data-id="${c.id}" aria-label="${w('down')}">−</button><input data-change="offset" data-id="${c.id}" type="number" step="1" min="-180" max="180" value="${p.offsets[c.id]??0}"><button type="button" data-act="offset-up" data-id="${c.id}" aria-label="${w('up')}">+</button></span></label>`).join('')}${button(w('clearOffset'),'clear-offset',f.id,'quiet')}</section>`:''}
 ${weatherCard(f,p)}</div></div>`;
}
function board(f:File,p:Progress){
 const position=(id:string)=>{const i=Math.max(0,p.pins.indexOf(id));return [170+(i%3)*275,64+Math.floor(i/3)*130];};
 const opts=p.pins.map(id=>`<option value="${id}">${l(f.evidence.find(e=>e.id===id)!.title)}</option>`).join('');
 const rows=Math.max(1,Math.ceil(p.pins.length/3));
 return `<div class="board-layout"><section class="panel"><div class="section-top"><h2>${w('board')}</h2>${tag('inference')}</div><p class="panel-note">${w('boardIntro')}</p>
 ${p.pins.length?`<svg class="connections" role="group" aria-label="${w('board')}" viewBox="0 0 900 ${rows*130}">
 <defs><pattern id="board-grid" width="21" height="21" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#46606e"/></pattern></defs>
 <rect width="900" height="${rows*130}" fill="url(#board-grid)"/>
 ${p.links.map(link=>{const [x,y]=position(link.a),[xx,yy]=position(link.b);return `<path class="${link.type}" d="M${x},${y} Q${(x!+xx!)/2},${Math.min(y!,yy!)-40} ${xx},${yy}"/>`;}).join('')}
 ${p.pins.map(id=>{const [x,y]=position(id);const e=f.evidence.find(e=>e.id===id)!;const title=l(e.title);return `<g transform="translate(${x} ${y})" tabindex="0" role="button" data-act="record" data-id="${id}" aria-label="${esc(title)}"><rect x="-116" y="-25" width="232" height="50" rx="1"/><circle cx="-98" r="4"/><text x="-84" y="6">${esc(title.length>23?title.slice(0,22)+'…':title)}</text></g>`;}).join('')}</svg>`:`<p class="empty">${w('boardEmpty')}</p>`}
 ${p.pins.length>1?`<form class="connection-form" id="link-form"><label>${w('from')}<select name="first">${opts}</select></label><label>${w('to')}<select name="second">${opts}</select></label>
 <label>${w('type')}<select name="kind"><option value="supports">${w('supported')}</option><option value="contradicts">${w('contradicts')}</option></select></label><button class="primary" type="submit">${w('connect')}</button></form>`:''}
 <ul class="link-list">${p.links.map((link,i)=>`<li><span>${l(f.evidence.find(e=>e.id===link.a)!.title)} · ${w(link.type==='supports'?'supported':'contradicts')} · ${l(f.evidence.find(e=>e.id===link.b)!.title)}</span>${button(w('remove'),'remove-link',String(i),'quiet')}</li>`).join('')}</ul></section>
 <aside class="panel notes"><label for="notes"><h2>${w('notes')}</h2></label><p class="panel-note">${w('noteHint')}</p><textarea id="notes" data-input="notes" maxlength="4000">${esc(p.note)}</textarea></aside></div>`;
}
function hypothesis(f:File,p:Progress){
 const selected=f.hypotheses.find(h=>h.id===p.hypothesis);
 return `<div class="theory-layout"><section class="panel"><div class="section-top"><h2>${w('hypothesis')}</h2>${tag('inference')}</div><p class="panel-note">${w('hypothesisIntro')}</p>
 <div class="theories">${f.hypotheses.map(h=>`<button data-act="hypothesis" data-id="${h.id}" class="theory" aria-pressed="${h.id===p.hypothesis}"><strong>${l(h.title)}</strong><span>${l(h.detail)}</span></button>`).join('')}</div>
 <fieldset class="confidence"><legend>${w('confidence')}</legend>${(['reserved','moderate','strong'] as const).map(conf=>`<button type="button" data-act="confidence" data-id="${conf}" aria-pressed="${p.confidence===conf}">${w(conf)}</button>`).join('')}</fieldset>
 <button type="button" data-act="submit" class="primary" ${!selected?'disabled':''}>${w('submit')} ↗</button></section>
 <section class="panel"><h2>${w('evidence')}</h2>
 ${p.excluded.length?`<p class="panel-note">${edit('offReview')}</p>`:''}
 ${selected?`<ul class="stance-list">${f.evidence.filter(e=>p.opened[e.id]&&!p.excluded.includes(e.id)).map(e=>`<li><button type="button" class="line-button" data-act="record" data-id="${e.id}">${l(e.title)}</button>
 <select data-change="stance" data-id="${e.id}" aria-label="${esc(l(e.title))}"><option value="">${w('neutral')}</option><option value="support" ${p.positions[selected.id]?.[e.id]==='support'?'selected':''}>${w('supported')}</option><option value="challenge" ${p.positions[selected.id]?.[e.id]==='challenge'?'selected':''}>${w('challenge')}</option></select></li>`).join('')}</ul>`:`<p class="empty">${w('noAssessment')}</p>`}</section></div>`;
}
function mapView(f?:File,p?:Progress){
 const range=f?mapRange(f):null;
 return `<div class="map-page"><section class="panel map-panel"><div class="section-top"><div><p class="eyebrow">${w('model')}</p><h2>${w('map')}</h2></div><div class="toolbar map-buttons">${button('−','map-out','','quiet')}${button('+','map-in','','quiet')}${button(w('resetView'),'map-reset','','quiet')}</div></div>
 <div id="map-canvas">${mapSvg(archive.lang,map,f,p)}</div>
 <div class="map-controls">${f?`<label><input type="checkbox" data-change="uncertain" ${map.uncertain?'checked':''}>${w('uncertain')}</label><label><input type="checkbox" data-change="travel" ${map.travel?'checked':''}>${w('travel')}</label><label>${w('through')} <output>${map.through===null?w('allTimes'):stamp(map.through)}</output><input data-input="map-through" type="range" min="${range!.min}" max="${range!.all}" step="1" value="${map.through??range!.all}"></label>`:''}</div>
 <p class="panel-note">${w('mapIntro')}</p><p class="source-credit">${l(mapSource)}</p></section></div>`;
}
function report(f:File,p:Progress){
 const r=p.report;
 if(!r)return `<section class="panel"><h2>${w('report')}</h2><p>${w('noAssessment')}</p><a href="${route(f.id,'hypothesis')}">${w('hypothesis')} ↗</a></section>`;
 const h=f.hypotheses.find(h=>h.id===r.hypothesis)!;
 const reference=f.hypotheses.find(h=>h.id===groundTruth[f.id])!;
 const linkText=[...f.relations.filter(l=>r.links.includes(l.id)).map(x=>l(x.detail)),...f.evidence.filter(e=>r.contradictions.includes(e.id)).map(x=>w('challenge')+' · '+l(x.title))].map(x=>`<li>${x}</li>`).join('');
 const gaps=[
   ...(!r.alignment?[w('clockGap')]:[]),
   ...(!r.calibrated?[w('confidenceGap')]:[]),
   ...(['hour','photo'].includes(f.id)&&!r.sequence?[w('orderGap')]:[]),
   ...(f.id==='photo'&&!r.context?[w('contextGap')]:[]),
   ...(!f.relations.some(x=>x.type==='contradicts'&&r.links.includes(x.id))&&r.contradictions.length===0?[w('contradictionGap')]:[]),
 ];
 const snapshot=p.reportVerified===false?'unverified':r.excluded===undefined?'legacyReport':'snapshot';
 return `<article class="document assessment">${tag('inference')}<p class="panel-note">${l(archiveCopy[snapshot])}</p><h2>${w(r.judgment)}</h2><p class="lead">${w(r.judgment==='grounded'?'reportGrounded':r.judgment==='partial'?'reportPartial':'reportUnsupported')}</p>
 <dl class="facts"><dt>${w('hypothesis')}</dt><dd>${l(h.title)}</dd><dt>${w('initial')}</dt><dd>${p.initial?w(p.initial):'—'}</dd><dt>${w('final')}</dt><dd>${w(r.confidence)}</dd>
 <dt>${w('coverage')}</dt><dd>${r.coverage}/${f.evidence.length} · ${f.evidence.filter(e=>r.considered.includes(e.id)).map(e=>l(e.title)).join(' · ')}</dd><dt>${w('dependencies')}</dt><dd>${r.important}/${h.requires.length}</dd>
 <dt>${w('unsupportedNotes')}</dt><dd>${r.unsupported}</dd></dl>
 ${r.excluded?.length?`<h3>${edit('excluded')}</h3><p>${f.evidence.filter(e=>r.excluded?.includes(e.id)).map(e=>l(e.title)).join(' · ')}</p>`:''}
 ${r.missing.length?`<h3>${w('outstanding')}</h3><ul>${r.missing.map(id=>`<li>${l(f.evidence.find(e=>e.id===id)!.title)}</li>`).join('')}</ul>`:''}
 ${gaps.length?`<h3>${w('reason')}</h3><ul>${gaps.map(g=>`<li>${g}</li>`).join('')}</ul>`:''}
 <h3>${w('recognised')}</h3>${linkText?`<ul>${linkText}</ul>`:'—'}
 <h3>${w('alternatives')}</h3><ul>${f.hypotheses.filter(x=>r.alternatives.includes(x.id)).map(x=>`<li><strong>${l(x.title)}</strong> · ${l(x.detail)}</li>`).join('')}</ul>
 <h3>${w('resolution')}</h3><p><strong>${l(reference.title)}</strong></p><p>${l(f.ending)}</p><p class="paper-quote">“${l(f.human)}”</p>
 <h3>${w('missing')}</h3><p>${l(f.missing)}</p>
 ${r.context&&caseWeather[f.id]?`<h3>${edit('reportSources')}</h3><p>${edit(f.id==='photo'?'photoContext':'hourContext')}</p>`:''}
 <div class="doc-actions">${button(w('download'),'download',f.id,'primary')}<a href="${route(f.id,'hypothesis')}">${w('revise')} ↗</a><a href="#archive">${w('index')} ↗</a></div></article>`;
}
function methods(){
 return `${header()}<section class="page methods-page"><div class="page-intro"><p class="eyebrow">${w('fiction')}</p><h1>${w('methods')}</h1></div>
 <div class="methods-grid"><section class="panel"><h2>${w('privacy')}</h2><p>${w('privacyBody')}</p><p>${w('noticeBody')}</p>
 <label class="volume">${w('volume')} <input type="range" data-input="volume" min="0" max="1" step=".02" value="${audio.volume}"></label>
 ${button(w('delete'),'delete','','quiet')}<p><a class="text-link" href="#beyond">${edit('beyond')} ↗</a></p></section>
 <section class="panel"><h2>${w('licence')}</h2><p>${w('sourceNote')}</p><p>${w('weatherNote')}</p><p>${edit('weatherCoverage')}</p>
 <dl class="source-meta"><dt>${edit('daylightSource')}</dt><dd>${environmentMetadata.model} · ${environmentMetadata.timezone}</dd><dt>${edit('modelHour')}</dt><dd>${hourlyMetadata.model.name} · ${hourlyMetadata.model.grid.join(', ')} · CC BY 4.0</dd><dt>${edit('stationMeasure')}</dt><dd>${hourlyMetadata.station.name} · ${hourlyMetadata.station.position.join(' · ')} · IMGW ${hourlyMetadata.station.id}</dd></dl>
 <p>${edit('weatherOmitted')}</p><p class="source-credit" lang="pl">${imgwCredit}</p>
 <ul class="source-links"><li><a href="${weatherSource}" target="_blank" rel="noopener">Open-Meteo / ERA5-Land ↗</a></li><li><a href="${era5Source}" target="_blank" rel="noopener">Open-Meteo / ERA5 ↗</a></li><li><a href="https://open-meteo.com/en/license" target="_blank" rel="noopener">Open-Meteo · CC BY 4.0 ↗</a></li><li><a href="${stationSource}" target="_blank" rel="noopener">IMGW · Warszawa-Okęcie (ZIP) ↗</a> · <a href="${stationSchema}" target="_blank" rel="noopener">SYNOP ↗</a> · <a href="${imgwTerms}" target="_blank" rel="noopener">${w('licence')} ↗</a></li><li><a href="https://danepubliczne.imgw.pl/data/dane_pomiarowo_obserwacyjne/dane_hydrologiczne/dobowe/2023/" target="_blank" rel="noopener">IMGW · 2023 · hydrologia ↗</a></li><li><a href="https://dane.um.warszawa.pl/" target="_blank" rel="noopener">Warszawa · otwarte dane ↗</a></li><li><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors (ODbL) ↗</a></li><li><a href="https://go2warsaw.pl/wp-content/uploads/Mapa-Warszawy.pdf" target="_blank" rel="noopener">Warsaw Tourism Office ↗</a></li></ul></section></div></section>${footer()}`;
}
function ending(){
 return `${header()}<section class="ending"><div><p>${w('closing1')}</p><p>${w('closing2')}</p><div class="toolbar"><a class="primary" href="#archive">${w('replay')} ↗</a><a class="quiet" href="#beyond">${edit('beyond')} ↗</a></div></div></section>${footer()}`;
}
function documentary(){
 const link=(href:string,label:string)=>`<a href="${href}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${label} ↗</a>`;
 const support=archive.lang==='en'?supportSources.supportEn:supportSources.supportPl;
 return `${header(false,true)}<section class="documentary"><div class="documentary-inner"><p class="eyebrow">${w('methods')}</p><h1>${edit('beyond')}</h1>
  <div class="documentary-lead"><p>${edit('beyondA')}</p><p>${edit('beyondB')}</p><p>${edit('beyondC')}</p></div>
  <section class="support-resources"><h2>${edit('resources')}</h2><div class="support-columns">
  <div><h3>${edit('support')}</h3><p>${edit('supportBody')}</p><p>${link(support,edit('supportLink'))}</p><p>${link(supportSources.itaka,'zaginieni.pl')}</p></div>
  <div><h3>${edit('police')}</h3><p>${edit('policeBody')}</p><p>${link(supportSources.police,edit('policeLink'))}</p></div>
  </div></section><p class="independent">${edit('independent')}</p><a href="#methods">← ${w('methods')}</a></div></section>${footer()}`;
}

function showModal(title:string,html:string,onYes?:()=>void){
 if(!dialog.open)closeFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
 decision=onYes??null;
 dialog.innerHTML=`<div class="dialog-top"><h2 id="modal-title">${title}</h2><button class="quiet" type="button" data-act="close" aria-label="${w('close')}">×</button></div>${html}`;
 if(!dialog.open)dialog.showModal();
}
function confirmAction(message:string,callback:()=>void){showModal(w('confirm'),`<p>${message}</p><div class="toolbar">${button(w('back'),'close','','quiet')}${button(w('confirm'),'yes','','primary')}</div>`,callback);}
function ask(key:Word,callback:()=>void){confirmAction(w(key),callback);}
function resetWorkingCopy(next:typeof archive){
 archive=next;
 for(const id of Object.keys(selected))delete selected[id];
 examinedView='';map=initialMap();
}
function renderStorageNotice(){
 const element=app.querySelector<HTMLElement>('#archive-storage');
 if(!element)return;
 const status=storage.status;
 element.dataset.status=status;
 const live=element.querySelector('p')!, controls=element.querySelector('[data-storage-actions]')!;
 if(status==='idle'||status==='saved'){live.textContent='';controls.innerHTML='';return;}
 const kind=storage.loaded.kind;
 const message=status==='recovery'?(kind==='repaired'||kind==='partial'||kind==='invalid'||kind==='unsupported'?kind:'repaired'):status;
 const actions=status==='recovery'?
   [button(l(archiveCopy.replace),'storage-replace','','quiet'),...(storage.loaded.fallback?[button(l(archiveCopy.legacy),'storage-legacy','','quiet')]:[])]:
   status==='external'?[button(l(archiveCopy.reload),'storage-reload','','quiet')]:
   status==='deletionIncomplete'?[button(l(archiveCopy.retryDelete),'delete','','quiet')]:
   status==='unavailable'||status==='unsaved'||status==='legacyRetained'?[button(l(archiveCopy.retry),'storage-retry','','quiet')]:[];
 const messageText=l(archiveCopy[message]),html=actions.join(' ');
 if(live.textContent!==messageText)live.textContent=messageText;
 if(controls.innerHTML!==html)controls.innerHTML=html;
}
function reloadArchive(){
 const next=openArchive();
 if(next.loaded.kind==='unavailable')return;
 const keepDraft=storage.loaded.kind==='unavailable'&&next.loaded.kind==='missing';
 storage=next;
 if(keepDraft)persist();
 else resetWorkingCopy(storage.loaded.archive);
 render();
}
function storageAction(act:string){
 if(act==='storage-retry'&&storage.loaded.kind!=='unavailable'){persist();return;}
 if(act==='storage-retry'||act==='storage-reload'){confirmAction(l(archiveCopy.reloadQ),reloadArchive);return;}
 const owner=storage,consent=owner.consent;
 const legacy=act==='storage-legacy', candidate=legacy?owner.loaded.fallback:archive;
 if(!candidate)return;
 confirmAction(l(archiveCopy[legacy?'legacyQ':'replaceQ']),()=>{
  if(owner!==storage)return;
  const outcome=owner.save(candidate,consent);
  if(legacy&&(outcome==='saved'||outcome==='legacyRetained'))resetWorkingCopy(candidate);
  render();
 });
}
function notice(target:string){gated=true;showModal(w('notice'),`<p>${w('noticeBody')}</p><div class="toolbar">${button(w('back'),'close','','quiet')}${button(w('continue'),'yes','','primary')}</div>`,()=>{
 gated=false;archive.notice=true;persist();go(target);
});}
function compare(f:File,e:Evidence,id=''){
 const next=f.evidence.find(v=>v.id===id)??f.evidence.find(v=>v.id!==e.id&&((v.fields&&e.fields)||f.relations.some(link=>(link.a===e.id&&link.b===v.id)||(link.b===e.id&&link.a===v.id))))??f.evidence.find(v=>v.id!==e.id)!;
 const present=(v:Evidence)=>`<article><p class="eyebrow">${w(v.kind)}</p><h3>${l(v.title)}</h3><p>${l(v.body)}</p>${fields(v)}</article>`;
 const wasOpen=dialog.open;
 showModal(w('compare'),`<label class="compare-choice">${w('chooseCompare')} <select id="compare-with" data-change="compare" data-id="${e.id}">${f.evidence.filter(v=>v.id!==e.id).map(v=>`<option value="${v.id}" ${v.id===next.id?'selected':''}>${l(v.title)}</option>`).join('')}</select></label><div class="comparison">${present(e)}${present(next)}</div>`);
 if(wasOpen)dialog.querySelector<HTMLSelectElement>('#compare-with')?.focus({preventScroll:true});
 if(id)readRecord(f,next.id);
}
function readRecord(f:File,id:string){openRecord(current(f),id);appendEvent(archive,['read',f.id,id]);persist();}
function render(){
 document.documentElement.lang=archive.lang;document.title=w('title');
 const hash=location.hash.slice(1)||'home';
 if(!examinedView.startsWith(`${hash}/`))examinedView='';
 const review=reviewStage(archive), quiet=hash==='beyond';
 audio.setScene(quiet?'quiet':review==='hidden'?'archive':'late');
 if(hash!=='home'&&!archive.notice&&hash!=='methods'&&!quiet){active=undefined;app.innerHTML=home();snow.attach(document.querySelector('#snow'));renderStorageNotice();if(!dialog.open)notice('#'+hash);return;}
 const[,id,view]=hash.split('/');
 active=hash.startsWith('case/')?cases.find(f=>f.id===id):undefined;
 if(active){
  const f=active,p=current(f),screen=renderers.includes(view as Screen)?view as Screen:'evidence';
  const inner=screen==='summary'?dossier(f):screen==='evidence'?evidence(f,p):screen==='timeline'?times(f,p):screen==='board'?board(f,p):
    screen==='hypothesis'?hypothesis(f,p):screen==='map'?mapView(f,p):report(f,p);
  app.innerHTML=`${header()}<section class="page case-page" data-case="${f.id}" data-screen="${screen}">${caseHead(f,screen)}${inner}</section>${footer()}`;
 }else{
  app.innerHTML=hash==='archive'?archiveIndex():hash==='methods'?methods():quiet?documentary():
    hash.split('/')[0]==='review'?(review==='hidden'?archiveIndex():`${header()}${investigator(archive,id)}${footer()}`):
    hash==='ending'?(review==='complete'&&archive.answer?ending():archiveIndex()):hash==='map'?`${header()}<section class="page">${mapView()}</section>${footer()}`:home();
 }
 renderStorageNotice();
 app.querySelector('[data-act="map-in"]')?.setAttribute('aria-label',w('zoomIn'));
 app.querySelector('[data-act="map-out"]')?.setAttribute('aria-label',w('zoomOut'));
 snow.attach(document.querySelector('#snow'));
 bindMap();
}
function zoomMap(factor:number){map.zoom=Math.max(.85,Math.min(3.2,map.zoom*factor));renderMapOnly();}
function renderMapOnly(){
 const target=document.querySelector('#map-canvas');if(!target)return;
 target.innerHTML=mapSvg(archive.lang,map,active,active?current(active):undefined);
 const out=document.querySelector('.map-controls output');if(out)out.textContent=map.through===null?w('allTimes'):stamp(map.through);
}
function bindMap(){
 const area=document.querySelector<HTMLElement>('#map-canvas');if(!area)return;
 area.tabIndex=0;
 area.setAttribute('aria-label',w('regional'));
 let point:{x:number;y:number}|null=null,moved=false;
 area.onpointerdown=e=>{
  if((e.target as Element).closest('.map-pin'))return;
  point={x:e.clientX,y:e.clientY};moved=false;area.setPointerCapture(e.pointerId);
 };
 area.onpointermove=e=>{if(!point)return;const dx=e.clientX-point.x,dy=e.clientY-point.y;
  if(dx||dy)moved=true;
  const scale=1000/(area.clientWidth*map.zoom);map.x-=dx*scale;map.y-=dy*scale;point={x:e.clientX,y:e.clientY};renderMapOnly();
 };
 area.onpointerup=()=>{point=null;if(moved)area.focus({preventScroll:true});};
 area.onpointercancel=()=>{point=null;};
 area.onkeydown=e=>{
  const delta:Record<string,[number,number]>={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]};
  if(e.target!==area)return;
  if(delta[e.key]){e.preventDefault();const [x,y]=delta[e.key]!;map.x+=x;map.y+=y;renderMapOnly();}
  if(e.key==='+'||e.key==='-'){e.preventDefault();zoomMap(e.key==='+'?1.2:1/1.2);}
 };
 area.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoomMap(e.deltaY<0?1.12:1/1.12);}},{passive:false});
}
function focusAction(action:string,id:string,value?:string){
 const nodes=[...app.querySelectorAll<HTMLElement>('[data-act],[data-change]')];
 nodes.find(n=>(n.dataset.act??n.dataset.change)===action&&(n.dataset.id??'')===id&&(!value||n.getAttribute('value')===value))?.focus({preventScroll:true});
}
document.addEventListener('click',event=>{
 const node=event.target as Element|null;
 const target=node?.closest<HTMLElement>('[data-act]');
 if(!target){
  const hash=node?.closest<HTMLAnchorElement>('a[href^="#"]')?.getAttribute('href');
  if(active&&hash&&!hash.startsWith(`#case/${active.id}/`)){
   const p=current(active);
   if(!p.report&&!p.skipped&&(p.hypothesis||Object.keys(p.opened).length)){
    appendEvent(archive,['leave',active.id]);persist();
   }
  }
  return;
 }
 const act=target.dataset.act!,id=target.dataset.id??'', f=active,p=f?current(f):undefined;
 if(act==='close'){dialog.close();return;}
 if(act==='yes'){const answer=decision;dialog.close();decision=null;answer?.();return;}
 if(act==='sound'){void audio.toggle().then(()=>{render();focusAction(act,id);}).catch(()=>{});return;}
 if(act==='lang'&&langs.includes(id as Lang)){archive.lang=id as Lang;persist();render();if(dialog.open){dialog.close();if(!archive.notice&&location.hash&&!['#home','#methods','#beyond'].includes(location.hash))notice(location.hash);}focusAction(act,id);return;}
 if(act.startsWith('storage-')){storageAction(act);return;}
 if(act==='delete'){
  const owner=storage,consent=owner.consent;
  ask('deleteQ',()=>{
   if(owner!==storage)return;
   if(owner.erase(consent)==='deleted'){
    resetWorkingCopy({...freshArchive(),lang:archive.lang});go('#home');
   }else renderStorageNotice();
  });
  return;
 }
 if(act==='answer'&&Object.hasOwn(answers,id)&&reviewStage(archive)==='complete'){archive.answer=id as Answer;persist();render();focusAction(act,id);return;}
 if(act==='map-in'||act==='map-out'){zoomMap(act==='map-in'?1.25:.8);return;}
 if(act==='map-reset'){map=initialMap();render();focusAction(act,id);return;}
 if(!f||!p)return;
 const entry=f.evidence.find(e=>e.id===id);
 if(act==='zoom'&&entry?.image){showModal(w('zoom'),`<label class="zoom-slider">${w('zoom')} <input data-input="photo-zoom" type="range" min="1" max="3" step=".1" value="1"></label><div class="zoom-window" tabindex="0"><img id="zoom-img" src="${asset(entry.image)}" alt="${esc(l(entry.title))}"></div>`);return;}
 if(act==='compare'&&entry){compare(f,entry);return;}
 if(act==='skip'){ask('skipQ',()=>{p.skipped=true;appendEvent(archive,['skip',f.id]);persist();go('#archive');});return;}
 if(act==='restart'){ask('restartQ',()=>{archive.progress[f.id]=freshProgress(f);archive.events=archive.events.filter(e=>e[1]!==f.id);
  archive.observationGaps=archive.observationGaps?.filter(id=>id!==f.id);if(!archive.observationGaps?.length)delete archive.observationGaps;
  archive.answer=null;delete selected[f.id];persist();go(route(f.id));});return;}
 if(act==='record'&&entry){
  const targetRoute=route(f.id),onEvidence=location.hash===targetRoute,view=`${targetRoute.slice(1)}/${id}`;
  if(examinedView!==view)readRecord(f,id);
  selected[f.id]=id;examinedView=view;go(targetRoute);
  if(onEvidence)focusAction('record',id);
  return;
 }
 if(act==='pin'&&entry){if(p.pins.includes(id)){p.pins=p.pins.filter(x=>x!==id);p.links=p.links.filter(x=>x.a!==id&&x.b!==id);}else p.pins.push(id);}
 else if(act==='remove-link')p.links.splice(Number(id),1);
 else if(act==='hypothesis'&&hypothesisId(f,id)&&p.hypothesis!==id){appendEvent(archive,['theory',f.id,p.hypothesis,id]);selectTheory(p,id);}
 else if(act==='confidence'&&isConfidence(id))chooseConfidence(archive,f,id);
 else if(act==='exclude'&&entry&&p.opened[id]){
  const excluded=!p.excluded.includes(id);
  p.excluded=excluded?[...p.excluded,id]:p.excluded.filter(x=>x!==id);
  appendEvent(archive,['exclude',f.id,id,excluded]);
 }
 else if(act==='environment')p.environment=true;
 else if(act==='undo')undoOrder(p);
 else if(act==='sort')sortOrder(f,p);
 else if(act==='reset-order')resetOrder(f,p);
 else if(act==='order-up'||act==='order-down')moveOrder(p,id,p.order.indexOf(id)+(act==='order-up'?-1:1));
 else if(act==='clear-offset')p.offsets={};
 else if((act==='offset-up'||act==='offset-down')&&f.clocks?.some(clock=>clock.id===id))p.offsets[id]=Math.max(-180,Math.min(180,(p.offsets[id]??0)+(act==='offset-up'?5:-5)));
 else if(act==='submit'){const outcome=evaluate(f,p);if(!outcome)return;finishPass(archive,f,p,outcome);p.report=outcome;delete p.reportVerified;p.skipped=false;persist();go(route(f.id,'report'));return;}
 else if(act==='download'){downloadReport(f,p,archive.lang);return;}
 else return;
 persist();render();focusAction(act,id);
});
document.addEventListener('input',event=>{
 const e=event.target as HTMLInputElement|HTMLTextAreaElement;
 if(e.dataset.input==='notes'&&active){current(active).note=e.value;persist();}
 else if(e.dataset.input==='volume')audio.setVolume(Number(e.value));
 else if(e.dataset.input==='map-through'){map.through=e.value===(e as HTMLInputElement).max?null:Number(e.value);renderMapOnly();}
 else if(e.dataset.input==='photo-zoom'){const img=document.querySelector<HTMLImageElement>('#zoom-img');if(img)img.style.width=`${Number(e.value)*100}%`;}
});
document.addEventListener('change',event=>{
 const e=event.target as HTMLInputElement|HTMLSelectElement;
 const act=e.dataset.change,id=e.dataset.id??'';
 if(act==='uncertain'||act==='travel'){map[act]=(e as HTMLInputElement).checked;renderMapOnly();return;}
 if(!active)return;
 const p=current(active);
 if(act==='stance'&&hypothesisId(active,p.hypothesis)&&active.evidence.some(record=>record.id===id)&&p.opened[id]&&!p.excluded.includes(id)){
  const group=p.positions[p.hypothesis]??={};
  if(e.value==='support'||e.value==='challenge')group[id]=e.value;else if(e.value==='')delete group[id];
 } else if(act==='offset'&&active.clocks?.some(clock=>clock.id===id)){p.offsets[id]=Math.round(Math.max(-180,Math.min(180,Number(e.value)||0)));}
 else if(act==='compare'){const entry=active.evidence.find(record=>record.id===id);if(entry)compare(active,entry,e.value);return;}
 else return;
 persist();render();focusAction(act,id);
});
document.addEventListener('submit',event=>{
 const form=event.target as HTMLFormElement;if(form.id!=='link-form'||!active)return;
 event.preventDefault();const data=new FormData(form),p=current(active);
 linkRecords(p,{a:String(data.get('first')),b:String(data.get('second')),type:String(data.get('kind')) as Link['type']});
 persist();render();document.querySelector<HTMLButtonElement>('#link-form button')?.focus({preventScroll:true});
});
document.addEventListener('dragstart',e=>{dragId=(e.target as Element).closest<HTMLElement>('[data-timeline-id]')?.dataset.timelineId??'';if(dragId)e.dataTransfer?.setData('text/plain',dragId);});
document.addEventListener('dragover',e=>{if(dragId&&(e.target as Element).closest('[data-timeline-id]'))e.preventDefault();});
document.addEventListener('dragend',()=>{dragId='';});
document.addEventListener('drop',e=>{
 const target=(e.target as Element).closest<HTMLElement>('[data-timeline-id]')?.dataset.timelineId;
 if(!target||!dragId||!active)return;e.preventDefault();const p=current(active);moveOrder(p,dragId,p.order.indexOf(target));dragId='';persist();render();
});
document.addEventListener('keydown',e=>{
 const node=e.target as Element;
 if((e.key==='Enter'||e.key===' ')&&node.matches('g[data-act]')){e.preventDefault();node.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
});
dialog.addEventListener('close',()=>{if(gated&&!archive.notice&&!dialog.open){gated=false;go('#home');}if(closeFocus?.isConnected)closeFocus.focus({preventScroll:true});});
window.addEventListener('storage',event=>{
 if(event.key!==null&&event.key!==currentKey&&event.key!==legacyKey)return;
 try{if(event.storageArea&&event.storageArea!==window.localStorage)return;}catch{/* The tracked archive is already unavailable. */}
 storage.observeChange(event.key);renderStorageNotice();
});
window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();map=initialMap();render();window.scrollTo(0,0);});
render();
