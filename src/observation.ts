import type { Archive, ArchiveEvent } from './archive-model';

export const observationRecords=['reading','returns','theories','confidence','disputes','gaps','sequence'] as const;
export type ObservationRecord=(typeof observationRecords)[number];
type Entry={number:number; event:ArchiveEvent};
export function observe(a:Archive){
  const entries:Entry[]=a.events.map((event,index)=>({number:index+1,event}));
  const reads=new Map<string,number[]>(), firsts=new Map<string,string[]>();
  const gapsAtAssessment=new Map<string,number>(), recovered=new Map<string,[number,number]>();
  const changes:{entry:Entry;prior:Entry|undefined}[]=[], confidence:Entry[]=[];
  const assessments=new Map<string,Entry>();
  const incomplete=new Set(a.observationGaps);
  for(const entry of entries){
    const [,file]=entry.event;
    if(entry.event[0]==='read'){
      const id=entry.event[2],seen=reads.get(id)??[];
      if(seen.length===0&&!incomplete.has(file)){
        const order=firsts.get(file)??[];
        order.push(id);
        firsts.set(file,order);
        const gap=gapsAtAssessment.get(id);
        if(gap)recovered.set(id,[gap,entry.number]);
      }
      seen.push(entry.number);
      reads.set(id,seen);
    }else if(entry.event[0]==='assess'&&!incomplete.has(file)){
      assessments.set(file,entry);
      for(const id of entry.event[2]){
        if(!reads.has(id)&&!gapsAtAssessment.has(id))gapsAtAssessment.set(id,entry.number);
      }
    }else if(entry.event[0]==='theory'&&entry.event[2]&&!incomplete.has(file)){
      const before=entries[entry.number-2];
      changes.push({entry,prior:before?.event[0]==='read'&&before.event[1]===file?before:undefined});
    }else if(entry.event[0]==='confidence'&&entry.event[2]&&!incomplete.has(file))confidence.push(entry);
  }
  // A working file can retain opens absent from the log (legacy or incomplete history).
  // Those counts cannot establish when a first examination actually happened.
  for(const [file,ids] of firsts){
    const recorded=ids.filter(id=>{
      if((a.progress[file]?.opened[id]??0)<=(reads.get(id)?.length??0))return true;
      recovered.delete(id);
      return false;
    });
    if(recorded.length)firsts.set(file,recorded);
    else firsts.delete(file);
  }
  return {entries,reads,firsts,recovered,changes,confidence,assessments};
}
