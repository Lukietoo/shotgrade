import test from 'node:test';
import assert from 'node:assert/strict';
import {seek} from '../src/video-frame.js';

class MockVideo extends EventTarget {
 constructor(){super();this.currentTime=1;this.readyState=2;this.seeking=false}
 finish(){this.seeking=false;this.dispatchEvent(new Event('seeked'))}
}
test('already-decoded target returns immediately',async()=>{
 const v=new MockVideo();await seek(v,1);
});
test('same timestamp with a pending seek waits for the decoded frame',async()=>{
 const v=new MockVideo();v.seeking=true;
 let completed=false;const p=seek(v,1).then(()=>completed=true);
 await Promise.resolve();assert.equal(completed,false);
 v.finish();await p;assert.equal(completed,true);
});
test('unrelated seek event does not resolve before requested timestamp',async()=>{
 const v=new MockVideo();v.seeking=true;
 let completed=false;const p=seek(v,2).then(()=>completed=true);
 v.currentTime=1;v.finish();await Promise.resolve();assert.equal(completed,false);
 v.currentTime=2;v.finish();await p;assert.equal(completed,true);
});
test('cancel a pending same-target seek without waiting for decode',async()=>{
 const v=new MockVideo();v.seeking=true;
 const c=new AbortController(),p=seek(v,1,c.signal);
 c.abort();await assert.rejects(p,{name:'AbortError'});
});
