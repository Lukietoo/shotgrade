// Describes already-observed evidence; does not change scoring or confidence gates.
export const LOW_RANGE_COVERAGE=.65;
export const COVERAGE_DEFINITION='Usable selected-arm pose observations divided by sampled frames in the analyzed range; not model accuracy. Shot-window coverage divides usable same-segment observations by all sampled assessment-window frames.';
const finite=x=>Number.isFinite(x);
const pct=x=>finite(x)?Math.round(x*100)+'%':'—';
export function evidenceAssessment(result,shot){
 const rangeCoverage=finite(result?.coverage)?result.coverage:null;
 const shotWindowCoverage=finite(shot?.localCoverage)?shot.localCoverage:null;
 const gradedMetrics=finite(shot?.metricCoverage?.measured)?shot.metricCoverage.measured:shot?.metrics?.filter(m=>finite(m.score)).length??null;
 const totalMetrics=finite(shot?.metricCoverage?.total)?shot.metricCoverage.total:shot?.metrics?.length??null;
 const graded=finite(shot?.score);
 const lowRange=finite(rangeCoverage)&&rangeCoverage<LOW_RANGE_COVERAGE;
 const partialMetrics=graded&&finite(gradedMetrics)&&finite(totalMetrics)&&gradedMetrics<totalMetrics;
 const reasons=graded?[...(lowRange?['low-range-coverage']:[]),...(partialMetrics?['partial-metrics']:[])]:[];
 return {selectedArm:result?.side??null,rangeCoverage,shotWindowCoverage,gradedMetrics,totalMetrics,provisionalHand:!!result?.handSelection?.provisional,limited:reasons.length>0,reasons};
}
export function evidenceCompact(e){
 return [finite(e.rangeCoverage)?pct(e.rangeCoverage)+' range':null,finite(e.shotWindowCoverage)?pct(e.shotWindowCoverage)+' shot':null,finite(e.gradedMetrics)&&finite(e.totalMetrics)?e.gradedMetrics+'/'+e.totalMetrics+' metrics':null].filter(Boolean).join(' · ');
}
export function evidenceWarning(e){
 if(!e.limited)return '';
 const text=[];
 if(e.reasons.includes('low-range-coverage'))text.push('Low '+(e.selectedArm?e.selectedArm+'-arm ':'')+'coverage across the analyzed range; the estimate uses observations around the detected shot, not the full range.');
 if(e.reasons.includes('partial-metrics'))text.push('Some rubric metrics were not measured; the estimate uses only measured metrics.');
 return text.join(' ')+' Review the actual film and framing before interpreting this estimate; coverage is not accuracy.';
}
export function gradeLabel(result,shot,scope){
 if(!finite(shot?.score))return scope==='unconfirmed'?'Confirm shot type':scope==='other'?'Pose only':'Evidence limited';
 const e=evidenceAssessment(result,shot);
 return e.limited?(e.provisionalHand?'Provisional, limited 2D':'Limited 2D estimate'):e.provisionalHand?'Provisional 2D estimate':'2D form estimate';
}
