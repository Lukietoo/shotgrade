import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultRange,validateRange,sampleTimes,inRange} from '../src/time-range.js';
test('default scans full short video and caps long inputs at 60 seconds',()=>{
 assert.deepEqual(defaultRange(3.87),{start:0,end:3.87});
 assert.deepEqual(defaultRange(120),{start:0,end:60});
 assert.equal(defaultRange(Infinity),null);
});
test('rejects reversed, negative, too long, too short and out-of-bounds ranges',()=>{
 for(const [s,e,d] of [[2,1,5],[-1,1,5],[0,61,100],[2,2.1,5],[2,7,5],[NaN,2,5]])assert.ok(validateRange(s,e,d).error);
 assert.deepEqual(validateRange(10,70,100).range,{start:10,end:70});
 assert.deepEqual(validateRange(0,.2,.2).range,{start:0,end:.2});
});
test('samples have absolute timeline times and do not touch excluded endpoint',()=>{
 const ts=sampleTimes({start:12.2,end:13.2},15);
 assert.equal(ts.length,15);assert.equal(ts[0],12.2);assert.ok(ts.at(-1)<13.2);
 assert.ok(ts.every((t,i)=>i===0||t>ts[i-1]));
 assert.ok(inRange(12.2,{start:12.2,end:13.2}));assert.equal(inRange(13.2,{start:12.2,end:13.2}),false);
 assert.equal(inRange(12.1,{start:12.2,end:13.2}),false);
});
