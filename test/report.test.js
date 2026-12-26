import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSessionReport,comparisonTable} from '../src/report.js';
import {analyze} from '../src/analysis.js';
import {demoFrames} from '../src/demo.js';
const r=analyze(demoFrames(),{aspect:1.6,side:'right'});
const payload={version:'0.7.0',source:'synthetic-landmarks',sourceDuration:6,analysisRange:{start:0,end:6},...r};
test('comparison displays every shot and missing evidence rather than a zero',()=>{
 const shots=structuredClone(r.shots);shots[0].metrics[0].value=null;shots[0].metrics[0].score=null;
 const html=comparisonTable(shots,{provisional:true,interactive:true});
 assert.match(html,/Shot 1/);assert.match(html,/Shot 2/);assert.match(html,/Not graded/);assert.match(html,/Provisional/);assert.match(html,/data-compare-index="1"/);
});
test('offline printable report states data source, caveats and release evidence',()=>{
 const shots=structuredClone(r.shots);shots[0].visualRelease={contact:1.2,separation:1.27};shots[0].ball={observations:6,releaseBracket:null};shots[0].tipsWithheld='ambiguous-shooting-hand';
 const html=makeSessionReport({...payload,shots,handSelection:{provisional:true}});
 assert.match(html,/synthetic landmarks/i);assert.match(html,/not a scientifically validated/);assert.match(html,/1.20s/);assert.match(html,/6 associated/);assert.match(html,/competing arms/);assert.match(html,/@media print/);assert.doesNotMatch(html,/<script|<img|<video|<iframe/i);
});
test('abstention report remains useful with no candidate and escapes labels',()=>{
 const html=makeSessionReport({...payload,shots:[],scene:{blocked:true,ambiguousFrames:5},sampleInfo:{title:'<img src=x onerror=alert(1)>',creator:'A&B',license:'CC BY',sourceUrl:'https://example.test',licenseUrl:'https://example.test',modifications:'muted'}});
 assert.match(html,/No reliable shot candidates/);assert.match(html,/Grading withheld/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);
});

test('low selected-arm range coverage is explicitly labeled on numerical printable and comparison estimates',()=>{
 const shots=structuredClone(r.shots);shots[0].score=88;shots[0].localCoverage=.7;
 const html=makeSessionReport({...payload,coverage:.39,side:'right',shots});
 assert.match(html,/Selected-arm range coverage/);assert.match(html,/39%/);assert.match(html,/70%/);
 assert.match(html,/includes limited estimates/);assert.match(html,/Limited evidence/);assert.match(html,/Limited 2D estimate/);assert.match(html,/right-arm coverage/);assert.match(html,/not model accuracy/);
});
