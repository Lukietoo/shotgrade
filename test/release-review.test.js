import test from 'node:test';
import assert from 'node:assert/strict';
import {markRelease,retainReleaseMarks} from '../src/release-review.js';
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

test('mode switches keep valid human marks on the very same arm and extension frame only',()=>{
 const marks={source:'user-marked-visual',contact:2.13,separation:2.2};
 const old={side:'right',shots:[{setTime:1.8,releaseTime:2.2,visualRelease:marks,ball:{status:'partial-track'}}]};
 const next={side:'right',shots:[{setTime:1.867,releaseTime:2.2},{setTime:1.867,releaseTime:2.267}]};
 retainReleaseMarks(old,next,5);
 assert.deepEqual(next.shots[0].visualRelease,marks);
 assert.equal(next.shots[0].ball,undefined);
 assert.equal(next.shots[1].visualRelease,undefined);
 const changed={side:'left',shots:[{setTime:1.867,releaseTime:2.2}]};
 retainReleaseMarks(old,changed,5);
 assert.equal(changed.shots[0].visualRelease,undefined);
});
test('do not retain a partial or complete bracket outside the revised candidate window',()=>{
 for(const separation of [null,1.4]){
  const old={side:'right',shots:[{setTime:1.8,releaseTime:2.2,visualRelease:{contact:1.21,separation}}]};
  const next={side:'right',shots:[{setTime:1.867,releaseTime:2.2}]};
  retainReleaseMarks(old,next,5);
  assert.equal(next.shots[0].visualRelease,undefined);
 }
});
