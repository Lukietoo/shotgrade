# ShotGrade film workspace

The main screen is a video review tool, not a marketing page or an analytics dashboard. Keep the footage larger than all secondary UI. The default view contains file selection, shooting hand and upload crop, the film, playback/scrub controls, shot marker, current-frame measurement overlays and one compact provisional form-grade readout. Settings and detailed report open only on demand. The video is not sent anywhere.

## Reference patterns
- Kinovea playback workspace (open-source sports-motion analysis): https://github.com/Kinovea/Kinovea and https://github.com/Kinovea/kinovea-docs/blob/master/source/observation/playback_ui.rst — inspect footage with measurements directly over image, compact transport, timeline and markers.
- Media Chrome (open-source browser media player controls): https://github.com/muxinc/media-chrome — player-centric transport layout and native video operation. Retained the existing local player code so the exact-frame analysis integration and offline workflow remain intact. No code from these reference projects was copied.
- Impeccable design detector: https://github.com/pbakaus/impeccable — actual local CLI scan using pinned npm wrapper 4.13.21 and official engine 0.1.56, SHA256 b0e021ff30bc3d5d7547c1306a09a7ca20dd8fe4bab3c73b38943167cf98f839, verified against its manifest. Ran on source and rendered local page, not a remote upload. This is a development-time audit, not an app runtime dependency.

## Visual decisions
Neutral charcoal workspace and readable system typography; one cyan annotation color. No hero, slogan, logo badge, gradients, score ring, dashboard cards, or decorative marketing copy. Tight frame-control bar with text icons; functional buttons and chronological shot marks. Pose skeleton and visible-joint box drawn in source pixel coordinates, angle labels anchored beside observed elbow and knee. No imaginary bounding boxes, trajectory, true release, or make/miss predictions. Ball labels mark only actual associated observations and are explicitly candidates. Toggle Overlay for an unobstructed film. The compact grade is provisional when the hand is automatic; details retain evidence and limitations.

## Quality
Each control has a task, meaningful disabled state and a clear label. Keep desktop and touch widths working without horizontal page overflow. Shortcuts: Space plays/pauses; left/right steps 1/15 second (not necessarily a source-video frame) when focus is not in a control. Respect visible source evidence and keep crop and time controls intact.

## Audit results, Dec 25
Static Impeccable scan of old UI flagged Inter and the rounded side-tab styling; redesigned source had no static regex findings. Rendered initial redesign flagged a flat type ramp and small functional text; corrected title hierarchy, labels, attribution font size and mobile edge padding. On the loaded S1 film workspace, the follow-up desktop and narrow-width CDP scans returned an empty findings list. The hover/focus check was time-limited (27 of 45 controls); this is not a comprehensive accessibility certification. Playwright verifies actual pose overlay pixels, clean-video toggle, separate report, transport, marker and mobile horizontal overflow. The previous analysis engine is unchanged.

On narrow screens, the compact grade docks immediately below the film so it cannot cover joint labels or the hoop. The film and its annotations remain the primary screen.

### v0.10.0 refinement
The film editor keeps native source coordinates for pose and ball annotation while applying the same view-only transform to video and canvas. A fixed shot-window zoom avoids a moving crop, and the user may return to the original frame. Coaching actions are intentionally small, warm-accented and tied to the underlying measured evidence; the full report stays separate. No gradient, oversized score, or additional dashboard. The same verified Impeccable engine was used to scan the new source; removed a redundant accent-side border flagged in the cue card. Static matching alone is not an accessibility audit.
