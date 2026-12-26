// Optional, user-reviewed crop based on previously observed full-body candidates.
// No subject identity or shot-type inference. Do not suggest another crop after
// the user has already narrowed the input region.
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
const vis=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&(p.visibility??1)>=.55;
function quantile(xs,q){const sorted=xs.slice().sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor(q*(sorted.length-1)))];}
function bounded(a,b,min,padLo,padHi){
 a-=padLo;b+=padHi;
 if(b-a<min){const extra=(min-(b-a))/2;a-=extra;b+=extra;}
 if(a<0){b-=a;a=0}
 if(b>1){a-=b-1;b=1}
 return [clamp(a),clamp(b)];
}
export function suggestPoseCrop(frames,crop,{aspect=1}={}){
 // Require an explicit broad input crop, not an automatically chosen person
 // from an unrestricted frame, and not a manually tight crop.
 if(!crop||![crop.x,crop.y,crop.w,crop.h].every(Number.isFinite)||crop.x<0||crop.y<0||crop.x+crop.w>1.00001||crop.y+crop.h>1.00001||crop.w<.45||crop.w>.8||crop.h<.7)return null;
 if(!Array.isArray(frames)||frames.length<8||!Number.isFinite(aspect)||aspect<=0)return null;
 if(frames.filter(f=>f.ambiguous).length/frames.length>.12)return null;
 const observations=[];
 for(const f of frames){
  if(f.ambiguous||!Number.isFinite(f.t))continue;
  const l=f.landmarks??[];
  const torsos=[[11,23],[12,24]].filter(([s,h])=>vis(l[s])&&vis(l[h]));
  if(!torsos.length||![15,16].some(i=>vis(l[i]))||![27,28,31,32].some(i=>vis(l[i])))continue;
  const body=[0,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32].map(i=>l[i]).filter(vis);
  if(body.length<9)continue;
  const torso=torsos.reduce((sum,[s,h])=>sum+Math.hypot((l[s].x-l[h].x)*aspect,l[s].y-l[h].y),0)/torsos.length;
  const x0=Math.min(...body.map(p=>p.x)),x1=Math.max(...body.map(p=>p.x)),y0=Math.min(...body.map(p=>p.y)),y1=Math.max(...body.map(p=>p.y));
  if(torso<.035||y1-y0<.10||x1-x0<.025)continue;
  observations.push({t:f.t,torso,x0,x1,y0,y1});
 }
 if(observations.length<Math.max(6,Math.ceil(frames.length*.4)))return null;
 if(Math.max(...observations.map(o=>o.t))-Math.min(...observations.map(o=>o.t))<.5)return null;
 const scales=observations.map(o=>o.torso);
 if(quantile(scales,.95)/quantile(scales,.05)>2.25)return null;
 const x0=Math.min(...observations.map(o=>o.x0)),x1=Math.max(...observations.map(o=>o.x1)),y0=Math.min(...observations.map(o=>o.y0)),y1=Math.max(...observations.map(o=>o.y1));
 const height=y1-y0,width=x1-x0;
 const padX=Math.max(.04,.13*height/aspect,.14*width),padY=Math.max(.06,.16*height);
 const [left,right]=bounded(x0,x1,.18,padX,padX),[top,bottom]=bounded(y0,y1,.36,padY*1.15,padY);
 const proposed={x:left,y:top,w:right-left,h:bottom-top};
 // Never expand into pixels the user deliberately excluded; if there is not
 // adequate margin inside the original ROI, leave manual framing as the action.
 if(left<crop.x-1e-6||top<crop.y-1e-6||right>crop.x+crop.w+1e-6||bottom>crop.y+crop.h+1e-6)return null;
 if(proposed.w*proposed.h>crop.w*crop.h*.72||proposed.w<.1||proposed.h<.1)return null;
 return {...proposed,observations:observations.length,fraction:observations.length/frames.length};
}
