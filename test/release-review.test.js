import test from 'node:test';
import assert from 'node:assert/strict';
import {markRelease} from '../src/release-review.js';
const opts={duration:5,shot:{setTime:1.5,releaseTime:2.2}};
test('human contact and visible separation form independent ordered bracket',()=>{
 const a=markRelease(null,'contact',2.0011,opts).annotation;
 assert.equal(a.contact,2.001);assert.equal(a.separation,null);
 const b=markRelease(a,'separation',2.08,opts).annotation;
 assert.deepEqual(b,{contact:2.001,separation:2.08,source:'user-marked-visual'});
 assert.equal(a.separation,null);
});
test('reversed, too-wide, outside-video and unrelated marks are refused',()=>{
 const a=markRelease(null,'contact',2,opts).annotation;
 assert.ok(markRelease(a,'separation',1.9,opts).error);
 assert.ok(markRelease(a,'separation',2.8,opts).error);
 assert.ok(markRelease(a,'separation',5.5,opts).error);
 assert.ok(markRelease(null,'contact',.1,opts).error);
 assert.ok(markRelease(null,'invalid',2,opts).error);
});
