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

// play() can settle after pause, a replacement clip or the next play click.
// Only the current request may start a frame loop or report a playback error.
export function createPlaybackController(){
  let generation=0;
  return {
    cancel(){generation++},
    async start(video,onPlaying,onError){
      const request=++generation;
      try{await video.play()}
      catch(error){
        if(request===generation)onError(error);
        return;
      }
      if(request===generation)onPlaying();
    }
  };
}
