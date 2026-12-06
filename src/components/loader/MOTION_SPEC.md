# STREAM logo loader: approved motion spec

This is the approved behaviour of `logo-loader.ts`. Every number below is a constant in that file; when the
two disagree, the code is right and this document is stale. It exists so the same motion can later be rebuilt
natively on Android (Jetpack Compose) without reading the web code.

The logo is the loading indicator. There is no spinner and no progress bar. The artwork is
`assets/logo-animated.svg`, which has the same geometry, colours and ids as the approved `assets/logo.svg`.

## 1. Progress model

Two numbers drive everything:

| Name | Meaning |
| --- | --- |
| `target` | The real progress, 0-100, as last reported by the app. Only ever increases (until `resetLoader()`). |
| `visual` | What the animation is showing. Glides toward `target`; never exceeds it, never goes backwards. |

Every frame (`dt` capped at 50 ms):

```
d      = target - visual
speed  = clamp(d * 2.2, 5, 42) * speedScale * (status == error ? 0.12 : 1)     // progress units per second
visual = min(target, visual + speed * dt)
```

`speedScale` is 1 in the preview and 1.8 at app startup (real startup is usually quick, so the story must not
outlast the work by much). All stage timing below is expressed in `visual` progress units, so a faster or
slower glide stretches or compresses the whole sequence evenly.

Completion plays only when `target >= 100 && visual >= 100` and the status is not `error`. It plays once per
cycle. `resetLoader()` sets everything back to 0 and re-arms it.

## 2. Stages (in `visual` progress)

| Range | Stage | What happens |
| --- | --- | --- |
| 0-10 | Dormant | Whole logo dim and breathing. Node_02 (the seed) shows a faint anticipation halo from 6 to 10. |
| 10-35 | Neural awakening | Nodes activate in route order (section 4). |
| 11-56 | Signal travel | Each connection draws from one node to the next along the real SVG line. |
| 47-56 | Branching to centre | Five long connections run into Node_07 together. |
| 56-62 | Convergence | A soft glow charges around Node_07. |
| 62-70 | Energy transfer | A bright pulse crosses from Node_07 to the start of the heartbeat, blue to cyan to teal. |
| 70-90 | Heartbeat | The original ECG path is revealed left to right; a pulse follows it. |
| 66-96 | White outline | The logo's white outline rises from 24% to 100%. |
| 85-98 | Brain activation | The brain lights behind the heartbeat pulse, then fully. |
| 99 | Ready | Network, nodes, heartbeat and brain all active. Nothing completes yet. |
| 100 | Completion | One strong heartbeat, brighten, scale, glow (section 7). |

## 3. Dormant look

Base layers are the original SVG groups with reduced opacity:

| Layer | Opacity |
| --- | --- |
| Neural network (lines and nodes) | 0.26 |
| Brain outline | 0.25 |
| Heartbeat | 0.20 |
| White outline | 0.24 |

Breathing: each opacity is multiplied by `1 + 0.10 * sin(2*pi * t / 5200ms)`.

Active copies of the artwork (same geometry) are layered above the base. When an element is fully active its
base copy is hidden (`opacity 0`) so the two never double-up.

## 4. Neural route

Signals follow the real topology. The seed is Node_02 at the top. `[line, from, to, start, end]`, progress units:

| Line | From to | Start | End |
| --- | --- | --- | --- |
| 04 | 2 to 3 | 11 | 15 |
| 05 | 2 to 4 | 12 | 16.5 |
| 07 | 3 to 5 | 15.5 | 20.5 |
| 09 | 4 to 5 | 17.5 | 22 |
| 02 | 3 to 1 | 18 | 22.5 |
| 10 | 4 to 6 | 19 | 24 |
| 06 | 3 to 4 | 21 | 25 |
| 11 | 5 to 6 | 23 | 27 |
| 01 | 1 to 2 | 23.5 | 27.5 |
| 13 | 5 to 8 | 25 | 30.5 |
| 14 | 5 to 9 | 26 | 31.5 |
| 15 | 6 to 8 | 27 | 32 |
| 16 | 6 to 9 | 28 | 33.5 |
| 19 | 8 to 9 | 33 | 37 |
| 20 | 8 to 11 | 34 | 39.5 |
| 22 | 9 to 11 | 35 | 40 |
| 23 | 9 to 12 | 36 | 43 |
| 21 | 9 to 10 | 37 | 42.5 |
| 26 | 11 to 12 | 42 | 46 |
| 24 | 10 to 11 | 43.5 | 47.5 |
| 25 | 10 to 12 | 45 | 49 |
| 03 | 1 to 7 | 47 | 56 |
| 18 | 10 to 7 | 49 | 56 |
| 08 | 3 to 7 | 49.5 | 56 |
| 12 | 5 to 7 | 51 | 56 |
| 17 | 9 to 7 | 51.5 | 56 |

