import { cases, tr as t } from './cases';
import type { District,File } from './cases';
import { local, labels } from './i18n';
import type { Lang } from './i18n';
import { evidenceTime } from './engine';
import type { Progress } from './engine';

const districts:Record<District,{name:string;position:[number,number]}>={
 bialoleka:{name:'Białołęka',position:[20.995,52.324]},
 zoliborz:{name:'Żoliborz',position:[20.980,52.271]},
 city:{name:'Śródmieście',position:[21.006,52.230]},
 powisle:{name:'Powiśle',position:[21.032,52.231]},
 praga:{name:'Praga-Północ',position:[21.045,52.258]},
 southPraga:{name:'Praga-Południe',position:[21.073,52.236]},
 mokotow:{name:'Mokotów',position:[21.022,52.194]}
};
// Coarse geographic control points from public Warsaw cartography. Markers use district centroids.
const river=[[20.927,52.351],[20.940,52.329],[20.958,52.310],[20.976,52.295],[20.991,52.281],[21.001,52.269],[21.011,52.261],[21.0225,52.2493],[21.035,52.242],[21.0412,52.2358],[21.0494,52.2253],[21.060,52.221],[21.081,52.219],[21.0932,52.2148],[21.100,52.198],[21.112,52.174]] as const;
const bridges=[
 ['Skłodowskiej-Curie',20.966,52.305],['Grota-Roweckiego',21.001,52.272],['Gdański',21.011,52.261],
 ['Śląsko-Dąbrowski',21.0225,52.2493],['Świętokrzyski',21.035,52.242],
 ['Poniatowskiego',21.0412,52.2358],['Łazienkowski',21.0494,52.2253],['Siekierkowski',21.0932,52.2148],
] as const;
const transport=[['Dw. Gdański',20.994,52.259],['Dw. Wileński',21.035,52.255],['Dw. Centralny',21.002,52.229],['Dw. Wschodni',21.052,52.250],['PGE Narodowy',21.044,52.240]] as const;
const x=(longitude:number)=>510+(longitude-21.02)*3450;
const y=(latitude:number)=>354-(latitude-52.254)*4410;
const paths=(coords:readonly (readonly [number,number])[])=>coords.map(([lon,lat])=>`${x(lon)},${y(lat)}`).join(' ');
const offset=[[-19,15],[0,21],[14,2],[-2,-16],[-16,-12],[24,14]] as const;
export type View={zoom:number;x:number;y:number;uncertain:boolean;travel:boolean;through:number|null};
export const initialMap=():View=>({zoom:1,x:0,y:0,uncertain:true,travel:false,through:null});
export function mapRange(file:File){
 const timed=file.evidence.filter(e=>e.time!==undefined);
 const min=Math.min(0,...timed.map(e=>evidenceTime(e,e.clock?{[e.clock]:-180}:{})!));
 const last=Math.max(1440,...timed.map(e=>evidenceTime(e,e.clock?{[e.clock]:180}:{})!));
 return {min,all:last+1};
}
export function mapSvg(lang:Lang,map:View,file?:File,progress?:Progress){
 const l=(k:keyof typeof labels)=>local(lang,labels[k]);
 const records=file&&progress?file.evidence.map((e,i)=>({e,i,time:evidenceTime(e,progress.offsets)}))
   .filter(({e,time})=>(map.uncertain||['confirmed','corroborated'].includes(e.status))&&(time===null?map.through===null:Number.isFinite(time)&&(map.through===null||time<=map.through))):[];
 const base=(Object.entries(districts) as [District,(typeof districts)[District]][]).map(([id,d])=>{
   const dx=id==='city'?-38:id==='powisle'?12:0;
   const dy=id==='powisle'?5:-18;
   return `<text class="district-label" x="${x(d.position[0])+dx}" y="${y(d.position[1])+dy}">${d.name}</text>`;
 }).join('');
 const recordPoint=(d:District,i:number)=>{const [lon,lat]=districts[d].position;const [dx,dy]=offset[i%offset.length]!;return [x(lon)+dx,y(lat)+dy] as const;};
 const pins=file?records.map(({e,i})=>{
    const [px,py]=recordPoint(e.district,i);
    return `<g role="button" class="map-pin ${e.status}" tabindex="0" aria-label="${local(lang,e.title).replace(/"/g,'&quot;')}" data-act="record" data-id="${e.id}" transform="translate(${px} ${py})"><circle r="13"/><text y="4">${i+1}</text></g>`;
 }):cases.map((f,i)=>{
    const [px,py]=recordPoint(f.district,i);
    return `<a href="#case/${f.id}/evidence" class="map-pin confirmed" aria-label="${local(lang,f.title)}"><g transform="translate(${px} ${py})"><circle r="15"/><text y="4">0${i+1}</text></g></a>`;
 }).join('');
 const trace=map.travel&&records.length>1?`<polyline class="travel-path" points="${[...records].filter(e=>e.time!==null).sort((a,b)=>a.time!-b.time!).map(({e,i})=>recordPoint(e.district,i).join(',')).join(' ')}"/>`:'';
 const stream=paths(river);
 const viewW=1000/map.zoom,viewH=765/map.zoom;
 return `<svg class="warsaw-map" viewBox="${500-viewW/2+map.x} ${382.5-viewH/2+map.y} ${viewW} ${viewH}" aria-label="${l('regional')}" role="group" xmlns="http://www.w3.org/2000/svg">
 <defs><pattern id="survey" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M 38 0 L 0 0 0 38" fill="none" stroke="#688295" opacity=".19" stroke-width="1"/></pattern></defs>
 <rect x="-200" y="-200" width="1500" height="1200" fill="#121c26"/><rect x="-200" y="-200" width="1500" height="1200" fill="url(#survey)"/>
 <g opacity=".50" fill="#23352f" stroke="#52605a" stroke-width="1"><path d="M130 94l140-12 70 82-33 115-140 32-87-64Z"/><path d="M650 337l57 15 37 52-5 114-65 30-58-75Z"/><path d="M227 484l90 50 19 96-45 99-117-61-28-81Z"/></g>
 <g fill="none" stroke="#65707a" opacity=".39" stroke-width="2">
 <path d="M172 188L324 269 362 348 311 486 371 665M201 348L310 365 461 392 565 397 678 354 835 377M192 425L350 438 439 445 581 419 720 445 882 459M353 602L389 550 453 487 553 475 688 504 860 545M632 45L606 150 596 277 674 357 734 412M174 285L279 300 425 273 568 239 670 163 757 132"/>
 <path stroke-dasharray="4 5" d="M249 225L407 325 465 439 573 446 737 348M235 133L420 253 595 335 716 383 861 419"/>
 </g>
 <polyline points="${stream}" fill="none" stroke="#162b39" stroke-width="39" stroke-linecap="round" stroke-linejoin="round"/>
 <polyline points="${stream}" fill="none" stroke="#365467" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
 <polyline points="${stream}" fill="none" stroke="#79a2b3" stroke-width="1.5" opacity=".6" stroke-dasharray="3 7"/>
 ${bridges.map(([name,lon,lat],i)=>{const a=x(lon),b=y(lat);return `<g><path d="M${a-20} ${b+6}L${a+20} ${b-7}" stroke="#bfa88b" stroke-width="2.5"/><text class="bridge-label" x="${a+(i%2===0?23:-23)}" y="${b+2}" text-anchor="${i%2===0?'start':'end'}">${name}</text></g>`;}).join('')}
 ${transport.map(([name,lon,lat],i)=>`<g transform="translate(${x(lon)} ${y(lat)})"><rect x="-3" y="-3" width="6" height="6" rx="1" fill="#a9b5b8"/><text class="transport-label" x="${i%2===0?-8:9}" y="7" text-anchor="${i%2===0?'end':'start'}">${name}</text></g>`).join('')}
 <text x="635" y="630" class="river-label" transform="rotate(58 635 630)">Wisła</text>
 <text x="69" y="80" fill="#b9c9cc" font-size="16" text-anchor="middle">N</text><path d="M69 90v33m-6-21 6-12 6 12" fill="none" stroke="#9ab4c1"/>
 ${base}${trace}${pins}
 </svg>`;
}
export const mapSource=t('OpenStreetMap contributors · Warsaw Tourism Office','OpenStreetMap · Warszawskie Biuro Turystyki','OpenStreetMap · Варшавское бюро туризма');
