// Normalized image coordinates. The crop changes model input, not the video or the reporting aspect ratio.
export const FULL_FRAME=Object.freeze({x:0,y:0,w:1,h:1});
const clamp=x=>Math.max(0,Math.min(1,x));
export function normalizeCrop(a,b,min=.1){
  if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))return null;
  const x=Math.min(clamp(a.x),clamp(b.x)),y=Math.min(clamp(a.y),clamp(b.y));
  const w=Math.max(clamp(a.x),clamp(b.x))-x,h=Math.max(clamp(a.y),clamp(b.y))-y;
  return w>=min&&h>=min?{x,y,w,h}:null;
}
export function pointInContainedImage(x,y,box,width,height){
  if(width<=0||height<=0||box.width<=0||box.height<=0)return null;
  const scale=Math.min(box.width/width,box.height/height);
  const w=width*scale,h=height*scale;
  return {x:clamp((x-box.left-(box.width-w)/2)/w),y:clamp((y-box.top-(box.height-h)/2)/h)};
}
export function mapLandmarks(points,crop=FULL_FRAME){
  return points?.map(p=>{
    // A predicted joint outside the observed crop is not visible evidence.
    const inside=p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
    return {x:crop.x+p.x*crop.w,y:crop.y+p.y*crop.h,z:Number.isFinite(p.z)?p.z*crop.w:null,visibility:inside?(p.visibility??1):0};
  })??null;
}
export function selectPose(poses,crop=FULL_FRAME){
  // Multiple detected poses may be another player or a spurious detection. Do not arbitrarily score pose zero.
  if(poses.length>1)return {landmarks:null,ambiguous:true,poseCount:poses.length};
  return {landmarks:mapLandmarks(poses[0],crop),ambiguous:false,poseCount:poses.length};
}
