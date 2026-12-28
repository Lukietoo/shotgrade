import test from 'node:test';
import assert from 'node:assert/strict';
import {angle,analyze,features,evaluateShot,detectShots} from '../src/analysis.js';
import {demoFrames} from '../src/demo.js';
const p=(x,y)=>({x,y,visibility:1});
test('angle is correct, aspect corrected, degeneracy rejected',()=>{
 assert.equal(angle(p(0,0),p(1,0),p(1,1)),90);
 assert.equal(angle(p(0,0),p(1,0),p(2,0)),180);
 assert.equal(angle(p(0,0),p(0,0),p(2,0)),null);
 assert.ok(Math.abs(angle(p(1,0),p(0,0),p(1,1),2)-26.565)<.001);
});
test('two generated right-handed shots scored and detected',()=>{
 const r=analyze(demoFrames(),{aspect:1.6});
 assert.equal(r.side,'right');assert.equal(r.shots.length,2);assert.equal(r.coverage,1);
 assert.ok(r.shots[0].releaseTime>=1.3&&r.shots[0].releaseTime<=1.55);
 assert.ok(r.shots[1].releaseTime>=4.3&&r.shots[1].releaseTime<=4.6);
 for(const s of r.shots){assert.ok(s.score>=0&&s.score<=100);assert.ok(s.confidence>=0&&s.confidence<=1);}
});
test('no pose returns no score and no candidate',()=>{
 const r=analyze([{t:0,landmarks:null},{t:1,landmarks:[]}]);
 assert.equal(r.coverage,0);assert.equal(r.score,null);assert.deepEqual(r.shots,[]);
});
test('static pose yields no shot, even when arm is raised',()=>{
 const frames=Array.from({length:45},(_,i)=>({t:i/15,landmarks:demoFrames()[22].landmarks}));
 assert.equal(analyze(frames,{aspect:1.6,side:'right'}).shots.length,0);
});
test('invisible lower body does not fabricate leg extension',()=>{
 const f=demoFrames().map(x=>({...x,landmarks:x.landmarks.map((p,i)=>[26,28].includes(i)?({...p,visibility:0}):p)}));
 const r=analyze(f,{aspect:1.6,side:'right'});assert.equal(r.shots.length,2);assert.equal(r.shots[0].metrics.find(x=>x.key==='legs').score,null);
});
test('manual estimate only when nearby frame exists',()=>{
 const r=analyze(demoFrames(),{side:'right',aspect:1.6,manualTime:1.4});
 assert.equal(r.shots.length,1);assert.equal(r.shots[0].manual,true);
 assert.equal(analyze(demoFrames(),{side:'right',manualTime:99}).shots.length,0);
});
test('a manual estimate cannot borrow pose evidence from a neighboring frame when the selected sample is missing',()=>{
 const fs=demoFrames().map(f=>Math.abs(f.t-1.4)<.001?{...f,landmarks:null}:f);
 const r=analyze(fs,{side:'right',aspect:1.6,manualTime:1.4});
 assert.equal(r.shots.length,0);assert.equal(r.score,null);
 // The adjacent visible sample can still be deliberately selected.
 const adjacent=analyze(fs,{side:'right',aspect:1.6,manualTime:20/15});
 assert.equal(adjacent.shots[0].releaseTime,20/15);
});
test('manual estimate uses nearest actual sampled timestamp and refuses a distant request',()=>{
 const opts={side:'right',aspect:1.6};
 assert.equal(analyze(demoFrames(),{...opts,manualTime:1.42}).shots[0].releaseTime,1.4);
 assert.equal(analyze(demoFrames(),{...opts,manualTime:6.25}).shots.length,0);
});
test('unseen landmarks and small torso are rejected',()=>{
 const f=demoFrames()[0];const bad=f.landmarks.map(p=>({...p,visibility:0}));
 assert.equal(features({t:0,landmarks:bad},'right').valid,false);
});
test('left-hand mirrored synthetic sequence detectable',()=>{
 const swaps=[[11,12],[13,14],[15,16],[23,24],[25,26],[27,28]];
 const fs=demoFrames().map(f=>{const lm=f.landmarks.map(p=>({...p,x:1-p.x}));for(const[a,b]of swaps)[lm[a],lm[b]]=[lm[b],lm[a]];return {...f,landmarks:lm}});
 const r=analyze(fs,{aspect:1.6});assert.equal(r.side,'left');assert.equal(r.shots.length,2);
});
test('manual marker on a static raised arm does not fabricate a score',()=>{
 const frames=Array.from({length:45},(_,i)=>({t:i/15,landmarks:demoFrames()[22].landmarks}));
 const r=analyze(frames,{aspect:1.6,side:'right',manualTime:1.5});
 assert.equal(r.score,null);assert.deepEqual(r.shots[0].tips,[]);
});
test('session stats leave unknowns blank and report observed spread',async()=>{
 const {sessionStats}=await import('../src/analysis.js');
 const r=sessionStats([{score:null,metrics:[]},{score:80,metrics:[{key:'extension',score:70}]},{score:90,metrics:[{key:'extension',score:90}]}]);
 assert.equal(r.count,3);assert.equal(r.scored,2);assert.equal(r.mean,85);assert.equal(r.spread,10);assert.equal(r.metrics[0].mean,80);
 assert.equal(sessionStats([]).mean,null);
});

