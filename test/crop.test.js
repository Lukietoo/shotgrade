import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCrop,pointInContainedImage,mapLandmarks,selectPose} from '../src/crop.js';
import {analyze} from '../src/analysis.js';
import {demoFrames} from '../src/demo.js';
test('crop clamps reversed selection and rejects a tiny or invalid box',()=>{
 assert.deepEqual(normalizeCrop({x:1.2,y:.8},{x:.2,y:-.2}),{x:.2,y:0,w:.8,h:.8});
 assert.equal(normalizeCrop({x:.5,y:.5},{x:.55,y:.9}),null);
 assert.equal(normalizeCrop({x:NaN,y:.5},{x:.9,y:.9}),null);
});
test('pointer mapping corrects horizontal and vertical letterboxing',()=>{
 assert.deepEqual(pointInContainedImage(50,100,{left:0,top:0,width:100,height:200},100,100),{x:.5,y:.5});
 assert.deepEqual(pointInContainedImage(10,100,{left:0,top:0,width:200,height:200},100,200),{x:0,y:.5});
 assert.deepEqual(pointInContainedImage(100,10,{left:0,top:0,width:100,height:200},100,100),{x:1,y:0});
});
test('crop-local coordinates remap to original pixels and clipped joints abstain',()=>{
 const r=mapLandmarks([{x:.5,y:.25,z:-.1,visibility:.9},{x:1.1,y:.5,z:0,visibility:1}],{x:.25,y:.1,w:.5,h:.8});
 assert.equal(r[0].x,.5);assert.ok(Math.abs(r[0].y-.3)<1e-9);assert.equal(r[0].z,-.05);assert.equal(r[1].visibility,0);
});
test('two detected poses are marked ambiguous rather than selecting pose zero',()=>{
 assert.deepEqual(selectPose([[],[]]),{landmarks:null,ambiguous:true,poseCount:2});
 assert.equal(selectPose([]).landmarks,null);
});
test('repeated ambiguity blocks automatic and manual grades even when a shot is otherwise detectable',()=>{
 const fs=demoFrames().map((f,i)=>i<3?{...f,ambiguous:true,landmarks:null}:f);
 for(const opts of [{},{manualTime:1.4}]){
  const r=analyze(fs,{...opts,side:'right',aspect:1.6});
  assert.equal(r.scene.blocked,true);assert.equal(r.scene.ambiguousFrames,3);assert.equal(r.score,null);assert.equal(r.shots.length,0);
 }
});
