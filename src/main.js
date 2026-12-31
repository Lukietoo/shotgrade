import './style.css';
import './film-cues.css';
import {filmCues,cueAtFrame,drawCueHighlight,placeFilmCue} from './film-cues.js';
import {analyze,CONNECTIONS,SIDES,features,sessionStats} from './analysis.js';
import {demoFrames,demoDuration} from './demo.js';
import {scanVideo,scanBall} from './pose.js';
import {FULL_FRAME,normalizeCrop,pointInContainedImage} from './crop.js';
import {markRelease,retainReleaseMarks} from './release-review.js';
import {defaultRange,validateRange,inRange} from './time-range.js';
import {SAMPLE_CLIPS} from './samples.js';
import {makeSessionReport,comparisonTable} from './report.js';
import {shotFocus,filmGeometry} from './film-view.js';
import {seek,createPlaybackController} from './video-frame.js';
import {loadClip} from './clip-input.js';
import {evidenceAssessment,evidenceCompact,evidenceWarning,gradeLabel,COVERAGE_DEFINITION,LOW_RANGE_COVERAGE} from './evidence.js';
import {SHOT_SCOPE,applyShotScope,tipsWithheldMessage,reviewStatus} from './shot-scope.js';
import {suggestPoseCrop} from './suggest-crop.js';
const $=s=>document.querySelector(s);
const time=t=>Number.isFinite(t)?t.toFixed(2)+'s':'—';
const pct=x=>Math.round(x*100)+'%';
let frames=[],result=null,selected=0,mode='empty',aspect=1.6,clock=0,duration=0,playing=false,animation=0,videoFrameCallback=null,active=null,speed=1,fileUrl=null,sample=false,side='auto',scanId=0,crop=null,cropEditing=false,draftStart=null,draftEnd=null,analysisRange=null,sampleLoading=false,mediaLoading=false;
let zoomMode='fit',zoomBounds=null;
let filmCueList=[], preferredFilmCue=null, displayedFilmCue=null;
let suggestedArea=null,suggestionPreview=null,releaseOpen=false;
const previewLocks=new Map();
function lockPreviewControls(){
 if(!suggestionPreview)return;
 for(const el of document.querySelectorAll('#side,#shotType,#ballScan,#manual,#restoreAuto,#markStart,#markEnd,#rangeStart,#rangeEnd,#applyRange,#clearRange,#shots button,#timelineMarks button,[data-compare-index]')){if(!previewLocks.has(el))previewLocks.set(el,el.disabled);el.disabled=true;}
}
function unlockPreviewControls(){for(const [el,disabled] of previewLocks)el.disabled=disabled;previewLocks.clear();}
let shotScope=SHOT_SCOPE.UNCONFIRMED;
function scopedAnalysis(data,opts={}){return applyShotScope(analyze(data,{aspect,side,...opts}),shotScope)}
function setShotScope(value){shotScope=Object.values(SHOT_SCOPE).includes(value)?value:SHOT_SCOPE.UNCONFIRMED;$('#shotType').value=shotScope;}
function refreshReviewStatus(prefix=''){if(result)setStatus(prefix+reviewStatus(result,selected).text);}
$('#app').innerHTML=`
<header class="app-bar">
  <div class="brand">ShotGrade <span>Film review</span></div>
  <div class="header-right"><span class="private">Local video</span><button id="replace" class="primary">Open video</button></div>
</header>
<main>
  <div class="clip-bar"><div><h1 id="clipTitle">Film review</h1><span id="clipMeta" class="muted">Choose a video to start.</span></div>
    <div class="actions"><label>Shot type <select id="shotType" title="Confirm that all intended shots in this range are above-head jump or set shots; isolate one shot if mixed. The pose model does not classify shot type."><option value="unconfirmed">Unconfirmed</option><option value="jump">Jump / set shot</option><option value="other">Other / unsure</option></select></label><label>Shooting hand <select id="side"><option value="auto">Auto</option><option value="right">Right</option><option value="left">Left</option></select></label><label>Upload framing <select id="quickFocus"><option value="full">Full frame</option><option value="left">Shooter on left</option><option value="right">Shooter on right</option></select></label><button id="analyze" class="primary" disabled>Analyze</button><button id="cancel" class="secondary" hidden>Cancel</button></div>
  </div>
  <section class="film" aria-label="Video review">
    <div id="stage" class="stage"><video id="video" playsinline preload="metadata" hidden></video><canvas id="canvas" hidden></canvas>
      <div id="empty" class="empty"><svg width="42" height="35" viewBox="0 0 42 35" fill="none" aria-hidden="true"><rect x="1" y="1" width="40" height="33" rx="4" stroke="currentColor" stroke-width="1.5"/><path d="M17 11v13l10-6.5-10-6.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><strong>Open a shot video</strong><p>Drag a clip here, or choose a file.</p><button id="choose" class="primary">Choose video</button><div class="empty-examples"><button id="realSample" class="text-button">Try a real sample</button><button id="demo" class="text-button">Synthetic test</button></div><input id="file" type="file" accept="video/*" hidden></div>
      <div id="badge" hidden></div><button id="filmGrade" class="film-grade" hidden type="button" title="Experimental 2D pose rubric, not a validated coaching assessment. Open detailed shot report."><span id="filmGradeLabel">2D form estimate</span><strong id="filmGradeValue">—</strong><small id="filmGradePhase"></small><small id="filmGradeEvidence" hidden></small></button>
      <button id="filmCue" hidden type="button" title="Review this measured evidence frame"><strong id="filmCueTitle"></strong><small id="filmCueValue"></small><span id="filmCueTime"></span></button>
    </div>
    <div class="transport"><div class="controls"><button id="play" disabled aria-label="Play"><svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 1v12l10-6Z"/></svg></button><button id="back" disabled aria-label="Back one fifteenth of a second" title="Seek back approximately 0.07 seconds, not one native video frame">−0.07s</button><button id="forward" disabled aria-label="Forward one fifteenth of a second" title="Seek forward approximately 0.07 seconds, not one native video frame">+0.07s</button><div class="scrub-wrap"><input type="range" id="scrub" min="0" max="0" step=".01" value="0" disabled aria-label="Video timeline"><div id="timelineMarks" aria-label="Detected shot markers"></div></div><span id="time">0.00 / 0.00</span><select id="speed" aria-label="Playback speed"><option value="1">1×</option><option value=".5">0.5×</option><option value=".25">0.25×</option></select></div>
<select id="filmZoom" aria-label="Film framing" title="Shooter zoom enlarges only the visible shot area; analysis remains unchanged" disabled><option value="fit">Fit frame</option><option value="shooter">Shooter zoom</option></select><label class="toggle"><input id="overlay" type="checkbox" checked> Overlay</label><button id="ballScan" class="secondary" disabled title="Experimental ball candidate scan">Ball track</button><button id="releaseToggle" class="secondary" type="button" hidden aria-expanded="false" aria-controls="releaseReview">Mark release</button></div><div id="releaseReview" class="release-review film-release" hidden><div class="phase-caption"><strong>Ball release review</strong><span>Manual observation</span></div><p class="muted">Pause and scrub to the last visible hand–ball contact and first visible separation. Mark only what you can see. For finer positions use the timeline (the step buttons move 1/15 s, not native video frames). Marks do not change the form score.</p><div class="release-marks"><button id="markContact" class="secondary">Mark last contact</button><button id="markSeparation" class="secondary">Mark first separation</button></div><div id="releaseMarks" class="muted" role="status"></div><div class="release-marks"><button id="jumpContact" class="secondary" hidden>Review contact</button><button id="jumpSeparation" class="secondary" hidden>Review separation</button><button id="clearRelease" class="secondary" hidden>Clear marks</button></div></div>
    <div class="progress" hidden id="progress"><div id="progressBar"></div></div>
    <div id="filmStatus" class="film-status"><p id="status" role="status" aria-live="polite">Film an above-head jump or set shot from the side. Keep the shooter’s whole body visible.</p><button id="reviewHelp" class="text-button" type="button" hidden></button><button id="reviewCancel" class="text-button" type="button" hidden>Cancel preview</button><div id="cueActions" hidden><button id="cueHint" class="text-button" type="button" hidden>Confirm shooting hand to review cues</button><button id="cueJump" class="text-button" type="button" hidden></button><button id="cueNext" class="text-button" type="button" title="Review next cue" aria-label="Review next cue" hidden>Next ›</button></div><button id="viewReport" class="text-button" disabled>Full report</button></div>
  </section>
  <p id="sampleCredit" hidden class="muted sample-credit"></p>
  <div class="review-strip"><div id="phaseReview" class="phase-review" hidden></div><div id="shots" class="shots"><span class="muted">Detected shot candidates will appear here.</span></div></div>
  <div class="utility-row"><div class="example-list"><span>Examples</span><button id="trySample" class="text-button">S1</button><button id="tryDribble" class="text-button">S9</button><button id="tryDemo" class="text-button">Synthetic</button></div><span class="muted">Your footage stays on this device.</span></div>
  <details id="settings" class="drawer"><summary>Analysis settings <span>Crop, range, automatic scan</span></summary><div class="drawer-body">
    <div id="quickOptions" class="quick-options"><label class="quick-toggle"><input id="quickAuto" type="checkbox" checked> Analyze short uploads automatically</label><p class="muted">Keep the entire shooter visible at normal playback speed, one second before and after the shot.</p></div><div id="cropControls" class="crop-controls" hidden><div><button id="editCrop" class="secondary">Select shooter area</button><button id="clearCrop" class="secondary" hidden>Use full frame</button><span id="cropState" class="muted">Full frame</span></div><p class="muted">Draw around one shooter, including feet and raised hands for the entire clip. A fixed crop is not identity tracking.</p><details id="cropNumbers"><summary>Set crop bounds with numbers</summary><div class="crop-inputs"><label>Left % <input type="number" id="cropLeft" min="0" max="100" value="0"></label><label>Top % <input type="number" id="cropTop" min="0" max="100" value="0"></label><label>Right % <input type="number" id="cropRight" min="0" max="100" value="100"></label><label>Bottom % <input type="number" id="cropBottom" min="0" max="100" value="100"></label><button id="applyCropBounds" class="secondary">Apply bounds</button></div></details></div>
<div id="rangeControls" class="crop-controls range-controls" hidden><div class="phase-caption"><strong>Analysis time range</strong><span id="rangeState" class="muted"></span></div><p class="muted">Keep the set and follow-through. Only the selected time range is analyzed; the original video stays intact.</p><div class="range-inputs"><label>Start (seconds) <input id="rangeStart" type="number" min="0" step=".01"></label><button id="markStart" class="secondary">Set start here</button><label>End (seconds) <input id="rangeEnd" type="number" min="0" step=".01"></label><button id="markEnd" class="secondary">Set end here</button><button id="applyRange" class="secondary">Apply time range</button><button id="clearRange" class="secondary">Reset range</button></div><div class="range-track" aria-hidden="true"><i id="rangeHighlight"></i></div></div>

  </div></details>
  <details id="reportDetails" class="drawer"><summary>Detailed report <span>Measurements, chart and exports</span></summary><div class="drawer-body report-layout">
    <section class="report-section"><h2>Shot mechanics</h2><div class="legend"><span>Elbow</span><span>Knee</span><small class="muted">Median of up to 3 usable samples · on-film angles are instantaneous 2D estimates</small></div><canvas id="chart" width="720" height="170" aria-label="Elbow and knee angles over time"></canvas><div id="sessionSummary" class="session-summary" hidden></div><details id="comparison" class="comparison" hidden><summary>Compare shot measurements</summary><p class="muted">Compare similar views and measured metrics. Missing values are not zeros; grades are experimental.</p><div id="comparisonTable"></div></details></section>
    <section class="report-section"><div class="panel score-panel"><div class="score-top"><div class="ring" id="ring"><div><strong id="score">—</strong><small>/ 100</small></div></div><div><h2 id="scoreTitle">Ready to analyze</h2><p id="summary">An experimental above-head jump/set-shot rubric based on visible 2D movement, not whether the shot goes in.</p></div></div><div class="confidence"><span id="coverageLabel">Selected-arm range coverage</span><strong id="coverage">—</strong></div><div id="sceneWarning" class="scene-warning" role="status" hidden></div><div class="confidence"><span>Shooting hand</span><strong id="hand">—</strong></div><p id="handWarning" class="muted" hidden></p><div class="confidence"><span>Pose evidence (heuristic)</span><strong id="conf">—</strong></div><div id="metricCoverage" class="muted" hidden></div><p id="estimateWarning" class="muted evidence-warning" hidden></p><div id="metrics" class="metrics"></div><div class="divider"></div><h3>Coaching cues</h3><div id="tips"><p class="muted">Your most useful cues will appear after analysis.</p></div><div id="ballReport" class="ball-report" hidden></div><div id="reportRelease" class="release-review" hidden><div class="phase-caption"><strong>Ball release review</strong><span>Manual observation</span></div><p id="reportReleaseMarks" class="muted"></p><button id="openReleaseFromReport" class="text-button" type="button">Review release on film ↗</button></div><button id="manual" class="secondary wide" disabled>Use current frame as extension estimate</button><button id="restoreAuto" class="secondary wide" hidden>Restore automatic candidates</button><button id="export" class="secondary wide" disabled>Export analysis JSON</button><button id="exportCsv" class="secondary wide" disabled>Export shot CSV</button><button id="exportReport" class="secondary wide" disabled>Download printable report</button></div><div class="note"><strong>Understand the score.</strong><p>Experimental 2D pose heuristics for user-selected above-head jump/set shots only, not a validated coaching assessment or shot-type detector. The release marker estimates arm extension; optional ball tracking reports visible separation evidence only, not true release, wrist snap, arc or makes/misses. Camera angle and occlusion matter.</p></div></section>
  </div></details>
</main>`;
let v=$('#video');
const canvas=$('#canvas'),ctx=canvas.getContext('2d'),scrub=$('#scrub');
const setStatus=(t)=>$('#status').textContent=t;
function dockGrade(){const parent=matchMedia('(max-width:700px)').matches?$('#filmStatus'):$('#stage');if($('#filmGrade').parentNode!==parent)parent.append($('#filmGrade'))}
dockGrade();window.addEventListener('resize',()=>{dockGrade();if(mode!=='empty'&&!active){refreshFilmZoom();draw()}});
function viewGeometry(w,h){
 return filmGeometry(canvas.clientWidth,canvas.clientHeight,w,h,zoomMode==='shooter'&&!cropEditing&&!active?zoomBounds:null);
}
function refreshFilmZoom(){
 zoomBounds=mode==='video'&&!active&&!cropEditing&&!result?.scene?.blocked?shotFocus(frames,result?.shots[selected],result?.series):null;
 const canZoom=!!zoomBounds&&filmGeometry(canvas.clientWidth,canvas.clientHeight,v.videoWidth,v.videoHeight,zoomBounds).zoom>1;
 if(!canZoom)zoomMode='fit';
 const control=$('#filmZoom');control.disabled=!canZoom;control.value=zoomMode;control.title=canZoom?'Shooter zoom changes the displayed framing only. Analysis remains unchanged.':zoomBounds?'Already tightly framed; fit view keeps the entire visible shooter.':'Shooter zoom is available after reliable shot evidence is detected.';
}
function fitFilm(){zoomMode='fit';zoomBounds=null;v.style.transform=canvas.style.transform='none';$('#stage').classList.remove('shooter-zoom');$('#filmZoom').value='fit';$('#filmZoom').disabled=true;}
$('#filmZoom').onchange=e=>{if(!zoomBounds||active||cropEditing){e.target.value='fit';return}zoomMode=e.target.value;draw()};
function setPlayIcon(on){const b=$('#play');b.setAttribute('aria-label',on?'Pause':'Play');b.innerHTML=on?'<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 1h3v12H3zM8 1h3v12H8z"/></svg>':'<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 1v12l10-6Z"/></svg>'}
const playback=createPlaybackController();
function stop(){playback.cancel();playing=false;v.pause();cancelAnimationFrame(animation);if(videoFrameCallback!==null&&v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(videoFrameCallback);videoFrameCallback=null;setPlayIcon(false)}
function followVideo(){
 if(!playing||mode!=='video')return;
 if(typeof v.requestVideoFrameCallback==='function'){
  videoFrameCallback=v.requestVideoFrameCallback((_,metadata)=>{videoFrameCallback=null;if(!playing||mode!=='video'||active)return;clock=metadata.mediaTime;draw();followVideo()});
 }else animation=requestAnimationFrame(()=>{if(!playing||mode!=='video'||active)return;clock=v.currentTime;draw();followVideo()});
}
function nearest(t){if(!frames.length||mode==='video'&&!inRange(t,analysisRange))return null; let lo=0,hi=frames.length-1;while(lo<hi){let m=(lo+hi)>>1;if(frames[m].t<t)lo=m+1;else hi=m} const n=lo>0&&Math.abs(frames[lo-1].t-t)<Math.abs(frames[lo].t-t)?frames[lo-1]:frames[lo];return Math.abs(n.t-t)<=.075?n:null}
function selectFilmCue(cue,{scroll=false}={}){
 if(!cue||active||cropEditing||mode!=='video')return;
 preferredFilmCue=cue.key;go(cue.time);
 if(scroll)$('#stage').scrollIntoView({block:'center',behavior:'smooth'});
}
$('#cueJump').onclick=()=>selectFilmCue(displayedFilmCue);
$('#cueHint').onclick=()=>{$('#side').focus();$('#side').scrollIntoView({block:'nearest',behavior:'smooth'})};
$('#filmCue').onclick=()=>selectFilmCue(displayedFilmCue);
$('#cueNext').onclick=()=>{
 const i=filmCueList.findIndex(c=>c.key===displayedFilmCue?.key);
 selectFilmCue(filmCueList[(i+1)%filmCueList.length]);
};
function syncFilmCue(f){
 const enabled=mode==='video'&&$('#overlay').checked&&!active&&!cropEditing&&filmCueList.length>0;
 const current=enabled&&!playing&&!v.seeking&&v.readyState>=2?cueAtFrame(filmCueList,f,clock,preferredFilmCue):null;
 displayedFilmCue=enabled?(current??filmCueList.find(c=>c.key===preferredFilmCue)??filmCueList[0]):null;
 const needsHand=mode==='video'&&$('#overlay').checked&&!active&&!cropEditing&&result?.handSelection?.provisional&&Number.isFinite(result?.shots[selected]?.score);
 $('#cueActions').hidden=!displayedFilmCue&&!needsHand;$('#filmCue').hidden=!current;
 $('#cueHint').hidden=!needsHand;$('#cueJump').hidden=!displayedFilmCue;
 if(!displayedFilmCue){$('#cueNext').hidden=true;return null;}
 const i=filmCueList.indexOf(displayedFilmCue);
 $('#cueJump').textContent=displayedFilmCue.title+' · '+time(displayedFilmCue.time)+' ↗';
 $('#cueJump').setAttribute('aria-label','Review cue '+(i+1)+' of '+filmCueList.length+': '+displayedFilmCue.title+' at '+time(displayedFilmCue.time));
 $('#cueJump').dataset.time=String(displayedFilmCue.time);$('#cueJump').dataset.key=displayedFilmCue.key;
 $('#cueJump').title='Review '+displayedFilmCue.title.toLowerCase()+' at '+time(displayedFilmCue.time);
 $('#cueNext').hidden=filmCueList.length<2;$('#cueNext').textContent=(i+1)+'/'+filmCueList.length+' ›';
 if(current){
  $('#filmCueTitle').textContent=current.title;
  $('#filmCueValue').textContent=current.value;$('#filmCueTime').textContent='2D pose evidence · '+time(current.time);
  $('#filmCue').dataset.time=String(current.time);$('#filmCue').dataset.key=current.key;
 }
 return current;
}
function draw(){
  syncReleaseControls();
  const w=mode==='demo'?800:v.videoWidth||800,h=mode==='demo'?500:v.videoHeight||500;
  const geometry=viewGeometry(w,h),overlayScale=geometry.scale;
  // Keep text and thin marks crisp on low-resolution zoomed clips and HiDPI
  // displays. All drawing coordinates remain in the original image plane.
  const density=overlayScale*(window.devicePixelRatio||1)>1.05&&w*h*4<=6_000_000?2:1;
  if(canvas.width!==w*density||canvas.height!==h*density){canvas.width=w*density;canvas.height=h*density}
  ctx.setTransform(density,0,0,density,0,0);
  ctx.clearRect(0,0,w,h);
  v.style.transform=canvas.style.transform=geometry.transform;
  $('#stage').classList.toggle('shooter-zoom',geometry.zoom>1);
  if(mode==='demo'){ctx.fillStyle='#151c24';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#34404a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,h*.94);ctx.lineTo(w,h*.94);ctx.stroke();ctx.strokeStyle='#8b6846';ctx.strokeRect(w*.78,h*.18,w*.025,h*.1);ctx.beginPath();ctx.moveTo(w*.70,h*.28);ctx.lineTo(w*.83,h*.28);ctx.stroke();ctx.fillStyle='#8a98a5';ctx.font='12px sans-serif';ctx.fillText('NO REAL FOOTAGE',18,52)}
  const f=mode==='video'&&(v.seeking||active||v.readyState<2)?null:nearest(clock),l=f?.landmarks;
  if(l&&($('#overlay').checked||mode==='demo')&&!cropEditing){
    ctx.lineCap='round';ctx.lineWidth=1.55/overlayScale;
    for(const [a,b] of CONNECTIONS){const p=l[a],q=l[b];if(!p||!q||(p.visibility??1)<.55||(q.visibility??1)<.55)continue;ctx.beginPath();ctx.moveTo(p.x*w,p.y*h);ctx.lineTo(q.x*w,q.y*h);ctx.strokeStyle='#0b1219ac';ctx.lineWidth=3.1/overlayScale;ctx.stroke();ctx.strokeStyle=(a%2===0&&b%2===0)?'#73e0ff':'#d5e5f1';ctx.lineWidth=1.55/overlayScale;ctx.stroke()}
    for(const i of [0,11,12,13,14,15,16,23,24,25,26,27,28]){const p=l[i];if(!p||(p.visibility??1)<.55)continue;ctx.beginPath();ctx.arc(p.x*w,p.y*h,1.75/overlayScale,0,Math.PI*2);ctx.fillStyle='#f9f4e8';ctx.fill();ctx.strokeStyle='#101820';ctx.lineWidth=.65/overlayScale;ctx.stroke()}
  }
  if(l&&result&&($('#overlay').checked||mode==='demo')&&!cropEditing){
    const visible=l.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.visibility??1)>=.55&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
    const {x0:visibleLeft,y0:visibleTop,x1:visibleRight,y1:visibleBottom}=geometry.bounds;const size=11/overlayScale,padding=8/overlayScale;
    const tag=(label,x,y,align='left')=>{
      ctx.font='600 '+size+'px system-ui,sans-serif';const tw=ctx.measureText(label).width+size*.85,th=size*1.55;
      const edge=2/overlayScale;const px=Math.max(visibleLeft+edge,Math.min(visibleRight-tw-edge,align==='right'?x-tw:x)),py=Math.max(visibleTop+edge,Math.min(visibleBottom-th-edge,y));
      ctx.fillStyle='#101820e8';ctx.fillRect(px,py,tw,th);ctx.strokeStyle='#73e0ff';ctx.lineWidth=.7/overlayScale;ctx.strokeRect(px,py,tw,th);ctx.fillStyle='#f5faff';ctx.fillText(label,px+size*.42,py+size*1.12);
    };
    if(visible.length>=8){
      const x0=Math.max(0,Math.min(...visible.map(p=>p.x*w))-padding),x1=Math.min(w,Math.max(...visible.map(p=>p.x*w))+padding);
      const y0=Math.max(0,Math.min(...visible.map(p=>p.y*h))-padding),y1=Math.min(h,Math.max(...visible.map(p=>p.y*h))+padding);
      ctx.strokeStyle='#73e0ff';ctx.lineWidth=1/overlayScale;ctx.strokeRect(x0,y0,x1-x0,y1-y0);
      tag(!result.shots.length||result.coverage<LOW_RANGE_COVERAGE?'POSE CANDIDATE':'POSE EST.',x0,Math.max(visibleTop,y0-size*1.8));
      const ftr=features(f,result.side,aspect),ids=SIDES[result.side];
      if(ftr.valid){
        const elbow=l[ids.e],knee=l[ids.k],right=x1+padding+size*7<visibleRight;
        if(Number.isFinite(ftr.elbow))tag('Elbow '+Math.round(ftr.elbow)+'°',right?x1+padding:x0-padding,elbow.y*h-size*.78,right?'left':'right');
        if(Number.isFinite(ftr.knee)&&knee)tag('Knee '+Math.round(ftr.knee)+'°',right?x1+padding:x0-padding,knee.y*h-size*.78,right?'left':'right');
      }
    }
  }
  const track=result?.shots[selected]?.ball?.track;
  if(track?.length&&$('#overlay').checked&&mode==='video'&&!v.seeking&&!active&&!cropEditing){
    const nearest=track.reduce((best,p)=>!best||Math.abs(p.t-clock)<Math.abs(best.t-clock)?p:best,null);
    const recent=nearest&&Math.abs(nearest.t-clock)<.05?[nearest]:[];
    for(const p of recent){
      const x=(p.x-p.w/2)*w,y=(p.y-p.h/2)*h;
      ctx.lineWidth=1.2/overlayScale;ctx.strokeStyle='#fdde68';ctx.strokeRect(x,y,p.w*w,p.h*h);
      const size=11/overlayScale;
      ctx.font='600 '+size+'px system-ui,sans-serif';const label='Ball candidate',tw=ctx.measureText(label).width+size*.8,px=Math.max(geometry.bounds.x0,Math.min(geometry.bounds.x1-tw,x)),py=Math.max(geometry.bounds.y0,Math.min(geometry.bounds.y1-size*1.5,y-size*1.6));ctx.fillStyle='#101820e8';ctx.fillRect(px,py,tw,size*1.5);ctx.fillStyle='#fdde68';ctx.fillText(label,px+size*.4,py+size*1.1)
    }
  }
  const roi=mode==='video'?(draftStart&&draftEnd?normalizeCrop(draftStart,draftEnd,.001):suggestionPreview??crop):null;
  if(roi&&(cropEditing||!result)){ctx.fillStyle='#060a0d55';ctx.fillRect(0,0,w,roi.y*h);ctx.fillRect(0,(roi.y+roi.h)*h,w,h*(1-roi.y-roi.h));ctx.fillRect(0,roi.y*h,roi.x*w,roi.h*h);ctx.fillRect((roi.x+roi.w)*w,roi.y*h,w*(1-roi.x-roi.w),roi.h*h);ctx.strokeStyle='#a8d9a9';ctx.lineWidth=Math.max(2,w/350);ctx.strokeRect(roi.x*w,roi.y*h,roi.w*w,roi.h*h);}
  const reviewedCue=syncFilmCue(f);
  if(reviewedCue){drawCueHighlight(ctx,reviewedCue,w,h,overlayScale);placeFilmCue($('#filmCue'),$('#stage'),f,reviewedCue,w,h,geometry,[$('#badge'),$('#filmGrade')]);}
  scrub.value=clock;$('#time').textContent=clock.toFixed(2)+' / '+duration.toFixed(2);
}
function chart(){
 const el=$('#chart'),c=el.getContext('2d'),w=el.width,h=el.height; c.clearRect(0,0,w,h);
 c.fillStyle='#1b1e22';c.fillRect(0,0,w,h);c.font='12px system-ui';c.textAlign='left';
 const left=35,right=w-12,top=14,bottom=h-25,range=mode==='video'&&analysisRange?analysisRange:{start:0,end:duration},span=range.end-range.start||1,x=t=>left+(right-left)*(t-range.start)/span,y=a=>bottom-(bottom-top)*a/180;
 for(const k of [0,60,120,180]){c.strokeStyle='#293034';c.beginPath();c.moveTo(left,y(k));c.lineTo(right,y(k));c.stroke();c.fillStyle='#7c878c';c.fillText(k+'°',3,y(k)+4)}
 if(!result)return;
 for(const s of result.shots){c.fillStyle='#8fd9ef26';c.fillRect(x(s.setTime),top,Math.max(2,x(s.releaseTime)-x(s.setTime)),bottom-top);c.strokeStyle='#8fd9ef';c.beginPath();c.moveTo(x(s.releaseTime),top);c.lineTo(x(s.releaseTime),bottom);c.stroke()}
 for(const [k,color] of [['elbow','#8fd9ef'],['knee','#a8d9a9']]){c.strokeStyle=color;c.lineWidth=2;c.beginPath();let prev=null;for(const p of result.series){if(p[k]===null){prev=null;continue}if(prev===null||p.t-prev.t>.25||p.segment!==prev.segment)c.moveTo(x(p.t),y(p[k]));else c.lineTo(x(p.t),y(p[k]));prev=p}c.stroke()}
 for(let i=0;i<=4;i++){c.fillStyle='#7c878c';c.fillText((range.start+span*i/4).toFixed(1)+'s',Math.min(w-30,x(range.start+span*i/4)),h-5)}
}
function refreshRecoveryActions(){
 const help=$('#reviewHelp'),cancel=$('#reviewCancel'),review=reviewStatus(result,selected);
 suggestedArea=mode==='video'&&!active&&!sample&&!cropEditing&&review.action==='crop'?suggestPoseCrop(frames,crop,{aspect}):null;
 const preview=!!suggestionPreview&&cropEditing;
 const action=preview?'apply-suggestion':suggestedArea?'preview-suggestion':review.action;
 help.hidden=!!active||mode!=='video'||(!preview&&cropEditing)||!action;
 help.dataset.action=action??'';
 help.textContent=preview?'Apply suggested area':suggestedArea?'Review suggested area ↗':review.action==='crop'?'Adjust shooter area ↗':review.action==='scope'?'Confirm shot type ↗':'Review time range ↗';
 cancel.hidden=!preview||!!active;
 if(preview)lockPreviewControls();
}
function beginSuggestedCrop(){
 if(active||mode!=='video'||!suggestedArea)return;
 const {x,y,w,h}=suggestedArea;
 stop();fitFilm();cropEditing=true;suggestionPreview={x,y,w,h};draftStart=draftEnd=null;
 $('#settings').open=true;$('#filmGrade').hidden=true;$('#analyze').disabled=true;
 setStatus('Preview only. Scrub through the range to check the entire shooter, then apply or draw your own area.');
 updateCropControls();refreshRecoveryActions();draw();$('#stage').scrollIntoView({block:'center',behavior:'instant'});
}
function render(){
 refreshFilmZoom();
 refreshRecoveryActions();
 const s=result?.shots[selected];
 filmCueList=mode==='video'?filmCues(result,selected,frames,{range:analysisRange,aspect}):[];
 if(!filmCueList.some(c=>c.key===preferredFilmCue))preferredFilmCue=null;
 $('#timelineMarks').replaceChildren();
 if(result&&duration>0)result.shots.forEach((shot,i)=>{const marker=document.createElement('button');marker.type='button';marker.className='timeline-marker'+(i===selected?' current':'');marker.style.left=Math.max(0,Math.min(100,100*shot.releaseTime/duration))+'%';marker.title='Shot '+(i+1)+' · '+time(shot.releaseTime);marker.setAttribute('aria-label',marker.title);marker.disabled=!!active;marker.onclick=()=>{if(active||suggestionPreview)return;selected=i;go(shot.releaseTime);refreshReviewStatus();render()};$('#timelineMarks').append(marker)});
 const evidence=evidenceAssessment(result,s),warning=evidenceWarning(evidence);
 $('#viewReport').disabled=!result||!!active;$('#filmGrade').hidden=!s||!$('#overlay').checked||!!active||cropEditing;$('#filmGradeLabel').textContent=gradeLabel(result,s,shotScope);$('#filmGradeValue').textContent=s?.score==null?'No grade':s.score+'/100';$('#filmGradePhase').textContent=s?'Arm extension '+time(s.releaseTime):'';
 $('#filmGrade').classList.toggle('limited-evidence',evidence.limited);
 $('#filmGradeEvidence').hidden=!evidence.limited;$('#filmGradeEvidence').textContent=evidence.limited?evidenceCompact(evidence):'';
 $('#filmGrade').title='Experimental 2D pose rubric, not a validated coaching assessment. '+(warning?warning+' ':'')+'Open detailed shot report.';
 $('#estimateWarning').hidden=!warning;$('#estimateWarning').textContent=warning;
 $('#coverageLabel').textContent=result?(result.side==='left'?'Left':'Right')+'-arm range coverage':'Selected-arm range coverage';
 $('#score').textContent=s?.score??'—';$('#ring').style.setProperty('--progress',(s?.score??0)+'%');
 $('#scoreTitle').textContent=s?.score!=null?'Shot '+(selected+1)+(evidence.limited?' limited form estimate':' form score'):result?'No reliable grade':'Ready to analyze';
 $('#summary').textContent=result?.scene?.blocked?'Multiple pose detections make subject identity ambiguous. Select just one shooter or shorten the time range, then reanalyze.':s?s.score===null?'Grade withheld · '+(s.scoreWithheldReason??'Insufficient evidence'):(result.handSelection?.provisional?'Provisional heuristic score · ':'Heuristic score · ')+(s.manual?'manual estimate at '+time(s.releaseTime)+' · one candidate':'extension estimate at '+time(s.releaseTime)):result?(result.coverage<LOW_RANGE_COVERAGE?'Too little visible pose evidence. Tighten the shooter crop or re-record.':'No shot-like motion found. Review the selected range or choose an extension frame.'):'Review visible movement, not whether the shot goes in.';
 $('#coverage').textContent=result?pct(result.coverage):'—';
 const ambiguous=result?.scene?.ambiguousFrames??0,breaks=result?.scene?.continuityBreaks??0,gaps=result?.scene?.gapBreaks??0;
 const warnings=[];
 if(ambiguous)warnings.push(result.scene.blocked?ambiguous+' frames had multiple pose detections. Grade withheld; isolate the shooter with a crop or time range.':ambiguous+' ambiguous pose frame(s) ignored.');
 if(breaks)warnings.push(breaks+' abrupt torso position/scale change(s). Shots spanning these breaks are not graded.');
 if(gaps)warnings.push(gaps+' pose gap(s) interrupted motion evidence.');
 if(result&&result.coverage<LOW_RANGE_COVERAGE)warnings.push('Low usable selected-arm range coverage. Keep the actual shooting hand selected; move closer or choose a tighter full-body crop and try again.');
 $('#sceneWarning').hidden=!warnings.length;
 if(warnings.length)$('#sceneWarning').textContent=warnings.join(' ')+' Check that the overlay follows your shooter.';
 updateCropControls();updateRangeControls();
 $('#hand').textContent=result?result.side+(side==='auto'?' (auto estimate)':''):'—';
 $('#handWarning').hidden=!result?.handSelection?.provisional||!result?.shots.length;
 if(result?.handSelection?.provisional)$('#handWarning').textContent=shotScope!==SHOT_SCOPE.JUMP?'Automatic arm selection is an unconfirmed pose-motion estimate.':result.handSelection.competing?'Both arms show similar shot motion. Score is provisional; select your shooting hand to unlock coaching cues.':'Automatic arm selection uses pose motion, not ball contact. Confirm your shooting hand before interpreting the score.';
 $('#conf').textContent=s?pct(s.confidence)+' evidence index':'—';
 $('#metricCoverage').hidden=!s;
 if(s){const m=s.metricCoverage??{measured:s.metrics.filter(x=>x.score!==null).length,total:s.metrics.length};$('#metricCoverage').textContent=(Number.isFinite(m.observed)?m.observed+' of '+m.total+' pose measures observed':m.measured+' of '+m.total+' metrics graded')+(s.score===null?' · grade withheld':m.measured<m.total?' · partial evidence, missing values excluded':'')+(Number.isFinite(s.localCoverage)?' · '+pct(s.localCoverage)+' usable shot-window frames':'')+'. Not an accuracy probability.';}

 $('#metrics').innerHTML=s?s.metrics.map(m=>`<div class="metric"><div><span>${m.label}</span><strong>${m.value===null?'Not measured':m.value+' '+m.unit}</strong></div><div class="bar"><i style="width:${m.score??0}%"></i></div><small>${m.score===null?'Not graded'+(m.evidence?.reason?' · '+m.evidence.reason:''):m.score+' / 100 · '+(Number.isFinite(m.evidence?.time)?time(m.evidence.time):'pose evidence')}</small></div>`).join(''):'';
 $('#tips').innerHTML=s?s.tipsWithheld?'<p class="muted">'+tipsWithheldMessage(s.tipsWithheld)+'</p>':s.tips.length?s.tips.map(m=>`<div class="tip"><b>${m.label}</b><p>${m.tip}</p></div>`).join(''):(s.score===null?'<p class="muted">Not enough reliable movement evidence for coaching cues. Review or re-record the clip.</p>':'<p class="muted">No major flags within these heuristic ranges. Review the footage to confirm.</p>'):'<p class="muted">No confident candidate yet. Record the entire shooting motion in frame.</p>';
 $('#shots').innerHTML=result?.shots.length?result.shots.map((s,i)=>`<button class="shot ${i===selected?'selected':''}" data-shot="${i}"><span>Shot ${i+1}</span><small>${time(s.releaseTime)} · ${s.manual?'manual':'extension'}</small></button>`).join(''):'<span class="muted">No shot candidates detected.</span>';
 $('#shots').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(active||suggestionPreview)return;selected=Number(b.dataset.shot);go(result.shots[selected].releaseTime);refreshReviewStatus();render()});
 const phases=s?[['Set position',s.setTime],['Arm extension',s.releaseTime],['Last visible hold',s.endTime]]:[];
 const panel=$('#phaseReview');panel.hidden=!s;
 if(s){
  panel.innerHTML='<div class="phase-caption"><strong>Review the evidence</strong><span>Pose-based timestamps</span></div><div class="phase-buttons">'+phases.map(([name,t],i)=>`<button class="secondary" data-phase="${i}" ${active||i===2&&s.endTime<=s.releaseTime?'disabled':''}><small>${name}</small><b>${time(t)}</b></button>`).join('')+'</div>';
  panel.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(!active)go(phases[Number(b.dataset.phase)][1])});
 }
 $('#tips').querySelectorAll('.tip').forEach((tip,i)=>{
   if(!s?.tips[i])return;const key=s.tips[i].key;
   const t=s.tips[i].evidence?.time??(key==='set'||key==='legs'?s.setTime:key==='hold'?s.endTime:s.releaseTime);
   const button=document.createElement('button');button.className='cue-link';button.textContent='Review at '+time(t)+' ↗';button.disabled=!!active;button.onclick=()=>{if(!active){const cue=filmCueList.find(c=>c.key===key&&Math.abs(c.time-t)<1e-5);if(cue)selectFilmCue(cue,{scroll:true});else {go(t);$('#stage').scrollIntoView({block:'center',behavior:'smooth'})}}};tip.append(button);
 });
 const b=s?.ball;$('#ballReport').hidden=!b;
  if(b){$('#ballReport').innerHTML=b.releaseBracket?`<b>Sports-ball separation observed</b><p>${time(b.releaseBracket.from)}–${time(b.releaseBracket.to)} · ${b.observations} associated observations. Experimental image-plane evidence, not exact release.</p><button id="ballJump" class="secondary">Review separation frame</button>`:`<b>${b.status==='partial-track'?'Partial ball track':'Ball not reliably detected'}</b><p>${b.observations} associated observations (${b.rawDetections??0} detector candidates). No reliable release bracket; pose estimate retained.</p>`;if(b.diagnostics){const d=document.createElement('p');d.className='muted';d.textContent='Multi-scale scan: '+b.diagnostics.regionsScanned+' regions, '+b.diagnostics.modelDetections+' model detections, '+b.diagnostics.rejectedBoxes+' rejected, '+b.diagnostics.uniqueBoxes+' unique boxes. Broad '+b.diagnostics.broad+' · wrist focus '+b.diagnostics.wristFocus+'.';$('#ballReport').append(d)}if(b.track?.length){const note=document.createElement('p');note.className='muted';note.textContent='Candidate boxes are model observations, not verified contact. Jump to an observation to inspect the actual video.';$('#ballReport').append(note);const row=document.createElement('div');row.className='ball-observations';b.track.forEach((p,i)=>{const btn=document.createElement('button');btn.className='secondary';btn.type='button';btn.textContent=time(p.t);btn.title='Inspect candidate '+(i+1);btn.onclick=()=>{if(!active)go(p.t)};row.append(btn)});$('#ballReport').append(row)}const jump=$('#ballJump');if(jump)jump.onclick=()=>{if(!active)go((b.releaseBracket.from+b.releaseBracket.to)/2)}}
 syncReleasePanel();
  $('#ballScan').disabled=mode!=='video'||!result?.shots.length||!!active||mediaLoading||sampleLoading;
  const summary=result?sessionStats(result.shots):null;$('#sessionSummary').hidden=!summary||summary.count<2;
  if(summary&&summary.count>=2)$('#sessionSummary').innerHTML=`<div><small>Candidates</small><strong>${summary.count}</strong></div><div><small>Scored</small><strong>${summary.scored}</strong></div><div><small>Avg. estimate${result.shots.some(s=>evidenceAssessment(result,s).limited)?' · includes limited estimates':''}</small><strong>${summary.mean??'—'}</strong></div><div><small>Score range</small><strong>${summary.spread===null?'—':summary.spread+' pts'}</strong></div>`;
  $('#back').disabled=$('#forward').disabled=mode==='empty'||!!active;
  $('#restoreAuto').hidden=!result?.manualMode;$('#restoreAuto').disabled=!!active;
 $('#comparison').hidden=!result||result.shots.length<2;
 if(result&&result.shots.length>=2){$('#comparisonTable').innerHTML=comparisonTable(result.shots,{provisional:!!result.handSelection?.provisional,interactive:true,rangeCoverage:result.coverage,side:result.side});$('#comparisonTable').querySelectorAll('[data-compare-index]').forEach(b=>b.onclick=()=>{if(active||suggestionPreview)return;selected=Number(b.dataset.compareIndex);go(result.shots[selected].releaseTime);refreshReviewStatus();render()});}
 $('#export').disabled=$('#exportCsv').disabled=$('#exportReport').disabled=!result||!!active;lockPreviewControls();chart();draw();
}
function go(t){stop();clock=Math.max(0,Math.min(duration,t));if(mode==='video')v.currentTime=clock;draw()}
function updateCropControls(){
 const available=mode==='video'&&v.videoWidth>0&&!v.hidden&&!canvas.hidden;
 $('#cropControls').hidden=!available;
 $('#editCrop').disabled=!available||!!active;$('#clearCrop').disabled=!!active;
 $('#editCrop').textContent=cropEditing?'Cancel selection':'Select shooter area';
 $('#clearCrop').hidden=!crop;
 $('#cropState').textContent=cropEditing?'Drag around the shooter':crop?'Shooter area selected':'Full frame';
 canvas.classList.toggle('crop-editing',cropEditing);
 $('#applyCropBounds').disabled=!!active;
}
function updateRangeControls(){
 const available=mode==='video'&&!!analysisRange&&v.videoWidth>0&&!v.hidden&&!canvas.hidden;
 $('#rangeControls').hidden=!available;
 for(const id of ['rangeStart','rangeEnd','markStart','markEnd','applyRange','clearRange'])$('#'+id).disabled=!!active;
 if(available){
  $('#rangeState').textContent=time(analysisRange.start)+' – '+time(analysisRange.end)+' · '+time(analysisRange.end-analysisRange.start);
  $('#rangeHighlight').style.left=(100*analysisRange.start/duration)+'%';
  $('#rangeHighlight').style.width=(100*(analysisRange.end-analysisRange.start)/duration)+'%';
 }
}
function setRangeInputs(){
 if(!analysisRange)return;
 $('#rangeStart').value=String(analysisRange.start);$('#rangeEnd').value=String(analysisRange.end);
 $('#rangeStart').max=duration;$('#rangeEnd').max=duration;
}
function applyTimeRange(range){
 if(active||mediaLoading||mode!=='video'||!range)return;
 if(cropEditing)endCropEdit();
 const rangeChanged=analysisRange&&(Math.abs(range.start-analysisRange.start)>1e-6||Math.abs(range.end-analysisRange.end)>1e-6);
 if(rangeChanged&&!sample)setShotScope(SHOT_SCOPE.UNCONFIRMED);
 stop();analysisRange=range;frames=[];result=null;selected=0;setRangeInputs();
 go(range.start);$('#analyze').disabled=false;
 setStatus('Time range applied: '+time(range.start)+' – '+time(range.end)+'. Analyze again.');
 render();
}
$('#markStart').onclick=()=>{if(!active&&mode==='video'){$('#rangeStart').value=String(Math.round(clock*1000)/1000);setStatus('Start drafted. Apply time range to use it.')}};
$('#markEnd').onclick=()=>{if(!active&&mode==='video'){$('#rangeEnd').value=String(Math.min(duration,Math.round(clock*1000)/1000));setStatus('End drafted. Apply time range to use it.')}};
$('#applyRange').onclick=()=>{
 const checked=validateRange($('#rangeStart').valueAsNumber,$('#rangeEnd').valueAsNumber,duration);
 if(checked.error){setStatus(checked.error);return}
 applyTimeRange(checked.range);
};
$('#clearRange').onclick=()=>applyTimeRange(defaultRange(duration));
function setCropInputs(){
 const r=crop??FULL_FRAME;
 for(const [key,val] of [['Left',r.x],['Top',r.y],['Right',r.x+r.w],['Bottom',r.y+r.h]])$('#crop'+key).value=Math.round(val*100);
}
function endCropEdit(){const wasPreview=!!suggestionPreview;unlockPreviewControls();cropEditing=false;suggestionPreview=null;draftStart=draftEnd=null;updateCropControls();refreshFilmZoom();refreshRecoveryActions();if(wasPreview&&!active)$('#analyze').disabled=false;$('#filmGrade').hidden=!result?.shots[selected]||!$('#overlay').checked;draw()}
function applyCrop(region){
 if(active||mediaLoading||mode!=='video')return;
 stop();crop=region&&region.w>=.999&&region.h>=.999?null:region;
 unlockPreviewControls();cropEditing=false;suggestionPreview=null;draftStart=draftEnd=null;frames=[];result=null;selected=0;setCropInputs();
 setStatus(crop?'Shooter area selected. Analyze again; keep the entire motion inside this box.':'Full frame restored. Analyze again.');$('#analyze').disabled=false;render();
}
function resetCrop(){unlockPreviewControls();crop=null;cropEditing=false;suggestionPreview=null;draftStart=draftEnd=null;setCropInputs();}
function pointerPoint(e){return pointInContainedImage(e.clientX,e.clientY,canvas.getBoundingClientRect(),canvas.width,canvas.height)}
$('#editCrop').onclick=()=>{if(active||mediaLoading||mode!=='video')return;if(cropEditing){endCropEdit();setStatus('Selection cancelled.');return}stop();fitFilm();cropEditing=true;$('#filmGrade').hidden=true;$('#stage').scrollIntoView({block:'center',behavior:'instant'});setStatus('Draw a box around the shooter. Include hands above the head and feet.');updateCropControls();refreshRecoveryActions();draw()};
$('#clearCrop').onclick=()=>applyCrop(null);
$('#applyCropBounds').onclick=()=>{
 const vals=['Left','Top','Right','Bottom'].map(k=>$('#crop'+k).valueAsNumber/100);
 if(!vals.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||vals[2]<=vals[0]||vals[3]<=vals[1]){setStatus('Crop bounds must be 0–100%, with right and bottom larger than left and top.');return}
 const region=normalizeCrop({x:vals[0],y:vals[1]},{x:vals[2],y:vals[3]});
 if(!region){setStatus('Select an area covering at least 10% of the frame width and height.');return}
 applyCrop(region);
};
canvas.onpointerdown=e=>{if(!cropEditing||active||!e.isPrimary)return;e.preventDefault();stop();if(suggestionPreview){unlockPreviewControls();suggestionPreview=null;$('#analyze').disabled=false;refreshRecoveryActions();}draftStart=draftEnd=pointerPoint(e);canvas.setPointerCapture(e.pointerId);draw()};
canvas.onpointermove=e=>{if(cropEditing&&draftStart&&e.isPrimary){draftEnd=pointerPoint(e);draw()}};
canvas.onpointerup=e=>{if(!cropEditing||!draftStart||!e.isPrimary)return;const region=normalizeCrop(draftStart,pointerPoint(e));if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(region)applyCrop(region);else{draftStart=draftEnd=null;setStatus('Box too small. Draw around the entire shooter.');draw()}};
canvas.onpointercancel=()=>{draftStart=draftEnd=null;draw()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cropEditing){endCropEdit();return}if(active||mode==='empty'||cropEditing||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,select,button,summary,textarea,a,[contenteditable]'))return;if(e.code==='Space'){e.preventDefault();$('#play').click()}else if(e.key==='ArrowLeft'){e.preventDefault();go(clock-1/15)}else if(e.key==='ArrowRight'){e.preventDefault();go(clock+1/15)}});
function lockSourceButtons(){
 const locked=!!active||sampleLoading||mediaLoading;
 for(const id of ['choose','replace','realSample','trySample','tryDribble','demo','tryDemo','quickAuto','quickFocus','shotType'])$('#'+id).disabled=locked;
}
function updateSampleCredit(){
 const info=sample&&SAMPLE_CLIPS[sample],el=$('#sampleCredit');el.hidden=!info;el.replaceChildren();
 if(!info)return;
 el.append(document.createTextNode('Sample: '+info.title+' · '+info.creator+' · '));
 const link=document.createElement('a');link.href=info.sourceUrl;link.target='_blank';link.rel='noopener';link.textContent=info.license+' / source';el.append(link);
 el.append(document.createTextNode(' · '+info.modifications+'. Predefined shooter area'+(info.range?' and time range 2.00–3.80s':'')+' disclosed for this demo.'));
}
function ready(){ $('#clipMeta').textContent=duration.toFixed(2)+' s · '+(mode==='demo'?'synthetic landmarks':v.videoWidth+' × '+v.videoHeight);scrub.max=duration;$('#play').disabled=false;$('#back').disabled=$('#forward').disabled=false;scrub.disabled=false;$('#empty').hidden=true;$('#stage').style.aspectRatio=aspect;canvas.hidden=false;$('#badge').hidden=false;$('#badge').textContent=mode==='demo'?'SYNTHETIC DEMO':sample?'LICENSED SAMPLE':'LOCAL FOOTAGE';updateCropControls();updateRangeControls();}
function reset(){releaseOpen=false;stop();fitFilm();preferredFilmCue=null;resetCrop();analysisRange=null;frames=[];result=null;selected=0;clock=0;$('#analyze').disabled=true;$('#manual').disabled=true;$('#export').disabled=true;render()}
async function chooseFile(f,isSample=false){
 if(!f)return false;if(active||mediaLoading||(sampleLoading&&!isSample)){setStatus('Wait for the current video operation to finish.');return false}
 const nextScope=isSample?SHOT_SCOPE.JUMP:mode==='empty'?shotScope:SHOT_SCOPE.UNCONFIRMED;
 const previousMode=mode;
 const candidate=document.createElement('video');
 candidate.playsInline=true;candidate.preload='auto';candidate.setAttribute('aria-hidden','true');
 candidate.style.cssText='opacity:0;pointer-events:none;width:1px;height:1px;';
 $('#stage').append(candidate);
 let url=null,accepted=false;
 mediaLoading=true;lockSourceButtons();stop();syncReleaseControls();
 $('#analyze').disabled=true;$('#ballScan').disabled=true;
 setStatus('Opening video…');
 try{
  url=URL.createObjectURL(f);
  await loadClip(candidate,url);
  // The new source is decoded. Only now retire the old video and its review.
  reset();
  const old=v,oldUrl=fileUrl;
  candidate.id='video';candidate.style.cssText='';candidate.removeAttribute('aria-hidden');candidate.hidden=false;
  old.ontimeupdate=old.onseeked=old.onended=null;
  old.replaceWith(candidate);v=candidate;bindVideoEvents();
  old.removeAttribute('src');old.load();if(oldUrl)URL.revokeObjectURL(oldUrl);
  fileUrl=url;accepted=true;
  setShotScope(nextScope);sample=isSample;mode='video';
  $('#clipTitle').textContent=isSample?SAMPLE_CLIPS[isSample].title:(f.name||'Local clip');updateSampleCredit();
  duration=v.duration;aspect=v.videoWidth/v.videoHeight;analysisRange=defaultRange(duration);setRangeInputs();ready();
  $('#analyze').disabled=false;setStatus(duration>60?'Video ready. First 60 seconds selected; choose the shot time range before analysis.':'Video ready. Choose the shooting hand, then analyze.');draw();return true;
 }catch(e){
  // A failed staged source does not replace a working review or its evidence.
  if(!accepted&&previousMode==='empty')setShotScope(SHOT_SCOPE.UNCONFIRMED);
  setStatus(accepted?'Could not prepare the new video for analysis. Reopen a supported clip. '+e.message:e.message+(previousMode!=='empty'?' Previous film and review retained.':''));
  return false;
 }finally{
  if(!accepted){candidate.removeAttribute('src');candidate.load();candidate.remove();if(url)URL.revokeObjectURL(url)}
  mediaLoading=false;lockSourceButtons();
  if(!accepted){$('#analyze').disabled=mode!=='video'||!!suggestionPreview;$('#ballScan').disabled=mode!=='video'||!result?.shots.length||!!suggestionPreview||sampleLoading;syncReleaseControls();lockPreviewControls();if(mode!=='empty')draw()}
 }
}
async function chooseLocalFile(f){
 if(!await chooseFile(f))return;
 const focus=$('#quickFocus').value;
 if(aspect>=1.1&&focus!=='full')applyCrop({x:focus==='left'?0:.38,y:0,w:.62,h:1});
 else if(focus!=='full')setStatus('Portrait clip: full-frame analysis instead of horizontal-side preset.');
 if(!$('#quickAuto').checked){setStatus('Video ready. '+(crop?'Shooter area selected. ':'')+'Choose the shooting hand, then analyze.');return}
 if(duration>15){setStatus('Longer video ready. Select the shot time range, then Analyze clip.');return}
 await $('#analyze').onclick();
}
$('#choose').onclick=$('#replace').onclick=()=>$('#file').click();
$('#file').onchange=e=>{chooseLocalFile(e.target.files[0]);e.target.value=''};
$('#stage').ondragover=e=>{e.preventDefault();$('#stage').classList.add('drag')};$('#stage').ondragleave=()=>$('#stage').classList.remove('drag');$('#stage').ondrop=e=>{e.preventDefault();$('#stage').classList.remove('drag');chooseLocalFile(e.dataTransfer.files[0])};
$('#demo').onclick=$('#tryDemo').onclick=()=>{if(active||sampleLoading||mediaLoading)return;reset();setShotScope(SHOT_SCOPE.JUMP);sample=false;$('#clipTitle').textContent='Synthetic test';updateSampleCredit();mode='demo';duration=demoDuration;aspect=1.6;v.hidden=true;if(fileUrl){v.removeAttribute('src');v.load();URL.revokeObjectURL(fileUrl);fileUrl=null;}frames=demoFrames();ready();result=scopedAnalysis(frames);setStatus('Synthetic landmark fixture — demonstrates the report, not video inference.');render()};
async function openSample(id){
 if(active||sampleLoading||mediaLoading)return;
 const info=SAMPLE_CLIPS[id];if(!info)return;
 let opened=false;sampleLoading=true;lockSourceButtons();syncReleaseControls();$('#analyze').disabled=true;$('#ballScan').disabled=true;setStatus('Loading licensed '+info.title+'…');
 try{
  const response=await fetch(import.meta.env.BASE_URL+'samples/'+info.file);
  if(!response.ok)throw new Error('Licensed sample unavailable.');
  if(!await chooseFile(await response.blob(),id))return;
  opened=true;applyCrop(info.crop);
  if(info.range)applyTimeRange(info.range);
  sampleLoading=false;lockSourceButtons();
  await $('#analyze').onclick();
  if(id==='s9'&&sample===id&&result?.shots.length&&!active)await $('#ballScan').onclick();
 }catch(e){setStatus(e.message+(!opened&&mode!=='empty'?' Previous film and review retained.':''))}
 finally{sampleLoading=false;lockSourceButtons();$('#analyze').disabled=mode!=='video'||!!active||!!suggestionPreview;$('#ballScan').disabled=mode!=='video'||!result?.shots.length||!!active||!!suggestionPreview;syncReleaseControls();lockPreviewControls()}
}
$('#realSample').onclick=$('#trySample').onclick=()=>openSample('s1');
$('#tryDribble').onclick=()=>openSample('s9');
// These annotations refer to a specific candidate and shooting arm in the
// current decoded clip. Never carry them to newly matched pose evidence.
function retainUnchangedAnnotations(previous,next){
 if(!previous||previous.side!==next.side)return;
 for(const s of next.shots){
   const old=previous.shots.find(x=>Math.abs(x.releaseTime-s.releaseTime)<1e-6&&Math.abs(x.setTime-s.setTime)<1e-6);
   if(old?.ball)s.ball=old.ball;
   if(old?.visualRelease)s.visualRelease=old.visualRelease;
 }
}
$('#side').onchange=e=>{
 if(active||mediaLoading||sampleLoading||suggestionPreview){e.target.value=side;return}
 side=e.target.value;
 if(!frames.length)return;
 const previous=result,prior=selected;
 let next=scopedAnalysis(frames);
 if(previous?.side===next.side&&previous.manualMode){
   const manual=scopedAnalysis(frames,{manualTime:previous.shots[0]?.releaseTime??clock});
   if(manual.side===previous.side&&manual.shots.length){next=manual;next.manualMode=true;}
 }
 retainUnchangedAnnotations(previous,next);
 const oldShot=previous?.shots[prior];
 const matching=previous?.side===next.side&&oldShot?next.shots.findIndex(s=>Math.abs(oldShot.releaseTime-s.releaseTime)<1e-6&&Math.abs(oldShot.setTime-s.setTime)<1e-6):-1;
 result=next;selected=matching<0?0:matching;
 refreshReviewStatus();render();
};
$('#shotType').onchange=e=>{
 if(active||mediaLoading||sampleLoading||suggestionPreview){e.target.value=shotScope;return}
 const previous=result,prior=selected;
 setShotScope(e.target.value);
 if(!frames.length||!previous)return;
 const opts=previous.manualMode?{manualTime:previous.shots[0]?.releaseTime??clock}:{};
 result=scopedAnalysis(frames,opts);
 if(previous.manualMode)result.manualMode=true;
 retainUnchangedAnnotations(previous,result);
 selected=Math.min(prior,Math.max(0,result.shots.length-1));refreshReviewStatus();render();
};
$('#overlay').onchange=()=>{render()};
function openReport(){const el=$('#reportDetails');el.open=true;el.scrollIntoView({block:'start',behavior:'smooth'})}
$('#viewReport').onclick=$('#filmGrade').onclick=openReport;
$('#reviewCancel').onclick=()=>{if(!suggestionPreview||active)return;stop();endCropEdit();setStatus('Suggested area discarded. Previous review retained.');};
$('#reviewHelp').onclick=()=>{if(active||mediaLoading||mode!=='video')return;const action=$('#reviewHelp').dataset.action;if(action==='preview-suggestion'){beginSuggestedCrop();return;}if(action==='apply-suggestion'&&suggestionPreview){applyCrop(suggestionPreview);return;}if(action==='scope'){$('#shotType').focus();$('#shotType').scrollIntoView({block:'nearest',behavior:'smooth'});return;}$('#settings').open=true;if(action==='crop')$('#editCrop').click();else $('#rangeControls').scrollIntoView({block:'center',behavior:'smooth'});};
$('#play').onclick=()=>{if(mediaLoading||sampleLoading)return;if(cropEditing&&!suggestionPreview){endCropEdit()}if(playing){stop();draw();return}if(active)return;if(clock>=duration-.05)go(0);playing=true;setPlayIcon(true);syncReleaseControls();if(mode==='video'){v.playbackRate=speed;playback.start(v,followVideo,e=>{stop();draw();setStatus(e.message)});return}let last=performance.now();const tick=now=>{if(!playing)return;clock+=Math.min(.1,(now-last)/1000)*speed;last=now;if(clock>=duration){clock=duration;stop()}draw();if(playing)animation=requestAnimationFrame(tick)};animation=requestAnimationFrame(tick)};
function bindVideoEvents(){v.ontimeupdate=()=>{if(mode==='video'&&!active&&!playing){clock=v.currentTime;draw()}};v.onseeked=()=>{if(mode==='video'&&!active&&!playing){clock=v.currentTime;draw()}};v.onended=()=>{stop();clock=v.currentTime;draw()};}
bindVideoEvents();
scrub.oninput=()=>go(Number(scrub.value));
$('#speed').onchange=e=>{speed=Number(e.target.value);v.playbackRate=speed};
$('#back').onclick=()=>{if(!active)go(clock-1/15)};
$('#forward').onclick=()=>{if(!active)go(clock+1/15)};
$('#chart').onclick=e=>{if(!result||active)return;const r=e.target.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*e.target.width;const range=mode==='video'&&analysisRange?analysisRange:{start:0,end:duration};go(range.start+Math.max(0,Math.min(1,(px-35)/(e.target.width-47)))*(range.end-range.start))};
$('#analyze').onclick=async()=>{if(mode!=='video'||active||mediaLoading||sampleLoading||suggestionPreview)return;if(cropEditing)endCropEdit();stop();const savedTime=clock,savedZoom=zoomMode,savedCue=preferredFilmCue;fitFilm();const id=++scanId;const controller=new AbortController();active=controller;syncReleaseControls();syncFilmCue(null);$('#reviewHelp').hidden=true;$('#reviewCancel').hidden=true;$('#filmGrade').hidden=true;ctx.clearRect(0,0,canvas.width,canvas.height);lockSourceButtons();updateCropControls();updateRangeControls();$('#export').disabled=$('#exportCsv').disabled=$('#exportReport').disabled=true;$('#manual').disabled=true;$('#ballScan').disabled=true;$('#analyze').disabled=true;$('#play').disabled=true;$('#back').disabled=$('#forward').disabled=true;scrub.disabled=true;$('#cancel').hidden=false;$('#replace').disabled=true;$('#tryDemo').disabled=true;$('#trySample').disabled=true;$('#progress').hidden=false;$('#progressBar').style.width='0%';setStatus('Loading pose model…');let nextFrames,nextResult,targetTime=savedTime;
 try{
  nextFrames=await scanVideo(v,{signal:controller.signal,crop:crop??FULL_FRAME,start:analysisRange.start,end:analysisRange.end,onProgress:(p,n)=>{if(id!==scanId)return;$('#progressBar').style.width=pct(p);setStatus('Analyzing frames · '+n+' sampled · '+pct(p));}});
  if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
  nextResult=scopedAnalysis(nextFrames);
  targetTime=nextResult.shots[0]?.releaseTime??analysisRange.start;
  await seek(v,targetTime,controller.signal);
  if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
  // Commit a new result only after the actual frame is decoded. Old data stays
  // intact during a reanalysis, including cue selection and manual evidence.
  frames=nextFrames;result=nextResult;selected=0;releaseOpen=false;preferredFilmCue=null;clock=v.currentTime;
  refreshReviewStatus();
 }catch(e){
  const message=e.name==='AbortError'?'Analysis cancelled.':('Analysis failed: '+e.message);
  // The scan has been seeking through the video. Restore the prior decoded
  // review frame before drawing the retained pose/ball/cue data.
  $('#cancel').disabled=true;
  setStatus(message+' Restoring review frame…');
  try{await seek(v,Math.max(0,Math.min(duration,savedTime)));clock=v.currentTime;zoomMode=savedZoom;preferredFilmCue=savedCue;setStatus(message+(result?' Previous review restored.':' Video ready.'));}catch(restoreError){
   // Never claim restoration when the browser cannot decode the target.
   clock=Number.isFinite(v.currentTime)?v.currentTime:0;zoomMode='fit';preferredFilmCue=null;
   setStatus(message+' Could not restore prior frame; seek again or reopen the clip.');
  }
 }finally{
 active=null;$('#cancel').disabled=false;lockSourceButtons();$('#cancel').hidden=true;$('#replace').disabled=false;$('#tryDemo').disabled=false;$('#trySample').disabled=false;$('#progress').hidden=true;$('#analyze').disabled=false;$('#play').disabled=false;scrub.disabled=false;render()}};
$('#ballScan').onclick=async()=>{
 if(active||mediaLoading||sampleLoading||suggestionPreview||mode!=='video'||!result?.shots.length)return;
 stop();const saved=clock,savedZoom=zoomMode;fitFilm();const controller=new AbortController();active=controller;syncReleaseControls();syncFilmCue(null);$('#reviewHelp').hidden=true;$('#reviewCancel').hidden=true;$('#filmGrade').hidden=true;ctx.clearRect(0,0,canvas.width,canvas.height);lockSourceButtons();updateCropControls();updateRangeControls();$('#export').disabled=$('#exportCsv').disabled=$('#exportReport').disabled=true;
 $('#ballScan').disabled=true;$('#manual').disabled=true;$('#analyze').disabled=true;$('#play').disabled=true;$('#back').disabled=$('#forward').disabled=true;scrub.disabled=true;$('#replace').disabled=true;$('#tryDemo').disabled=true;$('#trySample').disabled=true;$('#cancel').hidden=false;$('#progress').hidden=false;$('#progressBar').style.width='0%';
 setStatus('Loading sports-ball detector…');
 try{const ball=await scanBall(v,frames,result,{signal:controller.signal,onProgress:(p,n)=>{$('#progressBar').style.width=pct(p);setStatus('Tracking sports ball near shot candidates · '+n+' frames · '+pct(p))}});
 if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
 await seek(v,Math.max(0,Math.min(duration,saved)),controller.signal);
 if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
 result.shots.forEach((s,i)=>s.ball=ball[i]);
 const n=ball.filter(x=>x.releaseBracket).length;setStatus(n?'Ball separation evidence in '+n+' candidate(s).':'Ball scan complete. No reliable separation bracket; pose estimates retained.');
 }catch(e){const message=e.name==='AbortError'?'Ball tracking cancelled.':'Ball tracking unavailable: '+e.message;$('#cancel').disabled=true;setStatus(message+' Restoring review frame…');try{await seek(v,Math.max(0,Math.min(duration,saved)));setStatus(message+' Previous review restored.');}catch(restoreError){setStatus(message+' Could not restore prior frame; seek again or reopen the clip.');}}
 finally{clock=Number.isFinite(v.currentTime)?v.currentTime:0;zoomMode=savedZoom;active=null;$('#cancel').disabled=false;lockSourceButtons();$('#analyze').disabled=false;$('#play').disabled=false;scrub.disabled=false;$('#replace').disabled=false;$('#tryDemo').disabled=false;$('#trySample').disabled=false;$('#cancel').hidden=true;$('#progress').hidden=true;render()}
};
function releaseAvailable(){return mode==='video'&&!!result?.shots[selected]&&!result?.scene?.blocked}
function releaseLocked(){return !!active||cropEditing||!!suggestionPreview||mediaLoading||sampleLoading}
function canMarkRelease(){return releaseAvailable()&&!releaseLocked()&&!playing&&v.paused&&!v.seeking&&v.readyState>=2&&inRange(v.currentTime,analysisRange)}
function canMarkExtension(){return !!frames.length&&!!result&&!result.scene?.blocked&&!releaseLocked()&&!playing&&(mode==='demo'||mode==='video'&&v.paused&&!v.seeking&&v.readyState>=2)}
function syncReleaseControls(){
 $('#manual').disabled=!canMarkExtension();
 const available=releaseAvailable(),locked=releaseLocked(),markable=canMarkRelease();
 $('#releaseToggle').hidden=!available;$('#releaseToggle').disabled=locked;
 for(const id of ['markContact','markSeparation'])$('#'+id).disabled=!markable;
 for(const id of ['jumpContact','jumpSeparation','clearRelease','openReleaseFromReport'])$('#'+id).disabled=!available||locked;
}
function syncReleasePanel(){
 const available=releaseAvailable();
 if(!available)releaseOpen=false;
 const annotation=available?result.shots[selected].visualRelease:null;
 const contact=annotation?.contact??null,separation=annotation?.separation??null;
 const text=contact!==null&&separation!==null?'User-marked separation bracket: '+time(contact)+'–'+time(separation):'Last contact: '+time(contact)+' · First separation: '+time(separation);
 $('#releaseToggle').textContent=annotation?'Release marks':'Mark release';
 $('#releaseToggle').setAttribute('aria-expanded',String(available&&releaseOpen));
 $('#releaseReview').hidden=!available||!releaseOpen;
 $('#reportRelease').hidden=!available;$('#reportReleaseMarks').textContent=text+' · User observations, not automatic release evidence.';
 $('#releaseMarks').textContent=text;
 $('#jumpContact').hidden=contact===null;$('#jumpSeparation').hidden=separation===null;$('#clearRelease').hidden=!annotation;
 $('#jumpContact').onclick=()=>{if(!releaseLocked()&&contact!==null)go(contact)};
 $('#jumpSeparation').onclick=()=>{if(!releaseLocked()&&separation!==null)go(separation)};
 syncReleaseControls();
}
$('#releaseToggle').onclick=()=>{if(!releaseAvailable()||releaseLocked())return;releaseOpen=!releaseOpen;syncReleasePanel()};
$('#openReleaseFromReport').onclick=()=>{if(!releaseAvailable()||releaseLocked())return;releaseOpen=true;syncReleasePanel();$('#releaseToggle').focus({preventScroll:true});$('#stage').scrollIntoView({block:'start',behavior:'smooth'})};
function recordRelease(kind){
 if(!canMarkRelease())return;
 const shot=result.shots[selected],marked=markRelease(shot.visualRelease,kind,v.currentTime,{duration,shot});
 if(marked.error){$('#releaseMarks').textContent=marked.error;return}
 shot.visualRelease=marked.annotation;render();
 setStatus('User-marked video observation saved for the selected shot. Heuristic grade unchanged.');
}
$('#markContact').onclick=()=>recordRelease('contact');
$('#markSeparation').onclick=()=>recordRelease('separation');
$('#clearRelease').onclick=()=>{if(!releaseAvailable()||releaseLocked())return;delete result.shots[selected].visualRelease;render();setStatus('Manual release observations cleared.')};
$('#cancel').onclick=()=>active?.abort();
$('#manual').onclick=()=>{
 if(!canMarkExtension())return;
 const t=mode==='video'?v.currentTime:clock;
 if(mode==='video'&&!inRange(t,analysisRange)){setStatus('Choose a frame inside the analyzed range.');return}
 const next=scopedAnalysis(frames,{manualTime:t});
 if(!next.shots.length){setStatus('No usable extension evidence at this frame. Choose a nearby visible frame with earlier set evidence. Previous review retained.');return}
 retainReleaseMarks(result,next,duration);
 result=next;result.manualMode=true;selected=0;
 go(result.shots[0].releaseTime);
 refreshReviewStatus('Manual arm extension at '+time(result.shots[0].releaseTime)+' · ');render();
};
$('#restoreAuto').onclick=()=>{if(active||suggestionPreview||!frames.length)return;const next=scopedAnalysis(frames);retainReleaseMarks(result,next,duration);result=next;selected=0;refreshReviewStatus('Automatic candidates restored · ');render()};
function reportPayload(){return {version:'0.10.6',analysisRange:mode==='video'?analysisRange:{start:0,end:duration},sourceDuration:duration,crop:crop??FULL_FRAME,source:mode==='demo'?'synthetic-landmarks':sample?'licensed-sample':'local-video',sampleInfo:sample?SAMPLE_CLIPS[sample]:null,notes:'Experimental 2D pose heuristics; optional sports-ball evidence is not exact release.',coverageDefinition:COVERAGE_DEFINITION,session:{...sessionStats(result.shots),limitedEstimates:result.shots.filter(s=>evidenceAssessment(result,s).limited).length},...result,shots:result.shots.map(s=>({...s,evidenceAssessment:evidenceAssessment(result,s)}))}}
function downloadText(text,mime,name){const u=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('#export').onclick=()=>{if(!result||active)return;downloadText(JSON.stringify(reportPayload(),null,2),'application/json','shotgrade-report.json')};
$('#exportReport').onclick=()=>{if(!result||active)return;downloadText(makeSessionReport(reportPayload()),'text/html','shotgrade-session-report.html')};
$('#exportCsv').onclick=()=>{if(!result||active)return;const columns=['shot','source','shooting_hand','shot_scope','set_s','extension_estimate_s','score','pose_evidence','arm_extension_deg','set_wrist_height_torso','knee_extension_deg','torso_lean_deg','hold_s','ball_status','ball_bracket_start_s','ball_bracket_end_s','user_contact_s','user_separation_s','range_start_s','range_end_s','source_duration_s','sample_id','hand_selection','selected_arm_range_coverage','shot_window_coverage','graded_metrics','total_metrics','limited_estimate','evidence_limitations'];const lines=result.shots.map((s,i)=>[i+1,mode==='demo'?'synthetic':sample?'licensed-sample':'local',result.side,result.shotScope,s.setTime.toFixed(3),s.releaseTime.toFixed(3),s.score??'',s.confidence.toFixed(3),...s.metrics.map(m=>m.value??''),s.ball?.status??'not-run',s.ball?.releaseBracket?.from??'',s.ball?.releaseBracket?.to??'',s.visualRelease?.contact??'',s.visualRelease?.separation??'',analysisRange?.start??0,analysisRange?.end??duration,duration,sample||'',result.handSelection?.mode??'',result.coverage??'',s.localCoverage??'',s.metricCoverage?.measured??'',s.metricCoverage?.total??'',evidenceAssessment(result,s).limited,evidenceAssessment(result,s).reasons.join('|')].join(','));const u=URL.createObjectURL(new Blob([[columns.join(','),...lines].join('\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=u;a.download='shotgrade-shots.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
chart();
