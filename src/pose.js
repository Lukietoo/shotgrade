import { FilesetResolver, PoseLandmarker, ObjectDetector } from '@mediapipe/tasks-vision';
import {regionForShot,associateBall,wristFocusRegion,mapDetectorBox,deduplicateBallBoxes} from './ball.js';
import {segmentContinuity} from './continuity.js';
import {FULL_FRAME,selectPose} from './crop.js';
import {validateRange,sampleTimes} from './time-range.js';
import {seek} from './video-frame.js';
const base=import.meta.env.BASE_URL;
export async function loadPose(){
  const vision=await FilesetResolver.forVisionTasks(base+'wasm');
  const options={baseOptions:{modelAssetPath:base+'models/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5};
  return PoseLandmarker.createFromOptions(vision,options);
}
export async function scanVideo(video,{onProgress=()=>{},signal,fps=15,start=0,end=video.duration,crop=FULL_FRAME}={}){
  const checked=validateRange(start,end,video.duration);
  if(checked.error)throw new Error(checked.error);
  const times=sampleTimes(checked.range,fps);
  const model=await loadPose();
  const frames=[];const canvas=document.createElement('canvas');
  const rw=crop.w*video.videoWidth,rh=crop.h*video.videoHeight;
  const scale=Math.min(1,640/Math.max(rw,rh));
  canvas.width=Math.max(1,Math.round(rw*scale));canvas.height=Math.max(1,Math.round(rh*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const total=times.length;
  try{
    for(let i=0;i<total;i++){
      const t=times[i];
      await seek(video,t,signal);if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
      ctx.drawImage(video,crop.x*video.videoWidth,crop.y*video.videoHeight,rw,rh,0,0,canvas.width,canvas.height);
      const result=model.detectForVideo(canvas,Math.round((t-start)*1000)+1);
      frames.push({t,...selectPose(result.landmarks??[],crop)});
      if(i%3===0||i===total-1){onProgress((i+1)/total,frames.length);await new Promise(r=>setTimeout(r,0))}
    }
    return frames;
  }finally{model.close()}
}

export async function scanBall(video,frames,report,{signal,onProgress=()=>{}}={}){
  if(!report.shots.length)return [];
  const vision=await FilesetResolver.forVisionTasks(base+'wasm');
  const detector=await ObjectDetector.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'models/efficientdet_lite0.tflite',delegate:'CPU'},runningMode:'IMAGE',scoreThreshold:.25,maxResults:5,categoryAllowlist:['sports ball']});
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const out=[];let counter=0;const aspect=video.videoWidth/video.videoHeight;const segmented=segmentContinuity(frames,aspect).frames;
  const windows=report.shots.map(shot=>segmented.filter(f=>f.t>=shot.releaseTime-.8&&f.t<=shot.releaseTime+.8));
  const total=windows.reduce((n,x)=>n+x.length,0);
  try{
    for(let j=0;j<report.shots.length;j++){
      const shot=report.shots[j],window=windows[j],nearest=window.slice().sort((a,b)=>Math.abs(a.t-shot.releaseTime)-Math.abs(b.t-shot.releaseTime))[0];
      const broad={...regionForShot(nearest?.landmarks,report.side,aspect),source:'broad'};
      const samples=[];const diagnostics={broad:0,wristFocus:0,modelDetections:0,rejectedBoxes:0,rawBoxes:0,uniqueBoxes:0,regionsScanned:0};
      for(const f of window){
        if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
        await seek(video,f.t,signal);
        const focus=wristFocusRegion(f.landmarks,report.side,aspect);
        const regions=focus?[broad,focus]:[broad];
        const raw=[];
        for(const region of regions){
          if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
          const rw=region.w*video.videoWidth,rh=region.h*video.videoHeight,scale=Math.min(1,640/Math.max(rw,rh));
          canvas.width=Math.max(1,Math.round(rw*scale));canvas.height=Math.max(1,Math.round(rh*scale));
          ctx.drawImage(video,region.x*video.videoWidth,region.y*video.videoHeight,rw,rh,0,0,canvas.width,canvas.height);
          const detected=detector.detect(canvas).detections??[];
          const found=detected.map(d=>mapDetectorBox(d,region,canvas.width,canvas.height)).filter(Boolean);
          diagnostics.modelDetections+=detected.length;diagnostics.rejectedBoxes+=detected.length-found.length;
          diagnostics.regionsScanned++;diagnostics.rawBoxes+=found.length;diagnostics[region.source==='wrist-focus'?'wristFocus':'broad']+=found.length;
          raw.push(...found);
        }
        const balls=deduplicateBallBoxes(raw,aspect);
        diagnostics.uniqueBoxes+=balls.length;
        samples.push({...f,balls});counter++;
        if(counter%3===0||counter===total){onProgress(counter/total,counter);await new Promise(r=>setTimeout(r,0))}
      }
      out.push({...associateBall(samples,{aspect,side:report.side,estimate:shot.releaseTime}),diagnostics});
    }
    return out;
  }finally{detector.close()}
}
