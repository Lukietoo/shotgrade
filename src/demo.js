// Synthetic landmarks, explicitly NOT footage or evidence of model performance.
// Two generated shot-like motions; coordinates express a side-view stick figure.
export const demoDuration=6;
function mix(a,b,t){return a+(b-a)*t}
const poses=[
 {t:0,s:[.51,.42],e:[.58,.48],w:[.58,.36],h:[.49,.66],k:[.56,.79],a:[.51,.94]},
 {t:.65,s:[.51,.47],e:[.59,.46],w:[.54,.36],h:[.47,.71],k:[.61,.8],a:[.51,.94]},
 {t:1.05,s:[.50,.37],e:[.59,.34],w:[.56,.23],h:[.49,.62],k:[.53,.78],a:[.51,.94]},
 {t:1.4,s:[.50,.32],e:[.55,.19],w:[.59,.07],h:[.49,.57],k:[.50,.76],a:[.51,.94]},
 {t:2.2,s:[.50,.34],e:[.55,.21],w:[.59,.09],h:[.49,.59],k:[.51,.78],a:[.51,.94]},
 {t:2.8,s:[.51,.42],e:[.58,.48],w:[.58,.36],h:[.49,.66],k:[.56,.79],a:[.51,.94]}
];
export function demoFrames(){
 return Array.from({length:91},(_,i)=>{
  const t=i/15, local=t%3;const b=poses.findIndex(p=>p.t>=local);const p=b>0?poses[b-1]:poses[0],q=b>0?poses[b]:b<0?poses.at(-1):poses[0];
  const u=clamp01((local-p.t)/(q.t-p.t||1));
  const joints=Object.fromEntries(['s','e','w','h','k','a'].map(key=>[key,[mix(p[key][0],q[key][0],u),mix(p[key][1],q[key][1],u)]]));
  const lm=Array.from({length:33},()=>({x:.5,y:.5,visibility:0}));const point=(id,x,y,v=1)=>lm[id]={x,y,visibility:v};
  for(const [key,id] of Object.entries({s:12,e:14,w:16,h:24,k:26,a:28})){const [x,y]=joints[key];point(id,x,y)}
  point(0,joints.s[0]-.035,joints.s[1]-.09);
  for(const [key,id] of Object.entries({s:11,e:13,w:15,h:23,k:25,a:27})){const [x,y]=joints[key];point(id,x-.045,key==='w'?joints.s[1]+.10:y+.015,.7)}
  return {t,landmarks:lm};
 })
}
function clamp01(x){return Math.max(0,Math.min(1,x))}
