import { archiveCopy } from './archive-copy';
import type { File } from './cases';
import type { Progress } from './engine';
import { labels, local } from './i18n';
import type { Lang,Word } from './i18n';
import { editorial } from './editorial';
import { caseWeather } from './environment';
export function reportCanvas(f:File,p:Progress,lang:Lang){
  const summary=p.report;if(!summary)return null;
  const c=document.createElement('canvas');c.width=1200;c.height=1000;
  const g=c.getContext('2d');if(!g)return null;
  const w=(key:Word)=>local(lang,labels[key]),title=(id:string)=>local(lang,f.evidence.find(e=>e.id===id)!.title);
  const shaded='#dbcdb7', dark='#141b20',accent='#613c34';
  g.fillStyle='#efe6d5';g.fillRect(0,0,1200,1000);g.fillStyle=dark;g.fillRect(0,0,1200,210);
  g.fillStyle=shaded;g.font='600 20px monospace';g.fillText(w('fiction').toUpperCase(),65,58);
  g.font='54px Georgia';g.fillText(local(lang,f.title),65,135,1070);
  g.font='18px monospace';g.fillText(f.date+'  /  '+w('report'),65,174);
  if(summary.context&&caseWeather[f.id]){
    g.textAlign='right';g.font='17px system-ui';
    g.fillText(`${local(lang,editorial.reportSources)} · ERA5 / IMGW`,1135,174,525);g.textAlign='left';
  }
  g.fillStyle=accent;g.font='bold 34px Georgia';g.fillText(w(summary.judgment),65,265);
  if(p.reportVerified===false){
    g.font='18px system-ui';g.fillText(local(lang,archiveCopy.unverifiedExport),65,293,1070);
  }
  const row=(heading:string,body:string,y:number)=>{
    g.font='700 18px system-ui';g.fillStyle=accent;g.fillText(heading,65,y);
    g.font='21px system-ui';g.fillStyle=dark;let line='', yy=y+32;
    for(const word of body.split(' ')){const next=line?line+' '+word:word;if(g.measureText(next).width>1050&&line){g.fillText(line,65,yy);yy+=27;line=word;}else line=next;}
    if(line)g.fillText(line,65,yy);
    return yy+53;
  };
  const h=f.hypotheses.find(h=>h.id===summary.hypothesis)!;
  let y=row(w('hypothesis'),local(lang,h.title),315);
  y=row(w('initial')+'  →  '+w('final'),p.initial?w(p.initial):'—'+'  →  '+w(summary.confidence),y);
  const considered=f.evidence.filter(e=>summary.considered.includes(e.id)).map(e=>title(e.id)).join('  ·  ')||'—';
  const excluded=summary.excluded?.length?` · ${local(lang,editorial.excluded)} — ${summary.excluded.map(title).join(' · ')}`:'';
  y=row(w('coverage'),considered+excluded,y);
  const links=f.relations.filter(l=>summary.links.includes(l.id));
  y=row(w('recognised'),[...links.map(l=>local(lang,l.detail)),...summary.contradictions.map(title)].join('  ·  ')||'—',y);
  y=row(w('missing'),local(lang,f.missing),y);
  row(w('alternatives'),f.hypotheses.filter(x=>summary.alternatives.includes(x.id)).map(x=>local(lang,x.title)).join('  ·  '),y);
  g.strokeStyle='#9e8d77';g.beginPath();g.moveTo(65,942);g.lineTo(1135,942);g.stroke();
  g.font='16px monospace';g.fillStyle=accent;g.fillText(w('title').toUpperCase()+'  /  WARSZAWA',65,972,1050);
  return c;
}
export function downloadReport(f:File,p:Progress,lang:Lang){
  const c=reportCanvas(f,p,lang);if(!c)return;
  c.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`river-${f.id}-${lang}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);},'image/png');
}
