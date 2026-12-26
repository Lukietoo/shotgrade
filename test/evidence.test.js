import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceAssessment,evidenceCompact,evidenceWarning,gradeLabel} from '../src/evidence.js';
import {reviewStatus} from '../src/shot-scope.js';
const result={side:'right',shotScope:'jump',coverage:.3902439,handSelection:{provisional:false},shots:[]};
const shot={score:88,localCoverage:.70,metricCoverage:{measured:4,total:5}};
test('limited numeric estimate distinguishes range, window, partial metrics and selected arm',()=>{
 const e=evidenceAssessment(result,shot);
 assert.deepEqual(e.reasons,['low-range-coverage','partial-metrics']);
 assert.equal(e.rangeCoverage,.3902439);assert.equal(e.shotWindowCoverage,.70);
 assert.equal(evidenceCompact(e),'39% range · 70% shot · 4/5 metrics');
 assert.match(evidenceWarning(e),/right-arm coverage.*observations around the detected shot.*not accuracy/);
 assert.equal(gradeLabel(result,shot,'jump'),'Limited 2D estimate');
 assert.equal(gradeLabel({...result,handSelection:{provisional:true}},shot,'jump'),'Provisional, limited 2D');
 assert.equal(shot.score,88);
});
test('normal, partial-only, and no-grade states preserve existing score/scope semantics',()=>{
 const good={...result,coverage:.9},complete={...shot,metricCoverage:{measured:5,total:5}};
 assert.equal(gradeLabel(good,complete,'jump'),'2D form estimate');
 assert.equal(gradeLabel({...good,handSelection:{provisional:true}},complete,'jump'),'Provisional 2D estimate');
 assert.deepEqual(evidenceAssessment(good,shot).reasons,['partial-metrics']);
 assert.equal(gradeLabel(result,{...shot,score:null},'other'),'Pose only');
 assert.equal(gradeLabel(result,{...shot,score:null},'unconfirmed'),'Confirm shot type');
 assert.equal(evidenceAssessment(result,{...shot,score:null}).limited,false);
 assert.equal(gradeLabel(result,{...shot,score:null},'jump'),'Evidence limited');
});
test('review status surfaces limited estimate with appropriate framing action but does not change grade',()=>{
 const r={...result,shots:[shot]};
 const status=reviewStatus(r);
 assert.equal(status.action,'crop');assert.match(status.text,/Limited 2D estimate.*39% usable right-arm.*70% shot-window/);
 assert.equal(r.shots[0].score,88);
 assert.equal(reviewStatus({...r,coverage:.9}).action,'range');
 assert.equal(reviewStatus({...r,shotScope:'other'}).action,null);
});
