import test from 'node:test';import assert from 'node:assert/strict';
import {associateBall,regionForShot} from '../src/ball.js';
const lm=Array.from({length:33},()=>({x:0,y:0,visibility:0}));
lm[12]={x:.5,y:.5,visibility:1};lm[24]={x:.5,y:.7,visibility:1};lm[16]={x:.5,y:.35,visibility:1};
const make=(t,y,score=.9)=>({t,landmarks:lm,balls:[{x:.5,y,w:.025,h:.025,score}]})
test('continuous visible upward motion can bracket separation',()=>{
 const samples=[make(0,.35),make(.067,.31),make(.134,.16),make(.201,.11),make(.268,.08)];
 const r=associateBall(samples,{aspect:1,side:'right',estimate:.14});
 assert.equal(r.status,'separation-observed');assert.ok(r.releaseBracket.to>=r.releaseBracket.from);
});
test('no near-hand evidence means no invented release',()=>{
 const r=associateBall([make(0,.1),make(.067,.08),make(.134,.04)],{estimate:.1});
 assert.equal(r.releaseBracket,null);
});
test('weak confidence and frame gaps do not produce release',()=>{
 assert.equal(associateBall([make(0,.34),make(.4,.12),make(.5,.08)],{estimate:.2}).releaseBracket,null);
 assert.equal(associateBall([make(0,.34,.1),make(.067,.19,.1),make(.134,.08,.1)],{estimate:.1}).releaseBracket,null);
});
test('region stays in image',()=>{const r=regionForShot(lm,'right',1.7);assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1.00001&&r.y+r.h<=1.00001)});

import {wristFocusRegion,mapDetectorBox,deduplicateBallBoxes} from '../src/ball.js';
test('wrist-focused region is bounded, square in original pixels and includes wrist',()=>{
 const r=wristFocusRegion(lm,'right',1.7);
 assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1.00001&&r.y+r.h<=1.00001);
 assert.ok(Math.abs(r.w*1.7-r.h)<1e-9);
 assert.ok(lm[16].x>=r.x&&lm[16].x<=r.x+r.w&&lm[16].y>=r.y&&lm[16].y<=r.y+r.h);
 assert.equal(wristFocusRegion([], 'right', 1),null);
});
test('detector box maps crop coordinates to source and rejects non-ball or truncated observations',()=>{
 const region={x:.3,y:.2,w:.4,h:.3,source:'wrist-focus'};
 const d={boundingBox:{originX:40,originY:60,width:20,height:20},categories:[{categoryName:'sports ball',score:.8}]};
 const b=mapDetectorBox(d,region,100,100);assert.ok(Math.abs(b.x-.5)<1e-9);assert.ok(Math.abs(b.y-.41)<1e-9);assert.equal(b.source,'wrist-focus');
 assert.equal(mapDetectorBox({...d,categories:[{categoryName:'person',score:.9}]},region,100,100),null);
 assert.equal(mapDetectorBox({...d,boundingBox:{originX:-15,originY:0,width:20,height:20}},region,100,100),null);
});
test('overlapping detections from two scales deduplicate, preserving source evidence',()=>{
 const a={x:.5,y:.35,w:.04,h:.04,score:.8,source:'broad'},b={...a,x:.502,score:.9,source:'wrist-focus'},c={...a,x:.8};
 const out=deduplicateBallBoxes([a,b,c],1);
 assert.equal(out.length,2);assert.equal(out[0].score,.9);assert.deepEqual(out[0].sources,['wrist-focus','broad']);
});
test('single near-hand detection and abrupt size change do not establish separation',()=>{
 const one=[make(0,.35),make(.067,.16),make(.134,.11)];
 assert.equal(associateBall(one,{estimate:.08}).releaseBracket,null);
 const s=[make(0,.35),make(.067,.31),make(.134,.16),make(.201,.11)];
 s[2].balls[0].w=s[2].balls[0].h=.07;
 assert.equal(associateBall(s,{estimate:.14}).releaseBracket,null);
});
