import { archiveLimit,decodeArchive } from './archive-codec';
import type { DecodedArchive } from './archive-codec';
import { freshArchive } from './archive-model';
import type { Archive } from './archive-model';

export const currentKey='river-archive-v2',legacyKey='river-archive-v1';
type Reader=Pick<Storage,'getItem'>;
type ArchiveStore=Reader&Pick<Storage,'setItem'|'removeItem'>;
type Raw={current:string|null;legacy:string|null};
type LoadKind=DecodedArchive['kind']|'missing'|'unavailable';
type Loaded={kind:LoadKind;archive:Archive;fallback?:Archive;issues:number};
export type StorageStatus='idle'|'saved'|'unavailable'|'external'|'recovery'|'unsaved'|'tooLarge'|'legacyRetained'|'legacyProtected'|'deletionIncomplete'|'deleted';
const read=(store:Reader):Raw=>({current:store.getItem(currentKey)??null,legacy:store.getItem(legacyKey)??null});
const same=(a:Raw,b:Raw)=>a.current===b.current&&a.legacy===b.legacy;
const decoded=(raw:string|null)=>raw===null?null:decodeArchive(raw);

function restore(raw:Raw):Loaded{
  const current=decoded(raw.current),legacy=decoded(raw.legacy);
  const preferred=current??legacy;
  if(!preferred)return {kind:'missing',archive:freshArchive(),issues:0};
  const fallback=current&&current.kind!=='current'&&current.kind!=='legacy'&&legacy&&'archive' in legacy?
    legacy.archive:undefined;
  const archive='archive' in preferred?preferred.archive:freshArchive();
  const kind=current?.kind==='legacy'?'repaired':!current&&legacy?.kind==='current'?'repaired':preferred.kind;
  return {kind,archive,fallback,issues:'issues' in preferred?preferred.issues:0};
}

export function openArchive(getStorage:()=>ArchiveStore=()=>globalThis.localStorage){
  let expected:Raw|undefined,external=false,partialDeletion=false,revision=0;
  let loaded:Loaded={kind:'unavailable',archive:freshArchive(),issues:0};
  try{expected=read(getStorage());}catch{/* Retry requires a fresh read. */}
  if(expected)loaded=restore(expected);

  let recovery=!['missing','current','legacy','unavailable'].includes(loaded.kind);
  // A good v2 can coexist with unreadable or newer legacy data. Preserve those bytes.
  let removableLegacy=expected?.legacy!=null&&decoded(expected.legacy)?.kind==='legacy';
  let status:StorageStatus=loaded.kind==='unavailable'?'unavailable':recovery?'recovery':'idle';
  if(loaded.kind==='current'&&expected?.legacy!=null&&!removableLegacy)status='legacyProtected';
  const mark=(next:StorageStatus)=>status=next;
  function observeChange(key:string|null){
    if(key!==null&&key!==currentKey&&key!==legacyKey)return;
    external=true;revision++;mark('external');
  }
  function check(consent?:number){
    if(external){mark('external');return null;}
    if(consent!==undefined&&consent!==revision){mark('recovery');return null;}
    if(!expected){mark('unavailable');return null;}
    try{
      const store=getStorage(),raw=read(store);
      if(!same(expected,raw)){observeChange(null);return null;}
      return {store,raw};
    }catch{mark('unavailable');return null;}
  }
  function save(archive:Archive,consent?:number):StorageStatus{
    if(external)return mark('external');
    if(partialDeletion)return mark('deletionIncomplete');
    if(recovery&&consent===undefined)return mark('recovery');
    const checked=check(consent);
    if(!checked)return status;
    let value:string;
    try{value=JSON.stringify(archive);}catch{return mark('unsaved');}
    if(value.length>archiveLimit)return mark('tooLarge');
    const {store,raw}=checked;
    if(raw.current!==value){
      try{store.setItem(currentKey,value);}catch{return mark('unsaved');}
    }
    const committed={...raw,current:value};
    expected=committed;
    try{
      if(!same(read(store),committed)){observeChange(null);return status;}
    }catch{return mark('unavailable');}
    recovery=false;
    revision++;
    if(raw.legacy!==null&&(removableLegacy||consent!==undefined)){
      // Preserve permission to retry our own failed cleanup after an authorized replacement.
      removableLegacy=true;
      try{
        store.removeItem(legacyKey);
        expected={...committed,legacy:null};
        const remaining=read(store);
        if(remaining.current!==value||remaining.legacy!==null&&remaining.legacy!==raw.legacy){observeChange(null);return status;}
        expected=remaining;
        if(remaining.legacy!==null)return mark('legacyRetained');
      }catch{return mark('legacyRetained');}
    }
    return mark(expected.legacy!==null?'legacyProtected':'saved');
  }
  function erase(consent:number):StorageStatus{
    const checked=check(consent);
    if(!checked)return status;
    const {store,raw}=checked;
    let failed=false;
    const intended={...raw};
    for(const [field,key] of [['current',currentKey],['legacy',legacyKey]] as const){
      try{store.removeItem(key);intended[field]=null;}catch{failed=true;}
    }
    expected=intended;
    revision++;
    try{
      const remaining=read(store);
      if(remaining.current!==null&&remaining.current!==raw.current||remaining.legacy!==null&&remaining.legacy!==raw.legacy){
        observeChange(null);return status;
      }
      expected=remaining;
      partialDeletion=failed||remaining.current!==null||remaining.legacy!==null;
      if(partialDeletion)return mark('deletionIncomplete');
      recovery=false;removableLegacy=false;
      loaded={kind:'missing',archive:freshArchive(),issues:0};
      return mark('deleted');
    }catch{partialDeletion=true;return mark('deletionIncomplete');}
  }
  return {get loaded(){return loaded;},save,erase,observeChange,get status(){return status;},get consent(){return revision;}};
}

// Keep the original programmatic entry points for the model tests and diagnostic callers.
const owners=new WeakMap<Archive,ReturnType<typeof openArchive>>();
export function loadArchive(storage?:ArchiveStore):Archive{
  const session=openArchive(()=>storage??globalThis.localStorage);
  owners.set(session.loaded.archive,session);
  return session.loaded.archive;
}
export function saveArchive(data:Archive,storage?:ArchiveStore):boolean{
  const session=owners.get(data)??openArchive(()=>storage??globalThis.localStorage);
  if(!owners.has(data)&&session.loaded.kind!=='missing')return false;
  const result=session.save(data);
  owners.set(data,session);
  return result==='saved'||result==='legacyRetained'||result==='legacyProtected';
}
export function eraseArchive(storage?:ArchiveStore){
  const session=openArchive(()=>storage??globalThis.localStorage);
  return session.erase(session.consent);
}
