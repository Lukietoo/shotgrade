import {SIDES} from './analysis.js';
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&(p.visibility??1)>=.55;
const dist=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x));
// Find a consecutive sports-ball track beginning near wrist, then separating upward.
// No extrapolation and no claim of precise ball-hand contact, actual arc or make/miss.
export function associateBall(samples,{aspect=1,side='right',estimate}){
 const indices=SIDES[side],track=[];let previous=null;
 const ordered=[...samples].sort((a,b)=>a.t-b.t);
 for(const f of ordered){
  const wrist=f.landmarks?.[indices.w],shoulder=f.landmarks?.[indices.s],hip=f.landmarks?.[indices.h];
  if(![wrist,shoulder,hip].every(valid)) {previous=null;continue}
  const torso=dist(shoulder,hip,aspect);if(torso<.05){previous=null;continue}
  const pool=(f.balls??[]).filter(b=>b.score>=.25&&b.x>=0&&b.y>=0&&b.x<=1&&b.y<=1&&b.w>0&&b.h>0&&Math.max(b.w*aspect,b.h)<torso*.8);
  if(previous&&(f.t-previous.t>.22||f.segment!==previous.segment))previous=null;
  const rank=pool.map(b=>({b,d:dist(b,wrist,aspect)/torso,gap:previous?dist(b,previous,aspect)/torso:0,sizeRatio:previous?Math.max(b.w*aspect,b.h,previous.w*aspect,previous.h)/Math.min(Math.max(b.w*aspect,b.h),Math.max(previous.w*aspect,previous.h)):1})).filter(x=>previous?x.gap<1.8&&x.sizeRatio<=2.0:x.d<.7).sort((a,b)=>(b.b.score-b.gap*.2-b.d*.07)-(a.b.score-a.gap*.2-a.d*.07));
  if(!rank.length){previous=null;continue}
  const {b,d}=rank[0];const point={...b,t:f.t,wristDistance:d,connected:!!previous,segment:f.segment};track.push(point);previous=point;
 }
 // Look for the closest nearby-to-away transition around the arm extension estimate.
 const brackets=[];
 for(let i=0;i+2<track.length;i++){
  const a=track[i];if(a.wristDistance>.65||Math.abs(a.t-estimate)>.8)continue;
  // Repeated near-hand evidence guards against one-frame false positives.
  if(i===0||!a.connected||a.t-track[i-1].t>.16||track[i-1].wristDistance>.7)continue;
  for(let j=i+1;j<Math.min(track.length-1,i+5);j++){
   const b=track[j],c=track[j+1];
   if(track.slice(i+1,j+2).some(x=>!x.connected)||b.t-a.t>.27||c.t-b.t>.16)break;
   if(b.wristDistance>=.8&&c.wristDistance>=b.wristDistance*.85&&b.y<a.y-.02&&c.y<b.y+.015&&b.wristDistance-a.wristDistance>=.28){
     brackets.push({from:a.t,to:b.t,score:(a.score+b.score+c.score)/3,points:track.slice(i,j+2)});break;
   }
  }
 }
 const best=brackets.sort((a,b)=>Math.abs((a.from+a.to)/2-estimate)-Math.abs((b.from+b.to)/2-estimate)||b.score-a.score)[0];
 return {status:best?'separation-observed':track.length?'partial-track':'unavailable',observations:track.length,rawDetections:ordered.reduce((n,f)=>n+(f.balls?.length??0),0),track,releaseBracket:best?{from:best.from,to:best.to,detectorScore:best.score}:null};
}
export function regionForShot(landmarks,side,aspect){
 const i=SIDES[side],s=landmarks?.[i.s],w=landmarks?.[i.w],h=landmarks?.[i.h];if(![s,w,h].every(valid))return {x:0,y:0,w:1,h:1};
 const torso=dist(s,h,aspect);const cx=(s.x+w.x)/2;
 const width=Math.min(1,Math.max(.23,torso*5/aspect));
 const top=clamp(Math.min(s.y,w.y)-torso*2.0,0,.9),bottom=clamp(Math.max(s.y,w.y)+torso*1.8);
 const x=clamp(cx-width/2,0,1-width);
 return {x,y:top,w:width,h:Math.min(1-top,Math.max(.1,bottom-top))};
}

// Tight, square-in-pixel-space region around the observed wrists, including room above.
// It is a search area only; it never creates a ball observation without detector output.
export function wristFocusRegion(landmarks,side,aspect=1){
 const i=SIDES[side],s=landmarks?.[i.s],w=landmarks?.[i.w],h=landmarks?.[i.h];
 if(![s,w,h].every(valid)||!Number.isFinite(aspect)||aspect<=0)return null;
 const torso=dist(s,h,aspect);if(torso<.05)return null;
 const other=landmarks?.[SIDES[side==='right'?'left':'right'].w];
 const center=valid(other)&&dist(w,other,aspect)<torso*.8?{x:(w.x+other.x)/2,y:(w.y+other.y)/2}:w;
 const height=Math.min(1,aspect,Math.max(.11,torso*2.25)),width=height/aspect;
 return {x:clamp(center.x-width/2,0,1-width),y:clamp(center.y-height*.70,0,1-height),w:width,h:height,source:'wrist-focus'};
}
export function boxIou(a,b){
 const ax=a.x-a.w/2,ay=a.y-a.h/2,bx=b.x-b.w/2,by=b.y-b.h/2;
 const ix=Math.max(0,Math.min(ax+a.w,bx+b.w)-Math.max(ax,bx)),iy=Math.max(0,Math.min(ay+a.h,by+b.h)-Math.max(ay,by));
 const intersect=ix*iy;return intersect/(a.w*a.h+b.w*b.h-intersect||1);
}
export function mapDetectorBox(detection,region,canvasWidth,canvasHeight){
 const b=detection?.boundingBox,c=detection?.categories?.[0];
 if(!b||!c||!['sports ball'].includes(c.categoryName)||![b.originX,b.originY,b.width,b.height,c.score,canvasWidth,canvasHeight].every(Number.isFinite)||b.width<=0||b.height<=0||canvasWidth<=0||canvasHeight<=0||c.score<.25)return null;
 // Truncated boxes at the edge of a search crop are unreliable.
 const x1=clamp(b.originX,0,canvasWidth),y1=clamp(b.originY,0,canvasHeight),x2=clamp(b.originX+b.width,0,canvasWidth),y2=clamp(b.originY+b.height,0,canvasHeight);
 if((x2-x1)*(y2-y1)<.8*b.width*b.height)return null;
 return {x:region.x+(x1+x2)/2/canvasWidth*region.w,y:region.y+(y1+y2)/2/canvasHeight*region.h,w:(x2-x1)/canvasWidth*region.w,h:(y2-y1)/canvasHeight*region.h,score:c.score,source:region.source??'broad'};
}
export function deduplicateBallBoxes(boxes,aspect=1){
 const kept=[];
 for(const box of boxes.filter(Boolean).sort((a,b)=>b.score-a.score)){
  const match=kept.find(k=>boxIou(k,box)>.4||dist(k,box,aspect)<.35*Math.min(Math.max(k.w*aspect,k.h),Math.max(box.w*aspect,box.h)));
  if(match){match.sources=[...new Set([...match.sources,box.source??'unknown'])];continue}
  kept.push({...box,sources:[box.source??'unknown']});
 }
 return kept;
}
