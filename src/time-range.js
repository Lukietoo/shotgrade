// Non-destructive range in original video timeline seconds; maximum model scan is 60 seconds.
export const MAX_ANALYSIS_SECONDS=60;
export function defaultRange(duration){
 if(!Number.isFinite(duration)||duration<=0)return null;
 return {start:0,end:Math.min(duration,MAX_ANALYSIS_SECONDS)};
}
export function validateRange(start,end,duration){
 if(![start,end,duration].every(Number.isFinite)||duration<=0||start<0||end>duration||end<=start)
  return {error:'Choose start and end inside this video, with end after start.'};
 if(end-start>MAX_ANALYSIS_SECONDS+1e-8)return {error:'Analyze no more than 60 seconds at a time.'};
 if(end-start<Math.min(.5,duration)-1e-8)return {error:'Select at least 0.5 seconds of video.'};
 return {range:{start,end}};
}
export function sampleTimes(range,fps=15){
 if(!range||!Number.isFinite(fps)||fps<=0)return [];
 const {start,end}=range;
 const n=Math.max(1,Math.ceil((end-start)*fps-1e-9));
 return Array.from({length:n},(_,i)=>start+i/fps).filter(t=>t<end);
}
export function inRange(t,range){return !range||Number.isFinite(t)&&t>=range.start-1e-8&&t<range.end;}