- A node activates when `visual` reaches the earliest `end` of a signal arriving at it (the seed at 10). Once active it stays active.
- Connection reveal: the active copy of the line is drawn with `stroke-dasharray` / `stroke-dashoffset` (path length normalised to 1), progress eased by `signalEase(t) = 0.5*t + 0.5*t*t*(3 - 2t)`. Direction follows the signal, not the SVG path direction.
- Signal head: a 30-unit radius soft blue dot on the leading edge, fading in over the first 8% and out over the last 7%. A short bright trail (dash length 0.22) follows it.
- Anticipation: when a signal is 70-100% along, its destination node shows a halo up to 0.3 and a 1.35x halo scale.
- Only the signals whose `[start, end]` window contains `visual` are travelling, so at most a handful run at once.

## 5. Node pop

Triggered when a node activates (and softly when a signal arrives at an already-active node).

| Kind | Duration | Peak scale | Halo scale | Halo opacity |
| --- | --- | --- | --- | --- |
| normal | 650 ms | 1.25 | 1.95 | 0.60 |
| big (Node_07) | 820 ms | 1.30 | 2.50 | 0.75 |
| soft (neighbours of Node_07 at +140 ms + 70 ms each; and arrivals) | 620 ms | 1.08 | 1.50 | 0.32 |
| idle | 900 ms | 1.05 | 1.45 | 0.20 |

Envelope `env(u)` over `u = age / duration`: rises with `easeOutCubic` for the first 28%, then falls with
`1 - easeInOutSine` over the remaining 72%. Scale `= 1 + (peak - 1) * env`. The disc brightens toward `#A9DEF8`
by `0.42 * env`. The halo grows by `easeOutCubic` and fades as `(1 - u)^1.6` over 1.4x the duration. A node's
opacity fades in over 140 ms (instantly for reduced motion; 450 ms fade instead).

## 6. Convergence, transfer, heartbeat, brain

**Convergence (56-62).** `Center_Energy` is a radial glow on Node_07, radius `1.85 x node radius`, pulsing by
`+-(0.08 + 0.10 * charge)` with a period shrinking from 520 ms to 320 ms as `charge` goes 0 to 1. Opacity
`0.85 * easeOutCubic(ramp(56, 59.5))`, fading by 82% over 65-72.

**Transfer (62-70).** `Energy_Pulse`, radius 34, moves from `(567.743, 582.8)` to `(647.783, 582.8)` with
`easeInOutSine`, colour `blue -> cyan -> teal` (`#24A3DF -> #3ACDE4 -> #19A99D`, linear in RGB, split at the
midpoint). Fades in over 1.2 units and out over 0.6 units after 70.

**Heartbeat (70-90).** The original `Heartbeat_Path` is revealed with `stroke-dashoffset = length * (1 - p)`,
`p = ramp(70, 90)`, left to right. `Heartbeat_Pulse` (radius 36, teal-white gradient) sits at the path point at
fraction `p`; a 230-unit bright trail follows it. Both fade in over the first 3% and out over the last 5%.

**Brain (85-98).** `Brain_Outline` has an active copy behind a horizontal gradient mask whose edge follows the
pulse's x position (20 units of lead-in to 280 units of soft edge), so the brain lights as the pulse passes.
A radius-240 spotlight mask around the pulse adds a brief extra glow (`#A2F0E5`, opacity `0.5 * pulse`). From 70
the active brain is at 0.62 and rises to 1 by 98. After the pulse passes, the sweep covers everything.

