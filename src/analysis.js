import {segmentContinuity} from './continuity.js';
// All coordinates are normalized MediaPipe image landmarks; x is corrected for aspect ratio.
// Scores are descriptive heuristics, not validated biomechanics or shot-success prediction.
export const SIDES={left:{s:11,e:13,w:15,h:23,k:25,a:27},right:{s:12,e:14,w:16,h:24,k:26,a:28}};
export const CONNECTIONS=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[15,19],[16,20]];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function angle(a,b,c,aspect=1){
  if(![a,b,c].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;
  const u=[(a.x-b.x)*aspect,a.y-b.y],v=[(c.x-b.x)*aspect,c.y-b.y];
  const d=Math.hypot(...u)*Math.hypot(...v);
  return d>1e-8?Math.acos(clamp((u[0]*v[0]+u[1]*v[1])/d,-1,1))*180/Math.PI:null;
}
const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-.12&&p.x<=1.12&&p.y>=-.12&&p.y<=1.12&&(p.visibility??1)>=.55;
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null};
const missing=(...points)=>!points.every(visible);
const length=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
export function features(frame,side,aspect=1){
  const l=frame.landmarks??[],i=SIDES[side],s=l[i.s],e=l[i.e],w=l[i.w],h=l[i.h],k=l[i.k],a=l[i.a];
  if(missing(s,e,w,h))return {t:frame.t,segment:frame.segment,valid:false};
  const torso=length(s,h,aspect);
  if(torso<.07||length(s,e,aspect)<.14*torso||length(e,w,aspect)<.14*torso)return {t:frame.t,segment:frame.segment,valid:false};
  // Near-coincident projected joints give unstable image-plane angles; do not manufacture them.
  const knee=missing(h,k,a)||length(h,k,aspect)<.18*torso||length(k,a,aspect)<.18*torso?null:angle(h,k,a,aspect);
  const lean=Math.atan2(Math.abs(s.x-h.x)*aspect,Math.abs(s.y-h.y))*180/Math.PI;
  const elbow=angle(s,e,w,aspect);
  return {t:frame.t,segment:frame.segment,valid:elbow!==null,elbow,knee,raise:(s.y-w.y)/torso,lean,visibility:mean([s,e,w,h].map(p=>p.visibility??1)),frame};
}
function smooth(f){
  return f.map((p,i)=>{
    if(!p.valid)return p;
    const n=f.slice(Math.max(0,i-1),i+2).filter(q=>q.valid&&q.segment===p.segment&&Math.abs(q.t-p.t)<=.2);
    return {...p,elbow:med(n.map(q=>q.elbow)),raise:med(n.map(q=>q.raise)),knee:Number.isFinite(p.knee)?med(n.map(q=>q.knee)):null,lean:med(n.map(q=>q.lean))};
  });
}
// Do not infer a continuous movement across a missing pose or a timestamp gap.
function continuousEvidence(list,start,end){
  const window=list.filter(x=>x.t>=start&&x.t<=end);
  const visible=window.filter(x=>x.valid);
  if(visible.length<2||visible.length/Math.max(1,window.length)<.75||visible.some(x=>x.segment!==visible[0].segment))return false;
  return visible.every((x,i)=>i===0||x.t-visible[i-1].t<=.22);
}
export function detectShots(features){
  const candidates=[];
  for(let i=0;i<features.length;i++){
    const r=features[i];
    if(!r.valid||r.raise<.55||r.elbow<140)continue;
    const previous=features.slice(0,i).filter(x=>x.valid&&x.segment===r.segment&&x.t>=r.t-1.4);
    // Do not choose a late hold simply because extra held frames dilute an earlier evidence gap.
    const recentGrowth=previous.some(x=>r.t-x.t<=.25&&r.elbow-x.elbow>=10&&r.raise>=x.raise-.08);
    if(!recentGrowth)continue;
    const before=previous.filter(x=>x.t<=r.t-.12&&x.elbow<130&&r.elbow-x.elbow>=28&&r.t-x.t<=1.35&&r.raise-x.raise>=.2);
    const set=before.sort((a,b)=>a.elbow-b.elbow).find(x=>continuousEvidence(features,x.t,r.t));
    if(!set)continue;
    const quality=(r.elbow-set.elbow)/100+Math.min(1,r.raise-set.raise)*.35+r.visibility*.4;
    const last=candidates.at(-1);
    if(last&&(r.t-last.onset<1.15||Math.abs(set.t-last.set.t)<.5)){
      // Select among the early extension frames, not a much later fully extended hold frame.
      if(r.t-last.onset<=.16&&quality>last.quality)candidates[candidates.length-1]={set,release:r,quality,onset:last.onset};
    }else candidates.push({set,release:r,quality,onset:r.t});
  }
  return candidates;
}
const rangeScore=(x,lo,hi,scale=1)=>x===null?null:Math.round(100*clamp(1-(x<lo?lo-x:x>hi?x-hi:0)*scale));
const metric=(key,label,value,unit,score,tip,weight,evidence)=>({key,label,value:value===null?null:Math.round(value*10)/10,unit,score,tip,weight,evidence});
export function evaluateShot(candidate,features,{manual=false}={}){
  const {set,release:r}=candidate;
  // Sample knee flexion throughout the set-to-extension motion, not only an isolated minimum before the set.
  const start=features.filter(x=>x.valid&&x.segment===set.segment&&x.t>=set.t-.35&&x.t<=r.t-.08&&Number.isFinite(x.knee));
  const nearExtension=features.filter(x=>x.valid&&x.segment===r.segment&&Math.abs(x.t-r.t)<=.13&&Number.isFinite(x.knee));
  const baselineWindow=start.slice().sort((a,b)=>a.knee-b.knee).slice(0,3);
  const baseline=baselineWindow.length===3?baselineWindow[1]:null;
  const enoughKnee=baseline&&start.at(-1).t-start[0].t>=.1&&nearExtension.length>=2&&Number.isFinite(r.knee);
  const kneeDip=enoughKnee?r.knee-baseline.knee:null;
  const after=features.filter(x=>x.t>r.t&&x.t<=r.t+1.1);
  let hold=0,prev=r.t,observedDrop=false,interrupted=false,dropTime=null,holdSamples=0;
  const lowered=x=>x.raise<.5||x.elbow<135;
  for(let i=0;i<after.length;i++){
    const x=after[i];
    if(!x.valid||x.segment!==r.segment||x.t-prev>.22){interrupted=true;break;}
    if(lowered(x)){
      const next=after[i+1];
      // An isolated low angle can be jitter. Require a second visible, consecutive low frame.
      if(next?.valid&&next.segment===r.segment&&next.t-x.t<=.22&&lowered(next)){observedDrop=true;dropTime=x.t;}
      else interrupted=true;
      break;
    }
    hold=x.t-r.t;prev=x.t;holdSamples++;
  }
  // Truncated or occluded follow-through is unknown, not evidence of early lowering.
  const sufficientAfter=observedDrop||hold>=.95;
  const m=[
    metric('extension','Arm extension (2D)',r.elbow,'°',rangeScore(r.elbow,155,180,.013),'Check whether the shooting elbow is reaching a comfortable extension in this frame.',.30,{time:r.t,basis:'median of up to 3 usable same-segment samples image-plane elbow angle at extension estimate'}),
    metric('set','Set wrist height',set.raise,'× torso',rangeScore(set.raise,.05,.85,.55),set.raise<.05?'The visible wrist is low relative to the shoulder at the set estimate. Review your starting position and the smoothness of the lift.':'The visible wrist is high relative to the shoulder at the set estimate. Review your set position; this is wrist evidence, not ball position.',.15,{time:set.t,basis:'median of up to 3 usable same-segment samples wrist relative to shoulder, normalized by projected torso'}),
    metric('legs','Leg extension (2D)',kneeDip,'°',rangeScore(kneeDip,25,75,.017),kneeDip!==null&&kneeDip>75?'A large visible knee-angle change precedes extension. Check that the bend and lift are smooth; don’t force a larger bend.':'The visible knee-angle change is limited. Review whether leg extension and arm lift work together.',.20,{time:baseline?.t??set.t,endTime:r.t,basis:'median of three lowest visible pre-extension knee angles compared with extension frame',samples:start.length,extensionSamples:nearExtension.length,reason:enoughKnee?null:'Insufficient repeated knee observations'}),
    metric('balance','Torso lean (2D)',r.lean,'°',rangeScore(r.lean,0,15,.025),'Review the torso lean in this frame. Aim for a comfortable, balanced finish rather than forcing a rigid upright posture.',.15,{time:r.t,basis:'median of up to 3 usable same-segment samples image-plane shoulder-to-hip tilt; not a 3D balance measurement'}),
    metric('hold','Raised-arm hold',sufficientAfter?hold:null,'s',sufficientAfter?rangeScore(hold,.65,1.1,1.05):null,'The visible shooting arm lowers shortly after the extension estimate. Try a relaxed held finish on your next rep.',.20,{time:dropTime??r.t+hold,endTime:r.t+hold,samples:holdSamples,basis:'visible arm hold from pose extension estimate (not exact release)',reason:sufficientAfter?null:interrupted?'Pose interrupted or drop not confirmed':'Clip too short'})
  ];
  const measured=m.filter(x=>x.score!==null);
  // Count all sampled frames in the assessment window, including gaps or another
  // continuity segment. Excluding those frames would inflate evidence on short
  // fragments of a poorly observed motion.
  const coverage=features.filter(x=>x.t>=set.t-.35&&x.t<=r.t+.4);
  const sameSubjectEvidence=coverage.filter(x=>x.valid&&x.segment===r.segment);
  const localCoverage=sameSubjectEvidence.length/Math.max(1,coverage.length);
  const confidence=clamp((mean(sameSubjectEvidence.map(x=>x.visibility))??0)*localCoverage*Math.min(manual?.87:1,Math.max(0,(r.elbow-set.elbow)/40)));
  const weight=measured.reduce((n,x)=>n+x.weight,0);
  const scoreWithheldReason=measured.length<4||weight<.75?'Fewer than four or insufficient weighted metrics observed':localCoverage<.65||confidence<.55||r.raise<.35||!continuousEvidence(features,set.t,r.t)?'Insufficient continuous pose evidence':null;
  const score=scoreWithheldReason?null:Math.round(measured.reduce((a,x)=>a+x.score*x.weight,0)/weight);
  return {setTime:set.t,releaseTime:r.t,endTime:r.t+hold,confidence,localCoverage,score,scoreWithheldReason,metricCoverage:{measured:measured.length,total:m.length,weight},metrics:m,manual,followThroughEvidence:observedDrop?'visible-drop':sufficientAfter?'held-at-least-0.95s':interrupted?'occluded':'truncated',
    tips:score===null?[]:measured.slice().sort((a,b)=>a.score-b.score).filter(x=>x.score<90).slice(0,3)};
}
export function analyze(frames,{aspect=1,side='auto',manualTime=null}={}){
  const sorted=frames.filter(x=>Number.isFinite(x.t)).sort((a,b)=>a.t-b.t);
  const continuity=segmentContinuity(sorted,aspect);
  const ordered=continuity.frames;
  const ambiguousFrames=ordered.filter(x=>x.ambiguous).length;
  const scene={ambiguousFrames,continuityBreaks:continuity.motionBreaks,gapBreaks:continuity.gapBreaks,blocked:ambiguousFrames>=3};
  const both=Object.fromEntries(Object.keys(SIDES).map(s=>{const f=smooth(ordered.map(x=>features(x,s,aspect)));return [s,{f,c:detectShots(f)}]}));
  const automatic=side==='auto';
  const armEvidence=Object.fromEntries(Object.keys(both).map(s=>[s,{candidates:both[s].c.length,rank:both[s].c.reduce((n,x)=>n+x.quality,0)+both[s].f.filter(x=>x.valid).length*.001}]));
  const order=Object.keys(armEvidence).sort((a,b)=>armEvidence[b].rank-armEvidence[a].rank);
  const competing=automatic&&armEvidence[order[0]].candidates>0&&armEvidence[order[1]].candidates>0&&armEvidence[order[1]].rank>=.75*armEvidence[order[0]].rank;
  if(automatic)side=order[0];
  const handSelection={mode:automatic?'pose-motion-estimate':'user-selected',competing,provisional:automatic,evidence:armEvidence};

  let {f,c}=both[side];
  if(manualTime!==null){
    // Find the actual nearest sampled frame first, including missing poses.
    // Never silently move a manual mark to an earlier/later observable frame.
    const r=Number.isFinite(manualTime)?f.reduce((best,x)=>!best||Math.abs(x.t-manualTime)<=Math.abs(best.t-manualTime)?x:best,null):null;
    const before=r?.valid?f.filter(x=>x.valid&&x.segment===r.segment&&x.t<r.t-.1&&x.t>=r.t-1.4):[];
    c=r?.valid&&Math.abs(r.t-manualTime)<=.075&&before.length?[{release:r,set:before.reduce((a,b)=>a.elbow<b.elbow?a:b),quality:1}]:[];
  }
  const shots=scene.blocked?[]:c.map(x=>{const shot=evaluateShot(x,f,{manual:manualTime!==null});return automatic?{...shot,tips:[],tipsWithheld:competing?'ambiguous-shooting-hand':'unconfirmed-shooting-hand'}:shot});
  const valid=shots.filter(x=>x.score!==null);
  return {side,handSelection,frames:ordered.length,scene,coverage:ordered.length?f.filter(x=>x.valid).length/ordered.length:0,shots,score:valid.length?Math.round(mean(valid.map(x=>x.score))):null,series:f.map(x=>({t:x.t,segment:x.segment,elbow:x.valid?x.elbow:null,knee:x.valid?x.knee:null,raise:x.valid?x.raise:null}))};
}

export function sessionStats(shots){
 const scored=shots.filter(x=>Number.isFinite(x.score)),scores=scored.map(x=>x.score);
 const avg=mean(scores);
 return {count:shots.length,scored:scored.length,mean:avg===null?null:Math.round(avg),spread:scores.length>1?Math.max(...scores)-Math.min(...scores):null,
 metrics:['extension','set','legs','balance','hold'].map(key=>{
   const list=scored.map(s=>s.metrics.find(m=>m.key===key)?.score).filter(Number.isFinite);
   return {key,count:list.length,mean:list.length?Math.round(mean(list)):null};
 }).sort((a,b)=>(a.mean??101)-(b.mean??101))};
}
