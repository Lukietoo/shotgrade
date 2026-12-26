// A requested timeline position is not proof that the browser has decoded it yet.
// In particular, currentTime may already equal the target while a seek is pending.
export async function seek(video,time,signal){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const atTarget=()=>Math.abs(video.currentTime-time)<.002;
  if(atTarget()&&!video.seeking&&video.readyState>=2)return;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail(new Error('Video frame timed out. Try an MP4 clip.')),8000);
    const cleanup=()=>{clearTimeout(timer);video.removeEventListener('seeked',ready);video.removeEventListener('loadeddata',ready);video.removeEventListener('error',error);signal?.removeEventListener('abort',abort)};
    const ready=()=>{if(!video.seeking&&atTarget()&&video.readyState>=2){cleanup();resolve()}};
    const fail=e=>{cleanup();reject(e)},error=()=>fail(new Error('Could not decode video frame.')),abort=()=>fail(new DOMException('Cancelled','AbortError'));
    video.addEventListener('seeked',ready);video.addEventListener('loadeddata',ready);video.addEventListener('error',error);signal?.addEventListener('abort',abort,{once:true});
    if(signal?.aborted){abort();return}
    try{if(!atTarget())video.currentTime=time;ready()}catch(e){fail(e)}
  });
}
