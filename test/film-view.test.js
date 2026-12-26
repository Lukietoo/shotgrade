import test from 'node:test';
import assert from 'node:assert/strict';
import {filmGeometry,shotFocus} from '../src/film-view.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const landmarks=(x,y)=>Array.from({length:33},(_,i)=>({x:x+(i%3)*.02,y:y+(i%5)*.07,visibility:1}));

test('fit geometry preserves contained video and source bounds',()=>{
 const g=filmGeometry(1200,500,1920,1080);
 assert.equal(g.zoom,1);assert.equal(g.transform,'none');close(g.scale,500/1080);close(g.left,(1200-1920*500/1080)/2);
 assert.deepEqual(g.bounds,{x0:0,y0:0,x1:1920,y1:1080});
});
test('fixed zoom centers a small shooter while retaining native coordinate mapping',()=>{
 const f={x:.30,y:.43,w:.12,h:.30},g=filmGeometry(1200,500,1920,1080,f);
 assert.ok(g.zoom>1);assert.ok(g.zoom<=3);assert.ok(g.bounds.x0<=f.x*1920);assert.ok(g.bounds.x1>=(f.x+f.w)*1920);assert.ok(g.bounds.y0<=f.y*1080);assert.ok(g.bounds.y1>=(f.y+f.h)*1080);
 close(g.left+1920*(f.x+f.w/2)*g.scale,600);
});
test('already tight subject stays full frame rather than cutting off joints',()=>{
 const focus={x:.40,y:.03,w:.20,h:.94};assert.equal(filmGeometry(1200,500,1920,1080,focus).zoom,1);assert.equal(filmGeometry(1200,500,1920,1080).zoom,1);
});
test('edge focus does not translate beyond image edges',()=>{
 const g=filmGeometry(1200,500,1920,1080,{x:.01,y:.01,w:.10,h:.15});assert.ok(g.zoom>1);close(g.left,0);close(g.top,0);
 assert.deepEqual(g.bounds.x0,0);assert.deepEqual(g.bounds.y0,0);
});
test('wide, mobile and portrait frame geometries all keep the focus in view',()=>{
 for(const [sw,sh,w,h] of [[368,207,1920,1080],[368,450,1080,1920],[900,650,1920,1080]]){
  const f={x:.72,y:.40,w:.16,h:.32},g=filmGeometry(sw,sh,w,h,f);
  assert.ok(g.bounds.x0<=f.x*w);assert.ok(g.bounds.x1>=(f.x+f.w)*w);assert.ok(g.bounds.y0<=f.y*h);assert.ok(g.bounds.y1>=(f.y+f.h)*h);
 }
});
test('zoom uses only visible local shot observations of the same segment',()=>{
 const frames=[{t:0,landmarks:landmarks(.6,.1)},{t:1,landmarks:landmarks(.12,.3)},{t:1.1,landmarks:landmarks(.14,.31)},{t:1.2,landmarks:landmarks(.15,.32)},{t:1.3,landmarks:landmarks(.65,.52)}];
 const series=frames.map((f,i)=>({t:f.t,segment:i===0||i===4?2:1,elbow:90}));
 const b=shotFocus(frames,{setTime:1,releaseTime:1.1,endTime:1.2},series);
 close(b.x,.12);close(b.y,.3);close(b.w,.07);close(b.h,.30);
 frames[2].ambiguous=true;assert.equal(shotFocus(frames,{setTime:1,releaseTime:1.1,endTime:1.2},series),null);
});
test('no focus when no lower-body observation, no shot, or missing extension',()=>{
 const frames=[1,1.1,1.2].map(t=>({t,landmarks:landmarks(.12,.3).map((p,i)=>i>=27?{...p,visibility:0}:p)}));
 const series=frames.map(f=>({t:f.t,segment:1,elbow:90})),shot={setTime:1,releaseTime:1.1,endTime:1.2};
 assert.equal(shotFocus(frames,shot,series),null);assert.equal(shotFocus(frames,null,series),null);assert.equal(shotFocus(frames,{...shot,releaseTime:1.15},series),null);
});
