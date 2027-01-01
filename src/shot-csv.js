import {evidenceAssessment} from './evidence.js';
// Shot-by-shot CSV export. Pure, so the column contract can be tested without a browser.
export const CSV_COLUMNS=Object.freeze(['shot','source','shooting_hand','shot_scope','set_s','extension_estimate_s','score','pose_evidence','arm_extension_deg','set_wrist_height_torso','knee_extension_deg','torso_lean_deg','hold_s','ball_status','ball_bracket_start_s','ball_bracket_end_s','user_contact_s','user_separation_s','range_start_s','range_end_s','source_duration_s','sample_id','hand_selection','selected_arm_range_coverage','shot_window_coverage','graded_metrics','total_metrics','limited_estimate','evidence_limitations']);
// Metric columns are filled by key, not by the order evaluateShot happens to list them in.
const METRIC_KEYS=['extension','set','legs','balance','hold'];
const fixed=x=>Number.isFinite(x)?x.toFixed(3):'';
export function csvField(value){
 const text=String(value??'');
 return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
}
export function shotCsv(result,{source='local',sample='',range=null,duration=null}={}){
 const lines=(result?.shots??[]).map((s,i)=>{
  const evidence=evidenceAssessment(result,s);
  const metric=key=>s.metrics?.find(m=>m.key===key)?.value??'';
  return [i+1,source,result.side,result.shotScope,fixed(s.setTime),fixed(s.releaseTime),s.score??'',fixed(s.confidence),...METRIC_KEYS.map(metric),
   s.ball?.status??'not-run',s.ball?.releaseBracket?.from??'',s.ball?.releaseBracket?.to??'',s.visualRelease?.contact??'',s.visualRelease?.separation??'',
   range?.start??0,range?.end??duration,duration,sample||'',result.handSelection?.mode??'',result.coverage??'',s.localCoverage??'',
   s.metricCoverage?.measured??'',s.metricCoverage?.total??'',evidence.limited,evidence.reasons.join('|')].map(csvField).join(',');
 });
 return [CSV_COLUMNS.join(','),...lines].join('\n');
}