test('occluded follow-through is ungraded rather than penalized',()=>{
 const set={t:0,valid:true,elbow:85,knee:100,raise:.5,lean:2,visibility:1};
 const mid={...set,t:.15,elbow:125,raise:.7};
 const release={...set,t:.3,elbow:170,knee:160,raise:1};
 const later=[{...release,t:.4},{t:.5,valid:false},{...release,t:.6},{...release,t:.8}];
 const r=evaluateShot({set,release},[set,mid,release,...later]);
 assert.equal(r.metrics.find(x=>x.key==='hold').score,null);
 assert.equal(r.followThroughEvidence,'occluded');
});
test('a clearly visible early arm drop still earns a measured follow-through',()=>{
 const set={t:0,valid:true,elbow:85,knee:100,raise:.5,lean:2,visibility:1};
 const mid={...set,t:.15,elbow:125,raise:.7};
 const release={...set,t:.3,elbow:170,knee:160,raise:1};
 const r=evaluateShot({set,release},[set,mid,release,{...release,t:.4},{...release,t:.5,elbow:100,raise:.2},{...release,t:.6,elbow:100,raise:.2}]);
 assert.equal(r.metrics.find(x=>x.key==='hold').value,.1);
 assert.equal(r.followThroughEvidence,'visible-drop');
});
test('set and extension separated by missing pose evidence do not create a shot',()=>{
 const set={t:0,valid:true,elbow:85,raise:.3,visibility:1};
 const release={t:.7,valid:true,elbow:170,raise:1,visibility:1};
 assert.equal(detectShots([set,{t:.2,valid:false},{t:.4,valid:false},release]).length,0);
});
test('a clip ending immediately after extension does not fabricate a follow-through grade',()=>{
 const fs=demoFrames().filter(f=>f.t<=1.53);
 const r=analyze(fs,{aspect:1.6,side:'right'});
 assert.equal(r.shots.length,1);
 assert.equal(r.shots[0].metrics.find(x=>x.key==='hold').score,null);
});

test('extended arm hold does not replace the earlier detected extension event',()=>{
 const f=[{t:0,valid:true,elbow:85,raise:.1,visibility:1},
 {t:.2,valid:true,elbow:110,raise:.3,visibility:1},
 {t:.4,valid:true,elbow:148,raise:.7,visibility:1},
 {t:.5,valid:true,elbow:155,raise:.8,visibility:1},
 {t:.7,valid:true,elbow:178,raise:1.2,visibility:1},
 {t:.9,valid:true,elbow:179,raise:1.3,visibility:1}];
 const shots=detectShots(f);
 assert.equal(shots.length,1);assert.ok(shots[0].release.t<=.56);
});

