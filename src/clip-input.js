// Validate a staged local video before replacing the user's current review.
// No extension-based rejection: phone containers can have different codecs.
export function validateClipMetadata({duration,videoWidth,videoHeight}){
 if(!Number.isFinite(duration)||duration<=0)return 'Could not read the clip duration.';
 if(!Number.isFinite(videoWidth)||!Number.isFinite(videoHeight)||videoWidth<=0||videoHeight<=0)return 'No decodable video picture. Choose a video file, not an audio-only recording.';
 if(duration>1200)return 'Choose a source video under 20 minutes. The selected analysis range is limited to 60 seconds.';
 return null;
}
export function loadClip(video,url,{timeoutMs=10000}={}){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>fail('Video load timed out. Try an H.264 MP4 or WebM copy.'),timeoutMs);
  function cleanup(){clearTimeout(timer);video.removeEventListener('loadedmetadata',metadata);video.removeEventListener('loadeddata',ready);video.removeEventListener('error',decodeError)}
  function fail(message){if(settled)return;settled=true;cleanup();reject(new Error(message))}
  function metadata(){
   // Some containers only resolve finite duration once data has arrived.
   // At the metadata event only reject already-known missing dimensions/oversize.
   if(video.videoWidth<=0||video.videoHeight<=0)fail('No decodable video picture. Choose a video file, not an audio-only recording.');
   else if(Number.isFinite(video.duration)&&video.duration>1200)fail('Choose a source video under 20 minutes. The selected analysis range is limited to 60 seconds.');
  }
  function ready(){
   if(settled||video.readyState<2)return;
   const error=validateClipMetadata(video);
   if(error){fail(error);return}
   settled=true;cleanup();resolve(video);
  }
  function decodeError(){fail('Unsupported video codec. Export as H.264 MP4 or WebM.')}
  video.addEventListener('loadedmetadata',metadata);video.addEventListener('loadeddata',ready);video.addEventListener('error',decodeError);
  try{video.src=url;video.load();ready()}catch(e){fail('Could not open video: '+e.message)}
 });
}
