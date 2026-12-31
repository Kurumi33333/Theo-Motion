# Gate profiles and visual checkpoints

Set job.profile to mg (default), product-ui, game-fx, or technical.
MG retains the existing hero text, icon, geometry-plates and background pose rules.
Other profiles require visualReview checkpoints and do not require hero shots or pose deltas.
Brand, typography, component and audio checks remain active for all profiles.

Example job fields:

```json
{
  "profile": "product-ui",
  "visualReview": [
    {"t": 1.0, "roi": [0.2, 0.2, 0.5, 0.5]},
    {"t": 1.1, "roi": [0.2, 0.2, 0.5, 0.5], "minChange": 3},
    {"t": 2.0, "roi": [0.2, 0.2, 0.5, 0.5], "minChange": 3}
  ],
  "visualEvents": [
    {"zoomInEnd": 0.6, "click": 1.0, "stateChange": 1.1, "zoomOutStart": 1.8}
  ]
}
```

ROI coordinates are fractions of the viewport. Render checks sample screenshots including DOM overlays. Local grayscale contrast and its ratio to full-frame contrast are heuristic focus proxies. Optional minContrast (default 12), minFocusRatio (default 1), and minChange (mean absolute pixel difference from the preceding screenshot in the current ROI) tune checks. Checkpoints must be chronological. Set minChange on a checkpoint after the first to test a transition.

For visualEvents, add checkpoints exactly at click and stateChange, with positive minChange on stateChange. The render check then measures change in the declared ROI. visualEvents validates declared timing only. It does not prove a click or state change happened. Review screenshots and playback for semantic visibility, actual causal order and aesthetic quality. Text on an invisible or occluded element can still pass a contrast check if other content occupies the ROI. Gate output records measurements in visual_checkpoints. Run render.py --check-only to execute pixel checks.

Python checker failures block the code gate. Missing asset manifests and unavailable Python interpreters also block validation.
