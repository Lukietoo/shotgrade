// Human-entered visual observations only; distinct from automatic pose or ball evidence.
export function markRelease(current,kind,t,{duration,shot}){
 if(!shot||!Number.isFinite(t)||t<0||t>duration||!['contact','separation'].includes(kind))return {error:'Choose a valid video frame.'};
 if(t<Math.max(0,shot.setTime-.6)||t>Math.min(duration,shot.releaseTime+1.2))return {error:'Choose a frame near this shot candidate.'};
 const next={contact:current?.contact??null,separation:current?.separation??null,source:'user-marked-visual'};
 next[kind]=Math.round(t*1000)/1000;
 if(next.contact!==null&&next.separation!==null){
  if(next.separation<=next.contact)return {error:'First visible separation must be after the last contact frame.'};
  if(next.separation-next.contact>.5)return {error:'Choose closer visible frames (within 0.5 seconds), or leave the release uncertain.'};
 }
 return {annotation:next};
}

// A mode switch reuses the same decoded frames. The set pose can change even
// when the player confirmed exactly the same extension frame. Only copy human
// observations still valid for that candidate, never inferred ball evidence.
export function retainReleaseMarks(previous,next,duration){
 if(!previous||previous.side!==next.side)return;
 for(const shot of next.shots){
  const marks=previous.shots.find(s=>s.releaseTime===shot.releaseTime)?.visualRelease;
  if(!marks)continue;
  let kept=null;
  for(const kind of ['contact','separation']){
   if(marks[kind]==null)continue;
   const checked=markRelease(kept,kind,marks[kind],{duration,shot});
   if(checked.error){kept=null;break}
   kept=checked.annotation;
  }
  if(kept)shot.visualRelease=kept;
 }
}
