import {evidenceAssessment,LOW_RANGE_COVERAGE} from './evidence.js';
// The pose pipeline detects arm-extension-like motion; it is not a shot-type classifier.
// A user-confirmed above-head jump/set shot (or identified teaching sample) is
// the only context in which the experimental jump-shot rubric is applicable.
export const SHOT_SCOPE=Object.freeze({UNCONFIRMED:'unconfirmed',JUMP:'jump',OTHER:'other'});
export function scopeReason(scope){
 return scope===SHOT_SCOPE.OTHER?'This rubric is only for above-head jump/set shots; other motion is pose review only.':'Confirm the intended shots in this range are above-head jump/set shots, or isolate a single shot.';
}
export function scopeLabel(scope){
 return scope===SHOT_SCOPE.JUMP?'Above-head jump/set shot (selected; not detected)':scope===SHOT_SCOPE.OTHER?'Other or uncertain motion (pose review only)':'Unconfirmed shot type (pose review only)';
}
export function applyShotScope(result,scope=SHOT_SCOPE.UNCONFIRMED){
 if(!result)return null;
 if(!Object.values(SHOT_SCOPE).includes(scope))scope=SHOT_SCOPE.UNCONFIRMED;
 if(scope===SHOT_SCOPE.JUMP)return {...result,shotScope:scope};
 return {...result,shotScope:scope,score:null,shots:result.shots.map(s=>({
   ...s,score:null,scoreWithheldReason:scopeReason(scope),tips:[],
   tipsWithheld:scope===SHOT_SCOPE.OTHER?'unsupported-shot-type':'unconfirmed-shot-type',
   metrics:s.metrics.map(m=>({...m,score:null,tip:null})),
   metricCoverage:{measured:0,total:s.metrics.length,weight:0,observed:s.metrics.filter(m=>Number.isFinite(m.value)).length}
 }))};
}
export function tipsWithheldMessage(reason){
 if(reason==='unsupported-shot-type')return 'Other or uncertain motion: jump/set-shot coaching is not applicable.';
 if(reason==='unconfirmed-shot-type')return 'Confirm an above-head jump or set shot to use jump-shot coaching cues.';
 if(reason==='ambiguous-shooting-hand')return 'Select the shooting hand before using coaching cues; competing arms show similar pose motion.';
 return 'Select the shooting hand before using coaching cues.';
}
export function reviewStatus(result,selectedIndex=0){
 if(!result)return {text:'Choose a video to start.',action:null};
 const n=result.shots.length,coverage=Math.round(100*result.coverage),count=n+' candidate'+(n===1?'':'s'),s=result.shots[selectedIndex]??result.shots[0];
 const usable=coverage+'% usable '+(result.side?result.side+'-arm ':'')+'range frames';
 if(result.scene?.blocked)return {text:'Multiple pose detections. Isolate the shooter or shorten the time range.',action:'crop'};
 if(!n){
   if(result.coverage<LOW_RANGE_COVERAGE)return {text:'Not enough visible pose evidence. Move closer or adjust the shooter area; include raised hands and feet.',action:'crop'};
   return {text:'No shot-like motion detected. Review the set and finish or select a shorter range.',action:'range'};
 }
 if(result.shotScope!==SHOT_SCOPE.JUMP){
   return result.shotScope===SHOT_SCOPE.OTHER?
    {text:'Pose review · '+count+' · '+usable+'. Jump/set-shot rubric does not apply.',action:null}:
    {text:'Motion found · '+count+' · '+usable+'. Confirm the intended shots are above-head jump/set shots to estimate form.',action:'scope'};
 }
 if(s?.score===null){
   const low=result.coverage<LOW_RANGE_COVERAGE;
   return {text:'Motion found · '+count+' · '+usable+'. Not enough evidence for a 2D form estimate; keep the set and finish in view.',action:low?'crop':'range'};
 }
 const e=evidenceAssessment(result,s);
 if(e.limited){
   const window=Number.isFinite(e.shotWindowCoverage)?' · '+Math.round(100*e.shotWindowCoverage)+'% shot-window':'';
   const metrics=e.reasons.includes('partial-metrics')?' · '+e.gradedMetrics+'/'+e.totalMetrics+' metrics':'';
   return {text:'Limited 2D estimate · '+count+' · '+usable+window+metrics+'. Review the actual film and framing; evidence is not accuracy.',action:e.reasons.includes('low-range-coverage')?'crop':'range'};
 }
 return {text:'Analysis ready · '+count+' · '+usable+'.',action:null};
}
