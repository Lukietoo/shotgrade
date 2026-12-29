import test from 'node:test';
import assert from 'node:assert/strict';
import {seek,createPlaybackController} from '../src/video-frame.js';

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

test('a cancelled start cannot stop a newer play request or report a stale error',async()=>{
 const playback=createPlaybackController(),events=[];
 let rejectFirst;
 const first=new Promise((_,reject)=>{rejectFirst=reject});
 const start=play=>playback.start({play},()=>events.push('playing'),e=>events.push(e.message));
 const pending=start(()=>first);
 playback.cancel();
 await start(()=>Promise.resolve());
 rejectFirst(new DOMException('Interrupted','AbortError'));
 await pending;
 assert.deepEqual(events,['playing']);
});

test('a late play resolution cannot start a frame loop after pause or replacement',async()=>{
 const playback=createPlaybackController(),events=[];
 const pending=playback.start({play:()=>Promise.resolve()},()=>events.push('playing'),assert.fail);
 playback.cancel();
 await pending;
 assert.deepEqual(events,[]);
});

test('the active playback error still reaches the review',async()=>{
 const playback=createPlaybackController(),events=[];
 await playback.start({play:()=>Promise.reject(new Error('Unsupported'))},assert.fail,e=>events.push(e.message));
 assert.deepEqual(events,['Unsupported']);
});
