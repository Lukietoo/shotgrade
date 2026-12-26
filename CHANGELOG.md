# Changelog
## 0.10.6 — Dec 26 2026
- Visibly label numeric estimates Limited when selected-arm range coverage is low or measured metrics are partial, without changing any confidence gate or scoring formula. Film badge, status, detailed report, multi-shot mean, JSON/CSV/HTML carry the same evidence limitations; clarify range vs shot-window denominator and selected arm.
- Actual low-range native H.264 fixture and normal licensed S1 desktop/mobile evidence communication regression, plus unchanged scope/hand behavior.

## 0.10.5 — Dec 26 2026
- Stage and decode each replacement video before discarding prior film/report, reject audio-only or invalid media, preserve previous paused review and annotations on rejection; valid replacement and synthetic switch retire old video URLs.
- Regression coverage for actual licensed S1 review, invalid replacement, sample decode/fetch failure, and optional actual native-rate H.264 fixture.

## 0.10.4 — Dec 26 2026
- Optional film-local release observation panel, no need to open detailed report. Explicit pause/decoded timeline guards, independent user marks, grade unchanged; original report offers a direct entry.
- Added actual S1 desktop/mobile workflow regression covering marking, jumping, playback lock, scope withholding, clearing and crop invalidation.

## 0.10.3 — Dec 26 2026
- When a broad selected shooter region has insufficient or ambiguous evidence, offer a guarded tighter area from observed body landmarks. Preview only, scrub and cancel/confirm explicitly; never expand outside the user region or silently change analysis.
- Actual wide left-shooter footage demonstrated recovery from zero candidates to two visible shot-like motion candidates after opt-in crop and reanalysis. No model or coaching accuracy claim.

## 0.10.2 — Dec 26 2026
- Confirm the actual above-head jump/set-shot type before showing an experimental numeric grade or coaching. Unconfirmed/other motion is pose evidence only; no hidden grade in JSON, CSV or report. Named sample techniques are disclosed and preselected; opening a new local clip resets the prior confirmation.
- Separate low global/local evidence, unsupported scope and no shot-like motion; update status after hand/manual/shot changes. Tentative pose boxes are labeled candidates.

## 0.10.1 — Dec 26 2026
- Preserve prior decoded video timestamp, selected cue, display zoom, pose and report evidence when reanalysis or ball scan is cancelled or fails. Commit new analysis only after decoding the target frame.
- Clearly label the on-film grade as a 2D form estimate; distinguish instantaneous frame labels from smoothed report evidence.
- Useful visible recovery actions for low evidence and no shot-like motion; full-width scrub rail on narrow phones.

## 0.10.0 — Dec 25 2026
- Film editor: finer source-registered annotation lines, labels and display-only fixed shooter zoom. Fit frame preserves the original view; zoom never changes analysis.
- Evidence-first coaching: confirm shooting hand, jump from a concise action to the supporting frame and highlight the relevant measured joint, keeping full report optional. Cues are withheld with insufficient/ambiguous evidence.
- Updated portfolio demo opens with the original licensed shot, then shows actual tracking and on-film feedback.

## 0.9.0 — Dec 25 2026
- Film-first sports video workspace replacing dashboard: actual pose boxes and image-plane elbow/knee labels, candidate ball boxes, small provisional score overlay, timeline markers, native-style transport and optional settings/report.
- Reference Kinovea and Media Chrome; use verified Impeccable CLI to audit and refine the design. Preserve local processing, previous evidence gates and exports.
- 53 unit tests, build, launcher, real sample film-first regression and eight browser suites passed during redesign, including upload, crop, range, playback, S9 ball and print report, dribble-only negative.

## 0.8.2 — Dec 25 2026
- Count invalid and other-segment frames in the confidence denominator; require at least 65% usable same-segment evidence in the shot window, display local coverage and clearly identify provisional grades.
- Compared Full vs Lite pose models; retain Lite. Specific overconfident low-evidence Full test now abstains. 53 tests, build and eight browser suites passed including independent wide landscape and street footage.

## 0.8.1 — Dec 25 2026
- Wait for decoded target frames, synchronize playback overlay to presented frames, avoid stale skeleton while seeking. Preserve selected framing when automatic scan is off.
- 52 unit tests, production build and seven browser suites pass; actual licensed S1/S9 and dribble-only negative reproduced.

