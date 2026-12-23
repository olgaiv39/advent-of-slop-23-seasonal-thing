import type { Archive, ArchiveEvent } from './engine';

export const observationRecords=['reading','returns','theories','confidence','disputes','gaps','sequence'] as const;
export type ObservationRecord=(typeof observationRecords)[number];
type Entry={number:number; event:ArchiveEvent};
export function observe(a:Archive){
  const entries:Entry[]=a.events.map((event,index)=>({number:index+1,event}));
  const reads=new Map<string,number[]>(), firsts=new Map<string,string[]>();
  const gapsAtAssessment=new Map<string,number>(), recovered=new Map<string,[number,number]>();
  const changes:{entry:Entry;prior:Entry|undefined}[]=[], confidence:Entry[]=[];
  const assessments=new Map<string,Entry>();
  for(const entry of entries){
    const [,file]=entry.event;
    if(entry.event[0]==='read'){
      const id=entry.event[2],seen=reads.get(id)??[];
      if(seen.length===0){
        const order=firsts.get(file)??[];
        firsts.set(file,[...order,id]);
        const gap=gapsAtAssessment.get(id);
        if(gap)recovered.set(id,[gap,entry.number]);
      }
      seen.push(entry.number);
      reads.set(id,seen);
    }else if(entry.event[0]==='assess'){
      assessments.set(file,entry);
      for(const id of entry.event[2])if(!gapsAtAssessment.has(id))gapsAtAssessment.set(id,entry.number);
    }else if(entry.event[0]==='theory'&&entry.event[2]){
      const before=entries[entry.number-2];
      changes.push({entry,prior:before?.event[0]==='read'&&before.event[1]===file?before:undefined});
    }else if(entry.event[0]==='confidence'&&entry.event[2])confidence.push(entry);
  }
  return {entries,reads,firsts,recovered,changes,confidence,assessments};
}