test('competing pose-motion arms are provisional and withhold auto coaching cues',()=>{
 const f=demoFrames().map(frame=>{const l=frame.landmarks.map(p=>({...p}));for(const [r,left] of [[12,11],[14,13],[16,15],[24,23],[26,25],[28,27]])l[left]={...l[r],x:l[r].x-.03};return {...frame,landmarks:l}});
 const auto=analyze(f,{aspect:1.6});
 assert.equal(auto.handSelection.provisional,true);assert.equal(auto.handSelection.competing,true);
 assert.ok(auto.shots.length>0);assert.ok(auto.shots.every(s=>s.tipsWithheld==='ambiguous-shooting-hand'&&s.tips.length===0));
 const chosen=analyze(f,{aspect:1.6,side:'right'});
 assert.equal(chosen.handSelection.provisional,false);assert.equal(chosen.handSelection.competing,false);
});

test('a single-frame apparent arm drop is ungraded instead of punished',()=>{
 const set={t:0,valid:true,elbow:85,knee:100,raise:.5,lean:2,visibility:1};
 const release={...set,t:.3,elbow:170,raise:1};
 const r=evaluateShot({set,release},[set,{...set,t:.15},release,{...release,t:.4,elbow:100,raise:.2},{...release,t:.5}]);
 assert.equal(r.metrics.find(m=>m.key==='hold').score,null);
});
test('single knee outlier or missing pre-extension knee evidence cannot generate a leg grade',()=>{
 const set={t:.3,valid:true,knee:null,elbow:85,raise:.4,lean:2,visibility:1};
 const release={...set,t:.6,knee:160,elbow:170,raise:1};
 const f=[{...set,t:.2,knee:50},set,{...set,t:.45},release,{...release,t:.67}];
 const r=evaluateShot({set,release},f);
 const m=r.metrics.find(x=>x.key==='legs');assert.equal(m.value,null);assert.equal(m.score,null);assert.match(m.evidence.reason,/Insufficient/);
 assert.equal(r.metricCoverage.measured,r.metrics.filter(m=>m.score!==null).length);
});
test('projected near-coincident arm joints abstain despite high landmark visibility',()=>{
 const f=demoFrames()[0];const landmarks=f.landmarks.map(p=>({...p}));landmarks[14]={...landmarks[12],x:landmarks[12].x+.001};
 assert.equal(features({...f,landmarks},'right',1.6).valid,false);
});

test('missing extension transition does not become a late static hold candidate as coverage grows',()=>{
 const f=[{t:0,valid:true,elbow:85,raise:.1,visibility:1},
 {t:.067,valid:false},{t:.133,valid:false},
 ...Array.from({length:10},(_,i)=>({t:.2+i/15,valid:true,elbow:170,raise:1,visibility:1}))];
 assert.equal(detectShots(f).length,0);
});

test('three measured metrics cannot yield a deceptively high composite grade',()=>{
 const set={t:.3,valid:true,knee:null,elbow:85,raise:.4,lean:2,visibility:1};
 const release={...set,t:.6,knee:null,elbow:170,raise:1};
 const r=evaluateShot({set,release},[set,{...set,t:.45},release]);
 assert.equal(r.metricCoverage.measured,3);assert.equal(r.score,null);assert.match(r.scoreWithheldReason,/Fewer than four/);
});

test('local evidence cannot ignore other segments and missing frames around an otherwise measurable motion',()=>{
 const set={t:.4,segment:1,valid:true,knee:100,elbow:85,raise:.4,lean:2,visibility:1};
 const release={...set,t:.6,knee:160,elbow:170,raise:1};
 const isolated=[{...set,t:.38},{...set,t:.4},{...set,t:.46,knee:105},{...set,t:.5,knee:110},{...release,t:.55},{...release,t:.6}];
 const gaps=Array.from({length:6},(_,i)=>({t:.07+i*.05,segment:0,valid:true,knee:100,elbow:85,raise:.4,lean:2,visibility:1}));
 const following=Array.from({length:6},(_,i)=>({t:.65+i*.05,segment:2,valid:false}));
 const r=evaluateShot({set,release},[...gaps,...isolated,...following]);
 assert.equal(r.metricCoverage.measured,4);
 assert.ok(r.localCoverage<.65);
 assert.equal(r.score,null);
 assert.match(r.scoreWithheldReason,/continuous pose evidence/);
});