## 0.8.0 — Dec 25 2026
- Stricter projection, repeated knee and hold evidence; per-metric measured count, omitted reasons and timestamped review cues.
- Loopback-only Python launcher with optional browser open.
- New independent real street shot, crowded free throw and dribble-only negative checks; 48 deterministic tests, production build, 8 browser suites and fresh source/portable archive tests passed. Added recent extension-motion gate and withhold overall grade below four measured metrics/75% weight.

## 0.7.1 — Dec 25 2026
- Short local uploads automatically analyze with manual opt-out; explicit left/right shooter framing presets and jump to candidate evidence.
- Added demo filming guide matching planned horizontal video. 43 tests, build, source-derived quick upload and general/crop/range/ball browser suites passed.

## 0.7.0 — Dec 25 2026
- Added one-click licensed S9 HD dribble sample with disclosed time/crop presets, source attribution and actual experimental ball scan.
- Added shot-by-shot evidence comparison, clickable review and standalone printable HTML session reports. Preserves missing metrics, provisional hand, human/automatic evidence and attribution.
- 43 deterministic tests, production build and five browser suites passed (including real S9 mobile emulation and printable report).

## 0.6.0 — Dec 25 2026
- Multi-scale wrist-focused ball scan, source box remapping/deduplication, stricter continuity, per-observation review and diagnostics. Actual HD S9 yielded partial associated detections; no reliable automatic release.
- Earlier extension selection avoids late-hold replacement; provisional auto shooting-hand warning and cue withholding for competing arms.
- 40 deterministic tests, production build and all four browser suites passed.

## 0.5.0 — Dec 25 2026
- Non-destructive time selection with scrubber marks, original-source timeline and range metadata in exports; long video input supported with 60-second inference cap.
- Time and crop changes invalidate stale analysis; outside-range manual marks and in-scan chart seeking/exports blocked.
- 34 deterministic tests, production build and all three browser suites passed; actual range-limited composite and independent Tolo free-throw benchmark.

## 0.4.0 — Dec 25 2026
- Split pose evidence at abrupt torso relocation/scale change, gaps and ambiguous reacquisition. Do not join movement phases across segments.
- Added human-entered visual release bracket, timestamp jumps, clear, and JSON/CSV export independent of form grade.
- 31 tests, build, browser smoke and crop browser suite passed. New independent real free-throw crowd benchmark abstained even with trimmed crop.

## 0.3.0 — Dec 25 2026
- Added actual model-input shooter crop with drag, numeric bounds, full-frame reset and output coordinate remapping.
- Added multi-pose ambiguity abstention and explicit UI warning. Full-frame S1 hit wall-art ambiguity; disclosed sample crop restored inference. Crowded Kobe fixture withheld grading.
- 23 deterministic tests, production build, browser smoke and crop browser suite passed.

## 0.2.2 — Dec 25 2026
- Added one-click evidence phase review and cue-specific timeline jumps. Clearly labeled pose extension estimate rather than release.
- Withheld coaching cues for ungraded candidate evidence.
- 18 deterministic tests, production build and browser smoke passed.

## 0.2.1 — Dec 25 2026
- Suppressed grades from interrupted pose motion and unobserved follow-through; visible early lowering remains measurable.
- Added restore automatic candidate controls after manual review.
- 18 deterministic tests passed; production build and browser smoke passed. New crowded frontal Kobe free throw fixture correctly yielded no score, despite high pose coverage. See HANDOFF for fixture attribution and limits.

## 0.2.0 — Dec 25 2026
- Added optional local sports-ball detector and strict association/separation evidence. It abstained on both real basketball samples (S1: 0 raw candidates; S9: 5 raw candidates but 0 associated). This is an experimental feature, not validated release timing.
- Added per-clip candidate count, mean score/range, CSV, frame stepping, playback speed, and sample attribution.
- Added model checksum verification, invalid codec recovery and cancellation browser tests. 14 deterministic tests passed, production build passed, browser tests passed including real PLOS S1 and S9 footage, no external requests.

## 0.1.0 — Dec 25 2026
- Scaffolded local-first Vite + MediaPipe Tasks Vision app with explicit privacy/no-upload behavior.
- Added video upload, 15fps pose sampling, cancellation, playback, skeleton overlay and angle chart.
- Added visible-motion gated automatic left/right shot candidate segmentation, manual release override, form metric rubric, abstention, and cues with scope caveats.
- Added synthetic demo, attribution-backed real basketball sample, interactive report and JSON export.
- Nine deterministic tests passed; production build succeeded. Browser verified real model inference on static and empty clips, plus real PLOS S1 shot candidate. Final combined sample test passed.
