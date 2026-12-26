import test from 'node:test';
import assert from 'node:assert/strict';
import {torsoDescriptor,segmentContinuity} from '../src/continuity.js';
import {demoFrames} from '../src/demo.js';
import {analyze,detectShots,evaluateShot} from '../src/analysis.js';
test('smooth observed subject does not break across ordinary shooting motion',()=>{
 const r=segmentContinuity(demoFrames(),1.6);
 assert.equal(r.motionBreaks,0);assert.equal(r.gapBreaks,0);
});
test('abrupt image-plane torso relocation starts a new segment',()=>{
 const f=demoFrames()[0],m={t:.067,landmarks:f.landmarks.map(p=>({...p,x:p.x+.25}))};
 const r=segmentContinuity([f,m],1.6);
 assert.equal(r.motionBreaks,1);assert.equal(r.frames[1].segment,1);
});
test('long missing gaps and ambiguous poses start new segments',()=>{
 const f=demoFrames()[0];
 const r=segmentContinuity([f,{t:.067,ambiguous:true,landmarks:null},{...f,t:.134},{t:.2,landmarks:null},{...f,t:.5}],1.6);
 assert.equal(r.gapBreaks,2);assert.equal(r.frames.at(-1).segment,2);
});
test('candidate cannot combine set and extension from different segments',()=>{
 const set={t:0,segment:0,valid:true,elbow:85,raise:.3,visibility:1};
 const mid={...set,t:.1,elbow:100};
 const release={t:.3,segment:1,valid:true,elbow:170,raise:1,visibility:1};
 assert.equal(detectShots([set,mid,release]).length,0);
});
test('a sudden subject shift before extension cannot create or manually grade a cross-segment shot',()=>{
 const f=demoFrames().filter(x=>x.t<=1.6).map(x=>x.t>=1.3?{...x,landmarks:x.landmarks.map(p=>({...p,x:p.x+.3}))}:x);
 for(const opts of [{},{manualTime:1.37}]){
  const r=analyze(f,{...opts,aspect:1.6,side:'right'});
  assert.ok(r.scene.continuityBreaks>=1);assert.equal(r.score,null);
 }
});
test('follow-through from a different detected subject is ungraded',()=>{
 const set={t:0,segment:0,valid:true,elbow:90,knee:100,lean:2,raise:.5,visibility:1};
 const mid={...set,t:.15,elbow:125,raise:.7};
 const release={...set,t:.3,elbow:170,knee:160,raise:1};
 const r=evaluateShot({set,release},[set,mid,release,{...release,t:.4,segment:1},{...release,t:.5,segment:1,elbow:100}]);
 assert.equal(r.metrics.find(x=>x.key==='hold').score,null);assert.equal(r.followThroughEvidence,'occluded');
});
