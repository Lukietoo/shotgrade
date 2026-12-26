// Display-only framing. These coordinates never affect model crops or reports.
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&(p.visibility??1)>=.55;

// Focus stays fixed through playback: union the visible body in the selected
// shot, excluding observations from a different continuity segment. This is
// not subject tracking, and no missing joint is filled in.
export function shotFocus(frames,shot,series){
 if(!shot||!Number.isFinite(shot.setTime)||!Number.isFinite(shot.releaseTime)||!series?.length)return null;
 const extension=series.find(p=>Math.abs(p.t-shot.releaseTime)<.001&&p.elbow!==null);
 if(!extension)return null;
 const eligible=new Set(series.filter(p=>p.segment===extension.segment&&p.elbow!==null&&p.t>=shot.setTime-.19&&p.t<=Math.max(shot.releaseTime,shot.endTime||0)+.13).map(p=>p.t));
 const points=[];let usable=0;
 for(const frame of frames){
  if(frame.ambiguous||!eligible.has(frame.t))continue;
  const l=frame.landmarks||[];
  if(![11,12].some(i=>visible(l[i]))||![23,24].some(i=>visible(l[i]))||![27,28,29,30,31,32].some(i=>visible(l[i])))continue;
  const current=l.filter(visible);
  if(current.length<8)continue;
  usable++;points.push(...current);
 }
 if(usable<3||usable<eligible.size*.5)return null;
 const x0=Math.min(...points.map(p=>p.x)),x1=Math.max(...points.map(p=>p.x)),y0=Math.min(...points.map(p=>p.y)),y1=Math.max(...points.map(p=>p.y));
 if(x1-x0<.025||y1-y0<.08)return null;
 return {x:x0,y:y0,w:x1-x0,h:y1-y0};
}

// Native video/canvas are both object-fit:contain in the SAME stage. The
// transform is shared verbatim, preserving alignment and source coordinates.
export function filmGeometry(stageWidth,stageHeight,sourceWidth,sourceHeight,focus=null){
 const sw=Math.max(1,stageWidth),sh=Math.max(1,stageHeight),w=Math.max(1,sourceWidth),h=Math.max(1,sourceHeight);
 const base=Math.min(sw/w,sh/h);
 let zoom=1,tx=0,ty=0;
 if(focus&&[focus.x,focus.y,focus.w,focus.h].every(Number.isFinite)&&focus.w>0&&focus.h>0){
  // Keep breathing room around the observed body, never intentionally
  // crop joints just to magnify an already tight shot.
  zoom=clamp(Math.min(sw/(w*base*focus.w),sh/(h*base*focus.h))*.94,1,3);
  if(zoom<1.03)zoom=1;
  if(zoom>1){
   const maxX=Math.max(0,(w*base*zoom-sw)/2),maxY=Math.max(0,(h*base*zoom-sh)/2);
   tx=clamp((.5-focus.x-focus.w/2)*w*base*zoom,-maxX,maxX);
   ty=clamp((.5-focus.y-focus.h/2)*h*base*zoom,-maxY,maxY);
  }
 }
 const scale=base*zoom;
 const left=(sw-w*scale)/2+tx,top=(sh-h*scale)/2+ty;
 return {zoom,tx,ty,scale,left,top,bounds:{x0:clamp(-left/scale,0,w),y0:clamp(-top/scale,0,h),x1:clamp((sw-left)/scale,0,w),y1:clamp((sh-top)/scale,0,h)},transform:zoom===1?'none':`translate(${tx}px, ${ty}px) scale(${zoom})`};
}
