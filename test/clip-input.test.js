import test from 'node:test';
import assert from 'node:assert/strict';
import {validateClipMetadata,loadClip} from '../src/clip-input.js';
class StagedVideo extends EventTarget {
 constructor(){super();this.readyState=0;this.duration=4;this.videoWidth=1280;this.videoHeight=720}
 load(){}
 emit(name){this.dispatchEvent(new Event(name))}
}
test('valid video, audio-only, invalid duration and over-limit metadata',()=>{
 assert.equal(validateClipMetadata({duration:4,videoWidth:1280,videoHeight:720}),null);
 assert.match(validateClipMetadata({duration:4,videoWidth:0,videoHeight:0}),/No decodable video picture/);
 assert.match(validateClipMetadata({duration:NaN,videoWidth:1280,videoHeight:720}),/duration/);
 assert.match(validateClipMetadata({duration:1201,videoWidth:1280,videoHeight:720}),/20 minutes/);
});
test('staged metadata is not enough; wait until actual picture data',async()=>{
 const video=new StagedVideo();let resolved=false;
 const done=loadClip(video,'blob:staged').then(v=>{resolved=true;return v});
 video.emit('loadedmetadata');await Promise.resolve();assert.equal(resolved,false);
 video.readyState=2;video.emit('loadeddata');assert.equal(await done,video);
});
test('audio-only, decoder error, and timeout reject staging',async()=>{
 const audio=new StagedVideo();audio.videoWidth=audio.videoHeight=0;
 const a=loadClip(audio,'blob:audio');audio.emit('loadedmetadata');await assert.rejects(a,/No decodable video picture/);
 const broken=new StagedVideo();const b=loadClip(broken,'blob:broken');broken.emit('error');await assert.rejects(b,/Unsupported video codec/);
 const timeout=new StagedVideo();await assert.rejects(loadClip(timeout,'blob:timeout',{timeoutMs:2}),/timed out/);
});

test('duration may become finite after metadata; full validation waits for decoded picture',async()=>{
 const video=new StagedVideo();video.duration=Infinity;
 const pending=loadClip(video,'blob:staged');video.emit('loadedmetadata');
 video.duration=4;video.readyState=2;video.emit('loadeddata');assert.equal(await pending,video);
});
