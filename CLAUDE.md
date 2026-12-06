# CLAUDE.md

## Startup loader: source of truth

The STREAM startup loader is the approved neural-network + brain + ECG logo, animated directly from its SVG.
The logo itself is the loading indicator. There is no spinner and no progress bar (a progress slider exists
only in the dev preview).

We use:

- SVG
- HTML
- CSS
- TypeScript / JavaScript
- optionally GSAP, only if it clearly improves motion quality and maintainability (not used today; the native
  SVG + `requestAnimationFrame` implementation is sufficient)

We do NOT use:

- Rive, the Rive CLI, RML, `.riv` files, Rive runtimes, state machines or view models
- Lottie
- GIF, MP4 or any video-based loading animation
- raster sprite sequences
- a Canvas redrawing of the logo

Rive was tried and abandoned. Do not reintroduce it, for the web or for Android.

## Where things are

```text
src/components/loader/
├── assets/logo.svg            approved artwork. Never edit it.
├── assets/logo-animated.svg   same geometry, colours and ids; sized by CSS. Mounted by the loader.
├── logo-loader.ts             controller: mountLogoLoader(), createLogoLoader()
├── logo-loader.css            responsive sizing, transparent background
├── LogoLoader.vue             Vue wrapper
├── MOTION_SPEC.md             approved timing, sequence, easing, ranges, colours
└── dev/preview.ts             dev-only test bench
loader-preview.html            dev preview page (excluded from the production build)
src/startup/                   progress milestones and the full-screen startup loader used by main.ts
```

Read `README.md` ("Startup loader") for the API and `MOTION_SPEC.md` before changing any motion.

## Logo rules

The logo is approved artwork. Animation enhances it; it must not reinterpret it.

Do NOT:

- redesign the neural network, brain, heartbeat waveform or white outlines
- move nodes, change connections, or alter proportions
- change the brand colours (`#24A3DF` blue, `#19A99D` teal, white outline)
- replace the artwork with generated imagery or rasterise it
- edit `assets/logo.svg`; if animation needs structural changes, make them in `logo-animated.svg`

Keep elements that animate independently as separate SVG elements (`Node_01..12`, `Network_Line_01..26`,
`Brain_Outline`, `Heartbeat_Path`, `White_Outline`). Do not merge them. The loader adds its own effect layers at
runtime (`Center_Energy`, `Energy_Pulse`, `Heartbeat_Pulse`, `Completion_Glow`, signal heads); these are not in the
source SVG.

`original-logo.png` (the visual reference) is not in this repository. Compare against `assets/logo.svg`
rendered at the same size.

## Behaviour rules

- Real progress only. `setProgress(0-100)` takes the app's actual progress; the animation glides toward it, never
  backwards, never ahead of it. Never fake progress and never complete before the real value is 100.
- Completion plays once per loading cycle (`resetLoader()` re-arms it). Do not add delay after it.
- Idle motion must never imply progress.
- The error state is restrained (no red logo). `setStatus('loading')` recovers.
- Respect `prefers-reduced-motion`: no travelling particles, minimal scaling, opacity reveals, simple completion.
- The production loader is transparent; the host provides the background. Do not bake a background into the SVG.
- Mobile performance matters: SVG transforms, opacity and stroke-dash animation only; no large blur or box-shadow,
  no duplicated logos, no per-frame DOM creation.
- Keep debug controls in `dev/` and `loader-preview.html` so they never ship.

## Working on the loader

1. Inspect the current code and `MOTION_SPEC.md`; make the smallest change.
2. `npm run dev`, open `/loader-preview.html`, and look at it: 0, 10, 25, 50, 70, 90, 99, 100, plus
   0 -> 25 -> 70 -> 100 and 0 -> 50 -> error -> loading -> 75 -> 100, and reset. Compilation is not enough.
3. Check mobile and desktop widths, and reduced motion.
4. `npm run build` (runs the type check) and `npx eslint src/components/loader src/startup src/main.ts`.
5. If you change timing, easing, ranges or colours, update `MOTION_SPEC.md` so Android can follow.
6. Report what you actually ran and looked at. Do not claim something was tested or previewed if it was not.

## Android

The loader is implemented natively in the STREAM Android app (Jetpack Compose; `STREAM/app/src/main/java/com/tech/stream/ui/loader/`,
documented in `STREAM/docs/startup-loader.md`). It is a port of `logo-loader.ts`: same constants, same ranges.
`MOTION_SPEC.md` is the contract between the two. If you change timing, easing, ranges or colours here, update
`MOTION_SPEC.md` and port the change to `LogoLoaderEngine.kt`. Do not add Rive.
