import {SIDES,features} from './analysis.js';
import {inRange} from './time-range.js';

// A cue is a review of already-supported evidence at a sampled frame, never a fresh
// inference about a different frame or a different shooter.
const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&(p.visibility??1)>=.55;
const fmt=n=>Number(n.toFixed(1)).toString();
const DEFINITIONS={
 extension:{
   title:()=> 'Check arm extension', value:m=>'Elbow median '+fmt(m.value)+'°',
   points:i=>[i.s,i.e,i.w],focus:1,valid:f=>Number.isFinite(f.elbow)
 },
 set:{
   title:()=> 'Review your set position',value:m=>'Wrist vs shoulder (median) '+fmt(m.value)+' × torso',
   points:i=>[i.s,i.w],focus:1,valid:f=>Number.isFinite(f.raise)
 },
 legs:{
   title:()=> 'Coordinate the bend and lift',value:m=>'Knee change '+fmt(m.value)+'° (set to extension)',
   points:i=>[i.h,i.k,i.a],focus:1,valid:f=>Number.isFinite(f.knee)
 },
 balance:{
   title:()=> 'Review a balanced finish',value:m=>'Torso tilt median '+fmt(m.value)+'°',
   points:i=>[i.s,i.h],focus:0,valid:f=>Number.isFinite(f.lean)
 },
 hold:{
   title:()=> 'Try holding your finish',value:m=>fmt(m.value)+' s visible raised-arm hold',
   points:i=>[i.s,i.e,i.w],focus:1,valid:f=>Number.isFinite(f.elbow)
 }
};
function exactFrame(frames,t){
 let lo=0,hi=frames.length-1;
 while(lo<=hi){const m=(lo+hi)>>1,f=frames[m];if(Math.abs(f.t-t)<1e-5)return f;if(f.t<t)lo=m+1;else hi=m-1;}
 return null;
}
export function filmCues(result,shotIndex,frames,{range=null,aspect=1}={}){
 const s=result?.shots?.[shotIndex], ids=SIDES[result?.side];
 // An unconfirmed shooting hand is not an actionable personalized coaching recommendation.
 if(!ids||result?.scene?.blocked||result?.handSelection?.mode!=='user-selected'||
    result.handSelection.provisional||result.handSelection.competing||!s||s.tipsWithheld||
    !Number.isFinite(s.score)||!Array.isArray(frames))return [];
 return (s.tips??[]).flatMap(m=>{
  const d=DEFINITIONS[m.key],t=m.evidence?.time;
  if(!d||!Number.isFinite(t)||!inRange(t,range)||!Number.isFinite(m.score)||
    !Number.isFinite(m.value)||m.evidence?.reason)return [];
  if(m.key==='hold'&&s.followThroughEvidence!=='visible-drop')return [];
  const f=exactFrame(frames,t);
  if(!f||f.ambiguous)return [];
  const p=d.points(ids).map(i=>f.landmarks?.[i]);
  const raw=features(f,result.side,aspect);
  if(!raw.valid||!d.valid(raw)||!p.every(visible))return [];
  // A leg metric is a window change, and a hold is a duration; label both as
  // such instead of pretending the single highlighted frame contains the whole measurement.
  return [{key:m.key,time:t,title:d.title(m),value:d.value(m),points:p.map(({x,y})=>({x,y})),focus:d.focus}];
 });
}

export function cueAtFrame(cues,frame,clock,preferred=null){
 if(!frame||!Number.isFinite(clock)||frame.ambiguous||Math.abs(frame.t-clock)>.034)return null;
 const matches=cues.filter(c=>Math.abs(c.time-frame.t)<1e-5);
 return matches.find(c=>c.key===preferred)??matches[0]??null;
}

export function drawCueHighlight(ctx,cue,w,h,scale=1){
 if(!cue)return;
 const p=cue.points,focus=p[cue.focus];
 if(!focus)return;
 const size=Math.max(w/350,Math.min(w/45,6/Math.max(.01,scale)));
 ctx.save();
 // Thin warm accent only on the measured region; the established skeleton is unchanged.
 ctx.strokeStyle='#ffe08a';ctx.lineWidth=Math.max(w/900,1.5/Math.max(.01,scale));ctx.lineCap='round';ctx.lineJoin='round';
 ctx.beginPath();p.forEach(({x,y},i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.stroke();
 ctx.fillStyle='#ffe08a30';ctx.beginPath();ctx.arc(focus.x*w,focus.y*h,size,0,2*Math.PI);ctx.fill();ctx.stroke();
 ctx.restore();
}

// A corner label should never obscure the joint it is asking you to inspect.
// Positions are based on the current visible body and the common video/canvas geometry.
// The optional zoom geometry is from the film editor, not the analysis crop.
export function placeFilmCue(card,stage,frame,cue,w,h,geometry=null,obstacles=[]){
 if(!frame||!cue||!stage.clientWidth||!stage.clientHeight)return;
 const sw=stage.clientWidth,sh=stage.clientHeight;
 const scale=Math.min(sw/w,sh/h);
 const g=geometry??{scale,left:(sw-w*scale)/2,top:(sh-h*scale)/2};
 const point=p=>({x:g.left+p.x*w*g.scale,y:g.top+p.y*h*g.scale});
 const pts=(frame.landmarks??[]).filter(visible).map(point);
 const focus=point(cue.points[cue.focus]);
 const clamp=(x,max)=>Math.max(0,Math.min(max,x));
 const bounds=pts.length?{
  l:clamp(Math.min(...pts.map(p=>p.x))-14,sw),r:clamp(Math.max(...pts.map(p=>p.x))+14,sw),
  t:clamp(Math.min(...pts.map(p=>p.y))-14,sh),b:clamp(Math.max(...pts.map(p=>p.y))+14,sh)
 }:null;
 const region={l:focus.x-28,r:focus.x+28,t:focus.y-28,b:focus.y+28};
 const overlap=(a,b)=>!b?0:Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
 const stageRect=stage.getBoundingClientRect();
 const others=obstacles.filter(el=>el&&!el.hidden&&stage.contains(el)).map(el=>{
  const r=el.getBoundingClientRect();
  return {l:r.left-stageRect.left,r:r.right-stageRect.left,t:r.top-stageRect.top,b:r.bottom-stageRect.top};
 });
 const pad=sw<600?6:12;
 // Measure natural content width from a fresh anchor, not a prior desktop left
 // position after a narrow resize (which would squeeze the label into a column).
 card.style.left='auto';card.style.right=pad+'px';card.style.top=pad+'px';card.style.bottom='auto';
 const cw=card.offsetWidth,ch=card.offsetHeight;
 const positions=[[sw-cw-pad,pad],[pad,sh-ch-pad],[pad,pad],[sw-cw-pad,sh-ch-pad]].map(([l,t],i)=>{
  const box={l:Math.max(pad,l),t:Math.max(pad,t),r:Math.max(pad,l)+cw,b:Math.max(pad,t)+ch};
  return {...box,score:3*overlap(box,bounds)+15*overlap(box,region)+8*others.reduce((v,o)=>v+overlap(box,o),0)+i};
 });
 const best=positions.sort((a,b)=>a.score-b.score)[0];
 card.style.left=best.l+'px';card.style.top=best.t+'px';card.style.right='auto';card.style.bottom='auto';
}
