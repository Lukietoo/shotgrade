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
