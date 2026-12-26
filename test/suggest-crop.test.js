import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestPoseCrop} from '../src/suggest-crop.js';
// Synthetic landmark fixture only: no inference performance claim.
function pose(t,offset=0,scale=1){
 const l=Array(33).fill(null);
 const points={0:[.31,.4],11:[.28,.45],12:[.34,.45],13:[.27,.40],14:[.35,.40],15:[.26,.35],16:[.36,.35],23:[.29,.55],24:[.33,.55],25:[.29,.63],26:[.33,.63],27:[.29,.72],28:[.33,.72],31:[.28,.73],32:[.34,.73]};
 for(const[i,[x,y]] of Object.entries(points))l[i]={x:.3+(x-.3)*scale+offset,y:.55+(y-.55)*scale,visibility:1};
 return {t,landmarks:l};
}
const broad={x:0,y:0,w:.62,h:1};
const frames=Array.from({length:18},(_,i)=>pose(i/15,i*.001));
test('suggested crop covers every observed full-body point plus margin without modifying samples',()=>{
 const before=structuredClone(frames),r=suggestPoseCrop(frames,broad,{aspect:16/9});
 assert.ok(r&&r.observations===18&&r.w*r.h<broad.w*broad.h*.72);
 for(const f of frames)for(const p of f.landmarks.filter(Boolean))assert.ok(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);
 assert.deepEqual(frames,before);
});
test('never suggests unrestricted, already tight, short or mostly ambiguous clips',()=>{
 assert.equal(suggestPoseCrop(frames,null),null);
 assert.equal(suggestPoseCrop(frames,{x:0,y:0,w:1,h:1}),null);
 assert.equal(suggestPoseCrop(frames,{x:.2,y:.2,w:.3,h:.6}),null);
 assert.equal(suggestPoseCrop(frames.slice(0,5),broad),null);
 assert.equal(suggestPoseCrop(frames.map((f,i)=>({...f,ambiguous:i<4})),broad),null);
});
test('missing whole-body support or inconsistent scale is not a crop proposal',()=>{
 const missing=frames.map(f=>({...f,landmarks:f.landmarks.map((p,i)=>[15,16].includes(i)?null:p)}));
 assert.equal(suggestPoseCrop(missing,broad),null);
 const inconsistent=frames.map((f,i)=>pose(f.t,0,i<9?.6:1.6));
 assert.equal(suggestPoseCrop(inconsistent,broad,{aspect:16/9}),null);
});

test('suggested padding cannot expand beyond the user-selected input region',()=>{
 const edge=frames.map(f=>pose(f.t,.23));
 assert.equal(suggestPoseCrop(edge,broad,{aspect:16/9}),null);
});