## 7. Completion

Starts after a 140 ms anticipation pause, lasts 760 ms. `cu` is 0 to 1 across it.

| Part | Behaviour |
| --- | --- |
| Heartbeat | One strong pass of the pulse along the ECG over the first 55% of `cu`. |
| Scale | 1.00 to 1.07 by `cu = 0.36` (`easeOutCubic`), then back to 1.00 (`easeInOutSine`). Transform origin 50% / 49%. |
| Brightness | `filter: brightness(1 + 0.24 * env)`, `env` rising to 1 at `cu = 0.3` then falling to 0.25. |
| Heartbeat colour | `#19A99D` toward `#A2F0E5` by `0.55 * env`. |
| Halo | HTML radial halo behind the logo: opacity `0.75 * env`, scale `0.85 -> 1.10`. |
| Centre glow | `Completion_Glow` circle at (663, 594), radius `60 -> 560` (`easeOutCubic`), opacity `0.6 * env`, teal/cyan. |

At `cu = 1` the loader emits `startuploader:complete` once and `whenComplete()` resolves. The host then
navigates; it should not add further delay.

## 8. Idle

If `target` has not changed for 2.6 s and the glide has caught up, the loader shows idle motion that never
changes `visual`:

- every 1.7-3.2 s: 55% a faint signal echoes along an already-drawn line (half-strength head, either direction) and the node at its end pops softly; otherwise a random active node pulses (`idle` pop);
- once the heartbeat is fully drawn: a soft ambient heartbeat pulse every 2.8 s (opacity 0.75, 1.05 s long).

## 9. Error

`setStatus('error')` (ignored once completing or complete):

- the glide slows to 12% speed; `errorMix` eases toward 1 at `dt * 3`;
- the heartbeat layer drops to 50% opacity; ambient heartbeat every 4.8 s at opacity 0.35 (1.5 s long);
- the most recently drawn connection flickers slowly (up to 62% opacity loss);
- a thin amber ring (`#E6A54A`, 5 units, opacity about 0.45) sits on the signal frontier node;
- breathing and idle continue (idle intervals x1.8).

`setStatus('loading')` / `recover()` returns to normal and everything eases back.

## 10. Reduced motion

When `prefers-reduced-motion: reduce` matches (or `setReducedMotion(true)`):

- no travelling heads, trails, energy pulse, heartbeat pulse, or idle echoes;
- no node scaling or halos (a 450 ms opacity fade instead);
- connections fade in by opacity rather than drawing;
- the completion keeps the brightness and glow but with no scale and no heartbeat pass.

## 11. Colours

| Name | Hex | Use |
| --- | --- | --- |
| Blue | `#24A3DF` | Neural network (original artwork colour) |
| Blue highlight | `#A9DEF8` | Node pop brightness, signal trails |
| Cyan | `#3ACDE4` | Mid colour of the energy transfer |
| Teal | `#19A99D` | Heartbeat and brain (original artwork colour) |
| Teal highlight | `#A2F0E5` | Heartbeat pulse, completion |
| Amber | `#E6A54A` | Error warning ring only |
| White | `#FFFFFF` | Logo outline (original artwork) |

## 12. Android

Implemented in the STREAM Android app (`STREAM/app/src/main/java/com/tech/stream/ui/loader/`; see
`STREAM/docs/startup-loader.md`). `LogoLoaderEngine.kt` is a line-for-line port of the logic in `logo-loader.ts`
(same constants, ranges, easing, colours, sections 1-10 above); `LogoLoader.kt` draws it with Compose `DrawScope`
from `LogoPaths.kt`, which is generated from the same `logo.svg`. Differences that are only rendering:

- Stroke reveals are drawn as partial line segments and a partial heartbeat polyline instead of `stroke-dashoffset`.
- The brain "mask" is a horizontal gradient brush on the stroke (and a radial one for the spotlight) instead of an SVG mask.
- Group opacity (the dormant layers) and the completion brightness are `saveLayer`s, like `<g opacity>` and CSS `filter: brightness()`.
- Reduced motion is `Settings.Global.ANIMATOR_DURATION_SCALE == 0`.

If you change the motion, change both and keep this document true. Do not add Rive.
