// Screen-space continuity guard, not identity recognition. Compare torso location and scale.
const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&(p.visibility??1)>=.55;
export function torsoDescriptor(frame,aspect=1){
 const l=frame.landmarks??[];
 const pairs=[[11,23],[12,24]].filter(([s,h])=>visible(l[s])&&visible(l[h]));
 if(!pairs.length)return null;
 const data=pairs.map(([s,h])=>({
  x:(l[s].x+l[h].x)*aspect/2,y:(l[s].y+l[h].y)/2,
  scale:Math.hypot((l[s].x-l[h].x)*aspect,l[s].y-l[h].y)
 })).filter(x=>x.scale>=.05);
 if(!data.length)return null;
 return {x:data.reduce((a,d)=>a+d.x,0)/data.length,y:data.reduce((a,d)=>a+d.y,0)/data.length,scale:data.reduce((a,d)=>a+d.scale,0)/data.length};
}
export function segmentContinuity(ordered,aspect=1){
 let prev=null,segment=0,pendingAmbiguity=false,motionBreaks=0,gapBreaks=0;
 const frames=ordered.map(f=>{
  if(f.ambiguous){pendingAmbiguity=true;return {...f,landmarks:null,segment};}
  const d=torsoDescriptor(f,aspect);
  if(!d)return {...f,segment};
  if(prev){
   const dt=f.t-prev.t,scale=Math.min(d.scale,prev.scale),ratio=Math.max(d.scale,prev.scale)/scale;
   const movement=Math.hypot(d.x-prev.x,d.y-prev.y)/scale;
   // Motion threshold in torso-length units, with a little more tolerance across short gaps.
   // Large discontinuities or reacquisition after long gaps cannot establish a single shot.
   if(pendingAmbiguity||dt>.22){segment++;gapBreaks++;}
   else if(movement>.8+2.5*Math.max(0,dt)||ratio>1.75){segment++;motionBreaks++;}
  }
  prev={...d,t:f.t};pendingAmbiguity=false;
  return {...f,segment};
 });
 return {frames,motionBreaks,gapBreaks};
}
