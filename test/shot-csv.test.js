import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/analysis.js';
import {demoFrames} from '../src/demo.js';
import {applyShotScope,SHOT_SCOPE} from '../src/shot-scope.js';
import {shotCsv,csvField,CSV_COLUMNS} from '../src/shot-csv.js';

// Minimal RFC 4180 reader for checking the export.
function parse(text){
 const rows=[[]];let field='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c;continue}
  if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(field);field=''}else if(c==='\n'){rows.at(-1).push(field);field='';rows.push([])}else field+=c;
 }
 rows.at(-1).push(field);return rows;
}
const graded=()=>applyShotScope(analyze(demoFrames(),{aspect:1.6,side:'right'}),SHOT_SCOPE.JUMP);

test('every CSV row has one value per column and starts with the header',()=>{
 const rows=parse(shotCsv(graded(),{source:'synthetic',range:{start:0,end:6},duration:6}));
 assert.deepEqual(rows[0],[...CSV_COLUMNS]);
 assert.equal(rows.length,3);
 for(const row of rows.slice(1))assert.equal(row.length,CSV_COLUMNS.length);
});

test('CSV values land under the named columns',()=>{
 const result=graded(),shot=result.shots[0];
 const [header,first]=parse(shotCsv(result,{source:'synthetic',range:{start:0,end:6},duration:6}));
 const get=name=>first[header.indexOf(name)];
 assert.equal(get('shot'),'1');assert.equal(get('source'),'synthetic');assert.equal(get('shooting_hand'),'right');assert.equal(get('shot_scope'),'jump');
 assert.equal(get('extension_estimate_s'),shot.releaseTime.toFixed(3));
 assert.equal(get('score'),String(shot.score));
 assert.equal(get('arm_extension_deg'),String(shot.metrics.find(m=>m.key==='extension').value));
 assert.equal(get('hold_s'),String(shot.metrics.find(m=>m.key==='hold').value??''));
 assert.equal(get('ball_status'),'not-run');assert.equal(get('range_end_s'),'6');assert.equal(get('hand_selection'),'user-selected');
});

test('metric columns follow metric keys, not metric order',()=>{
 const result=graded();
 const reordered={...result,shots:result.shots.map(s=>({...s,metrics:s.metrics.slice().reverse()}))};
 assert.equal(shotCsv(reordered,{duration:6}),shotCsv(result,{duration:6}));
});

test('a missing metric leaves its own column empty instead of shifting the others',()=>{
 const result=graded();
 const dropped={...result,shots:result.shots.map(s=>({...s,metrics:s.metrics.filter(m=>m.key!=='set')}))};
 const [header,row]=parse(shotCsv(dropped,{duration:6}));
 assert.equal(row.length,CSV_COLUMNS.length);
 assert.equal(row[header.indexOf('set_wrist_height_torso')],'');
 assert.equal(row[header.indexOf('knee_extension_deg')],String(result.shots[0].metrics.find(m=>m.key==='legs').value??''));
});

test('fields with commas, quotes or newlines are quoted',()=>{
 assert.equal(csvField('a,b'),'"a,b"');assert.equal(csvField('say "hi"'),'"say ""hi"""');assert.equal(csvField('x\ny'),'"x\ny"');
 assert.equal(csvField(null),'');assert.equal(csvField(1.5),'1.5');assert.equal(csvField(false),'false');
 const result=graded();
 const [header,row]=parse(shotCsv(result,{sample:'clip, "take 2"',duration:6}));
 assert.equal(row.length,CSV_COLUMNS.length);assert.equal(row[header.indexOf('sample_id')],'clip, "take 2"');
});

test('a result without shots exports only the header',()=>{
 assert.equal(shotCsv({shots:[]},{duration:3}),CSV_COLUMNS.join(','));
});
