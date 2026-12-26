import {cp,mkdir,readFile,rename,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
await mkdir('public/wasm',{recursive:true});
await cp('node_modules/@mediapipe/tasks-vision/wasm','public/wasm',{recursive:true});
await mkdir('public/models',{recursive:true});
const models=[
 {name:'pose_landmarker_lite.task',url:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',sha:'59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'},
 {name:'efficientdet_lite0.tflite',url:'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/1/efficientdet_lite0.tflite',sha:'40338edf5ec70d43e318b0a716a84d4564cd1802759a7a07170c7e43796dbf58'}
];
async function hash(file){try{return createHash('sha256').update(await readFile(file)).digest('hex')}catch{return null}}
for(const m of models){
 const file='public/models/'+m.name,partial=file+'.partial';
 if(await hash(file)===m.sha)continue;
 try{execFileSync('curl',['-fL','--retry','2','-o',partial,m.url],{stdio:'inherit'});if(await hash(partial)!==m.sha)throw new Error('Model checksum mismatch: '+m.name);await rename(partial,file)}
 finally{await rm(partial,{force:true})}
}
