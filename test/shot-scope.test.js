import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/analysis.js';
import {demoFrames} from '../src/demo.js';
import {applyShotScope,reviewStatus} from '../src/shot-scope.js';
const raw=analyze(demoFrames(),{aspect:1.6,side:'right'});
test('unconfirmed and unsupported shot types keep measured pose, never output grades or coaching',()=>{
 for(const scope of ['unconfirmed','other','invalid']){
  const result=applyShotScope(raw,scope);
  assert.equal(result.score,null);assert.equal(result.shots.length,raw.shots.length);
  for(const [i,s] of result.shots.entries()){
   assert.equal(s.score,null);assert.ok(s.scoreWithheldReason);assert.deepEqual(s.tips,[]);
   assert.ok(s.metrics.every(m=>m.score===null&&m.tip===null));
   assert.deepEqual(s.metrics.map(m=>m.value),raw.shots[i].metrics.map(m=>m.value));
   assert.equal(s.metricCoverage.observed,s.metrics.filter(m=>Number.isFinite(m.value)).length);
  }
  assert.equal(result.coverage,raw.coverage);assert.deepEqual(result.series,raw.series);
 }
 assert.ok(Number.isFinite(raw.score),'scope must not mutate original pose analysis');
});
test('explicit above-head jump or set shot preserves experimental values intact',()=>{
 const r=applyShotScope(raw,'jump');
 assert.equal(r.shotScope,'jump');assert.equal(r.score,raw.score);assert.deepEqual(r.shots,raw.shots);
});
test('review status matches recomputed result and gives specific corrective action',()=>{
 assert.equal(reviewStatus({coverage:.2,scene:{blocked:false},shots:[]}).action,'crop');
 assert.equal(reviewStatus({coverage:.9,scene:{blocked:false},shots:[]}).action,'range');
 assert.equal(reviewStatus({coverage:.99,scene:{blocked:true},shots:[]}).action,'crop');
 assert.equal(reviewStatus(applyShotScope(raw,'unconfirmed')).action,'scope');
 assert.equal(reviewStatus(applyShotScope(raw,'other')).action,null);
 assert.match(reviewStatus(applyShotScope(raw,'other')).text,/does not apply/);
 assert.match(reviewStatus({...applyShotScope(raw,'jump'),shots:[{score:null}]}).text,/Not enough evidence/);
 assert.match(reviewStatus(applyShotScope(raw,'jump')).text,/2 candidates/);
});
