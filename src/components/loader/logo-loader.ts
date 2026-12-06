/*
 * STREAM logo loader: a progress-driven SVG animation of the neural / brain / ECG logo.
 *
 * The logo is the loading indicator. `assets/logo-animated.svg` (the approved artwork, geometry
 * unchanged) is mounted inline and stays in place as the dim "base" layer; active copies with identical
 * geometry are layered on top and revealed by stroke-dash animation along the real connections.
 * Native SVG + requestAnimationFrame only: no animation library, no Rive, no Lottie, no raster.
 *
 *   const loader = mountLogoLoader(host)
 *   loader.setProgress(0..100)            // real progress; the visible animation glides toward it
 *   loader.setStatus('loading' | 'error' | 'complete')
 *   loader.resetLoader()                  // start a new loading cycle
 *   await loader.whenComplete()           // resolves after the one-shot completion animation
 *
 * The motion is specified in MOTION_SPEC.md so it can be rebuilt natively on Android.
 */
import logoAnimatedSvg from './assets/logo-animated.svg?raw'
import './logo-loader.css'

export type LoaderStatus = 'loading' | 'complete' | 'error'

export interface LogoLoaderOptions {
  /**
   * Multiplier on how fast the visible animation catches up with the real progress (1 = approved
   * timing). Raise it where real startup is usually quick, so the story never outlasts the work by much.
   */
  speed?: number
}

export interface LogoLoaderState {
  target: number
  visual: number
  status: LoaderStatus | 'completing'
  reducedMotion: boolean
  idle: boolean
}

export interface LogoLoader {
  /** Real progress, 0-100. Never moves the visible animation backwards; use resetLoader() to restart. */
  setProgress(value: number, opts?: { immediate?: boolean }): void
  setStatus(status: LoaderStatus): void
  /** Leave the error state and carry on loading. */
  recover(): void
  /** Start a fresh loading cycle at 0. */
  resetLoader(): void
  setReducedMotion(reduced: boolean): void
  getState(): LogoLoaderState
  /** Resolves once the completion animation has finished (immediately if it already has). */
  whenComplete(): Promise<void>
  /** The root element (`.startup-loader`). */
  readonly element: HTMLElement
  /** Stops the animation loop and removes the loader's DOM. */
  destroy(): void
}

const NS = 'http://www.w3.org/2000/svg'
const COLORS = {
  blue: '#24A3DF',
  blueHi: '#A9DEF8',
  cyan: '#3ACDE4',
  teal: '#19A99D',
  tealHi: '#A2F0E5',
  amber: '#E6A54A',
}
/** Resting brightness of the dormant logo, per layer. */
const LEVEL = { network: 0.26, brain: 0.25, heartbeat: 0.2, outline: 0.24 }

// Signal route over the real topology: [line, fromNode, toNode, startProgress, endProgress].
// Seeds at Node_02 (top), spreads down both flanks, then five routes converge on Node_07.
type Route = [line: number, from: number, to: number, start: number, end: number]
const ROUTE: Route[] = [
  [4, 2, 3, 11, 15],
  [5, 2, 4, 12, 16.5],
  [7, 3, 5, 15.5, 20.5],
  [9, 4, 5, 17.5, 22],
  [2, 3, 1, 18, 22.5],
  [10, 4, 6, 19, 24],
  [6, 3, 4, 21, 25],
  [11, 5, 6, 23, 27],
  [1, 1, 2, 23.5, 27.5],
  [13, 5, 8, 25, 30.5],
  [14, 5, 9, 26, 31.5],
  [15, 6, 8, 27, 32],
  [16, 6, 9, 28, 33.5],
  [19, 8, 9, 33, 37],
  [20, 8, 11, 34, 39.5],
  [22, 9, 11, 35, 40],
  [23, 9, 12, 36, 43],
  [21, 9, 10, 37, 42.5],
  [26, 11, 12, 42, 46],
  [24, 10, 11, 43.5, 47.5],
  [25, 10, 12, 45, 49],
  [3, 1, 7, 47, 56],
  [18, 10, 7, 49, 56],
  [8, 3, 7, 49.5, 56],
  [12, 5, 7, 51, 56],
  [17, 9, 7, 51.5, 56],
]
const SEED = { node: 2, at: 10 }
const CONVERGE = { node: 7, neighbours: [1, 3, 5, 9, 10] }
const TRANSFER = { start: 62, end: 70, x0: 567.743, x1: 647.783, y: 582.8 }
const HEART = { start: 70, end: 90, trail: 230 }
const BRAIN_FULL = 98
const COMPLETE_MS = 760
const COMPLETE_ANTICIPATION_MS = 140
const IDLE_AFTER_MS = 2600

interface Pop {
  dur: number
  peak: number
  halo: number
  hop: number
}
const POPS: Record<'big' | 'normal' | 'soft' | 'idle', Pop> = {
  big: { dur: 820, peak: 1.3, halo: 2.5, hop: 0.75 },
  normal: { dur: 650, peak: 1.25, halo: 1.95, hop: 0.6 },
  soft: { dur: 620, peak: 1.08, halo: 1.5, hop: 0.32 },
  idle: { dur: 900, peak: 1.05, halo: 1.45, hop: 0.2 },
}

// ---------- helpers ----------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ramp = (v: number, a: number, b: number) => clamp((v - a) / (b - a))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2
const signalEase = (t: number) => 0.5 * t + 0.5 * t * t * (3 - 2 * t)
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => {
  const A = hex(a)
  const B = hex(b)
  return (
    '#' +
    A.map((v, i) =>
      Math.round(lerp(v, B[i] ?? v, clamp(t)))
        .toString(16)
        .padStart(2, '0'),
    ).join('')
  )
}
const energyColor = (t: number) =>
  t < 0.5 ? mix(COLORS.blue, COLORS.cyan, t * 2) : mix(COLORS.cyan, COLORS.teal, (t - 0.5) * 2)
const pad = (n: number) => String(n).padStart(2, '0')
const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)] as T

/** Pop envelope: quick rise, long ease-out. */
function popEnv(u: number) {
  if (u <= 0 || u >= 1) return 0
  return u < 0.28 ? easeOutCubic(u / 0.28) : 1 - easeInOutSine((u - 0.28) / 0.72)
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  parent?: Element,
): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag)
  for (const k in attrs) n.setAttribute(k, String(attrs[k]))
  if (parent) parent.appendChild(n)
  return n
}

function cloneShallow<T extends Element>(
  src: T,
  id: string,
  parent: Element,
  attrs: Record<string, string | number> = {},
): T {
  const n = src.cloneNode(false) as T
  n.id = id
  for (const k in attrs) n.setAttribute(k, String(attrs[k]))
  parent.appendChild(n)
  return n
}

interface NodeState {
  n: number
  base: SVGCircleElement
  cx: number
  cy: number
  r: number
  halo: SVGCircleElement
  g: SVGGElement
  circle: SVGCircleElement
  actP: number
  active: boolean
  silent: boolean
  actAt: number
  popAt: number
  pop: Pop
}

interface LineState {
  i: number
  base: SVGPathElement
  active: SVGPathElement
  trail: SVGPathElement
  head: SVGCircleElement
  x0: number
  y0: number
  x1: number
  y1: number
  a: number
  b: number
  echo: { at: number; reverse: boolean } | null
}

interface Signal {
  L: LineState
  from: number
  to: number
  s: number
  e: number
  reverse: boolean
  arrived: boolean
}

/**
 * Builds the loader inside `host` (the SVG is inlined from assets/logo-animated.svg) and starts it.
 * The loader is transparent; `host` provides the background.
 */
export function mountLogoLoader(host: HTMLElement, options: LogoLoaderOptions = {}): LogoLoader {
  const root = document.createElement('div')
  root.className = 'startup-loader'
  root.innerHTML = `<div class="startup-loader__halo" aria-hidden="true"></div>${logoAnimatedSvg}`
  host.appendChild(root)
  const api = createLogoLoader(root, options)
  const destroy = api.destroy
  api.destroy = () => {
    destroy()
    root.remove()
  }
  return api
}

/** Drives an already-mounted `.startup-loader` element (halo div + inline logo SVG). */
export function createLogoLoader(root: HTMLElement, options: LogoLoaderOptions = {}): LogoLoader {
  const speedScale = options.speed ?? 1
  const svg = root.querySelector('svg') as SVGSVGElement
  const haloDiv = root.querySelector('.startup-loader__halo') as HTMLElement
  const $ = <T extends Element>(id: string) => svg.querySelector('#' + id) as T

  const logo = $<SVGGElement>('Logo')
  const outline = $<SVGPathElement>('White_Outline')
  const hbBase = $<SVGGElement>('Heartbeat')
  const brainBase = $<SVGGElement>('Brain')
  const netBase = $<SVGGElement>('Neural_Network')
  const hbPath = $<SVGPathElement>('Heartbeat_Path')
  const brainPath = $<SVGPathElement>('Brain_Outline')
  const HB_LEN = hbPath.getTotalLength()

  const defs = svgEl('defs', {})
  svg.insertBefore(defs, svg.firstChild)
  function radial(
    id: string,
    stops: Array<[number, string, number]>,
    attrs: Record<string, string | number> = {},
  ) {
    const g = svgEl('radialGradient', { id, ...attrs }, defs)
    return stops.map(([o, c, a]) =>
      svgEl('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g),
    )
  }
  radial('sl-halo', [
    [0, COLORS.blue, 0.55],
    [0.55, COLORS.blue, 0.42],
    [1, COLORS.blue, 0],
  ])
  radial('sl-head-blue', [
    [0, '#F4FBFF', 1],
    [0.22, COLORS.blueHi, 0.95],
    [0.58, COLORS.blue, 0.32],
    [1, COLORS.blue, 0],
  ])
  radial('sl-head-teal', [
    [0, '#F2FFFD', 1],
    [0.22, COLORS.tealHi, 0.95],
    [0.58, COLORS.teal, 0.32],
    [1, COLORS.teal, 0],
  ])
  const energyStops = radial('sl-energy', [
    [0, '#F4FBFF', 1],
    [0.25, COLORS.blue, 0.95],
    [0.6, COLORS.blue, 0.32],
    [1, COLORS.blue, 0],
  ])
  const centerStops = radial('sl-center', [
    [0, COLORS.blue, 0.7],
    [0.42, COLORS.blue, 0.3],
    [1, COLORS.blue, 0],
  ])
  radial('sl-complete', [
    [0, '#E9FFFC', 0.7],
    [0.35, COLORS.cyan, 0.32],
    [1, COLORS.teal, 0],
  ])

  // Brain sweep mask: lit to the left of the heartbeat pulse, soft lead-in ahead of it.
  const sweepGrad = svgEl(
    'linearGradient',
    { id: 'sl-brain-sweep', gradientUnits: 'userSpaceOnUse', x1: -1e4, x2: -9999, y1: 0, y2: 0 },
    defs,
  )
  svgEl('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 1 }, sweepGrad)
  svgEl('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }, sweepGrad)
  const sweepMask = svgEl(
    'mask',
    {
      id: 'sl-brain-mask',
      maskUnits: 'userSpaceOnUse',
      x: -200,
      y: -200,
      width: 1726,
      height: 1589,
    },
    defs,
  )
  svgEl(
    'rect',
    { x: -200, y: -200, width: 1726, height: 1589, fill: 'url(#sl-brain-sweep)' },
    sweepMask,
  )
  // Brain spotlight around the pulse.
  const spotGrad = svgEl(
    'radialGradient',
    { id: 'sl-brain-spotgrad', gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 240 },
    defs,
  )
  svgEl('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 1 }, spotGrad)
  svgEl('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }, spotGrad)
  const spotMask = svgEl(
    'mask',
    {
      id: 'sl-brain-spot',
      maskUnits: 'userSpaceOnUse',
      x: -200,
      y: -200,
      width: 1726,
      height: 1589,
    },
    defs,
  )
  svgEl(
    'rect',
    { x: -200, y: -200, width: 1726, height: 1589, fill: 'url(#sl-brain-spotgrad)' },
    spotMask,
  )

  // Heartbeat active layer (inserted directly above its base so the source layer order holds).
  const hbG = svgEl('g', { id: 'Heartbeat--active' })
  hbBase.after(hbG)
  const hbActive = cloneShallow(hbPath, 'Heartbeat_Path--active', hbG, {
    'stroke-dasharray': `${HB_LEN} ${HB_LEN}`,
    'stroke-dashoffset': HB_LEN,
  })
  const hbTrail = cloneShallow(hbPath, 'Heartbeat_Pulse_Trail', hbG, {
    stroke: COLORS.tealHi,
    'stroke-dasharray': `${HEART.trail} ${HB_LEN * 2}`,
    opacity: 0,
  })

  // Brain active layer.
  const brainG = svgEl('g', { id: 'Brain--active' })
  brainBase.after(brainG)
  const brainActive = cloneShallow(brainPath, 'Brain_Outline--active', brainG, {
    mask: 'url(#sl-brain-mask)',
    opacity: 0,
  })
  const brainSpot = cloneShallow(brainPath, 'Brain_Outline--spot', brainG, {
    stroke: COLORS.tealHi,
    mask: 'url(#sl-brain-spot)',
    opacity: 0,
  })

  // Neural network active layer.
  const netG = svgEl('g', { id: 'Neural_Network--active' })
  netBase.after(netG)
  const linesG = svgEl('g', { id: 'Connections--active' }, netG)
  const trailsG = svgEl('g', { id: 'Signals' }, netG)
  const halosG = svgEl('g', { id: 'Node_Halos' }, netG)
  const nodesG = svgEl('g', { id: 'Nodes--active' }, netG)
  const warnRing = svgEl(
    'circle',
    {
      id: 'Warning_Ring',
      r: 70,
      fill: 'none',
      stroke: COLORS.amber,
      'stroke-width': 5,
      opacity: 0,
    },
    netG,
  )
  const headsG = svgEl('g', { id: 'Signal_Heads' }, netG)

  const nodes: Record<number, NodeState> = {}
  for (let n = 1; n <= 12; n++) {
    const base = $<SVGCircleElement>('Node_' + pad(n))
    const cx = +(base.getAttribute('cx') ?? 0)
    const cy = +(base.getAttribute('cy') ?? 0)
    const r = +(base.getAttribute('r') ?? 0)
    const halo = svgEl('circle', { cx, cy, r, fill: 'url(#sl-halo)', opacity: 0 }, halosG)
    const g = svgEl('g', { id: `Node_${pad(n)}--active`, opacity: 0 }, nodesG)
    const circle = cloneShallow(base, `Node_${pad(n)}--disc`, g)
    nodes[n] = {
      n,
      base,
      cx,
      cy,
      r,
      halo,
      g,
      circle,
      actP: Infinity,
      active: false,
      silent: false,
      actAt: 0,
      popAt: -1,
      pop: POPS.normal,
    }
  }
  const nodeList = Object.values(nodes)
  const N = (n: number) => nodes[n] as NodeState
  N(SEED.node).actP = SEED.at

  const nodeAt = (x: number, y: number) =>
    nodeList.reduce((best, nd) =>
      Math.hypot(nd.cx - x, nd.cy - y) < Math.hypot(best.cx - x, best.cy - y) ? nd : best,
    ).n

  const lines: Record<number, LineState> = {}
  for (let i = 1; i <= 26; i++) {
    const base = $<SVGPathElement>('Network_Line_' + pad(i))
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] =
      (base.getAttribute('d') ?? '').match(/-?\d*\.?\d+/g)?.map(Number) ?? []
    const active = cloneShallow(base, `Network_Line_${pad(i)}--active`, linesG, {
      pathLength: 1,
      'stroke-dasharray': '1 1',
      'stroke-dashoffset': 1,
      visibility: 'hidden',
    })
    const trail = cloneShallow(base, `Network_Line_${pad(i)}--signal`, trailsG, {
      pathLength: 1,
      stroke: COLORS.blueHi,
      'stroke-dasharray': '0.22 3',
      opacity: 0,
    })
    const head = svgEl('circle', { r: 30, fill: 'url(#sl-head-blue)', opacity: 0 }, headsG)
    lines[i] = {
      i,
      base,
      active,
      trail,
      head,
      x0,
      y0,
      x1,
      y1,
      a: nodeAt(x0, y0),
      b: nodeAt(x1, y1),
      echo: null,
    }
  }
  const lineList = Object.values(lines)

  const signals: Signal[] = ROUTE.map(([line, from, to, s, e]) => {
    const L = lines[line] as LineState
    N(to).actP = Math.min(N(to).actP, e)
    return { L, from, to, s, e, reverse: L.a !== from, arrived: false }
  })

  // Effects
  const fxG = svgEl('g', { id: 'Effects' }, logo)
  const c7 = N(CONVERGE.node)
  const centerLight = svgEl(
    'circle',
    { id: 'Center_Energy', cx: c7.cx, cy: c7.cy, r: 100, fill: 'url(#sl-center)', opacity: 0 },
    fxG,
  )
  const energyDot = svgEl(
    'circle',
    {
      id: 'Energy_Pulse',
      cx: TRANSFER.x0,
      cy: TRANSFER.y,
      r: 34,
      fill: 'url(#sl-energy)',
      opacity: 0,
    },
    fxG,
  )
  const hbHead = svgEl(
    'circle',
    { id: 'Heartbeat_Pulse', r: 36, fill: 'url(#sl-head-teal)', opacity: 0 },
    fxG,
  )
  const completeGlow = svgEl(
    'circle',
    { id: 'Completion_Glow', cx: 663, cy: 594, r: 0, fill: 'url(#sl-complete)', opacity: 0 },
    fxG,
  )

  // ---------- state ----------
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reduced = mq.matches
  const onMotionPref = (e: MediaQueryListEvent) => {
    reduced = e.matches
  }
  mq.addEventListener?.('change', onMotionPref)

  let target = 0
  let vp = 0
  let status: LoaderStatus = 'loading'
  let lastT = performance.now()
  let lastChange = lastT
  let errorMix = 0
  let flickerLine: LineState | null = null
  let completeAt = -1
  let completed = false
  let sweepX = -1e4
  let beatAt = -1e9
  let nextBeat = 0
  let nextIdle = 0
  let rafId = 0
  let destroyed = false
  let completeWaiters: Array<() => void> = []

  function emit(name: string, detail: unknown) {
    root.dispatchEvent(new CustomEvent('startuploader:' + name, { detail, bubbles: true }))
  }

  function pulse(nd: NodeState, kind: keyof typeof POPS, now: number, delay = 0) {
    nd.popAt = now + delay
    nd.pop = POPS[kind]
  }

  function activate(nd: NodeState, now: number, silent: boolean) {
    nd.active = true
    nd.silent = silent
    nd.actAt = now
    if (silent) return
    pulse(nd, nd.n === CONVERGE.node ? 'big' : 'normal', now)
    if (nd.n === CONVERGE.node)
      CONVERGE.neighbours.forEach((k, i) => pulse(N(k), 'soft', now, 140 + i * 70))
  }

  function syncDiscrete(now: number, silent: boolean) {
    for (const nd of nodeList) if (!nd.active && vp >= nd.actP) activate(nd, now, silent)
    for (const s of signals) {
      if (!s.arrived && vp >= s.e) {
        s.arrived = true
        if (!silent && N(s.to).actP < s.e - 1e-3) pulse(N(s.to), 'soft', now)
      }
    }
  }

  // ---------- frame ----------
  function frame(now: number) {
    if (destroyed) return
    const dt = Math.min(0.05, (now - lastT) / 1000)
    lastT = now
    const isError = status === 'error'

    // Glide the visible progress toward the real target; never backwards, never ahead of it.
    if (vp < target) {
      const d = target - vp
      const speed = clamp(d * 2.2, 5, 42) * speedScale * (isError ? 0.12 : 1)
      vp = Math.min(target, vp + speed * dt)
    }
    errorMix += ((isError ? 1 : 0) - errorMix) * Math.min(1, dt * 3)
    syncDiscrete(now, false)

    if (!completed && completeAt < 0 && target >= 100 && vp >= 100 && !isError)
      completeAt = now + COMPLETE_ANTICIPATION_MS

    const breath = 1 + 0.1 * Math.sin((now / 5200) * Math.PI * 2)
    netBase.style.opacity = String(LEVEL.network * breath)
    brainBase.style.opacity = String(LEVEL.brain * breath)
    hbBase.style.opacity = String(LEVEL.heartbeat * breath)
    outline.style.opacity = String(lerp(LEVEL.outline * breath, 1, easeInOutSine(ramp(vp, 66, 96))))

    // Idle activity: never touches progress.
    const idle =
      !completed && completeAt < 0 && now - lastChange > IDLE_AFTER_MS && target - vp < 0.05
    if (idle && !reduced && now >= nextIdle) {
      nextIdle = now + (1700 + Math.random() * 1500) * (isError ? 1.8 : 1)
      const drawn = signals.filter((s) => s.arrived && N(s.from).active && N(s.to).active)
      const actives = nodeList.filter((nd) => nd.active)
      if (drawn.length && Math.random() < 0.55) {
        const L = pick(drawn).L
        const rev = Math.random() < 0.5
        L.echo = { at: now, reverse: rev }
        pulse(N(rev ? L.a : L.b), 'idle', now, 820)
      } else if (actives.length) pulse(pick(actives), 'idle', now)
    }

    // Nodes
    const pre: Record<number, number> = {}
    if (vp < SEED.at) pre[SEED.node] = 0.3 * ramp(vp, 6, SEED.at)
    for (const s of signals) {
      const t = ramp(vp, s.s, s.e)
      if (t > 0.7 && t < 1) pre[s.to] = Math.max(pre[s.to] ?? 0, 0.3 * ramp(t, 0.7, 1))
    }
    let frontier: NodeState | null = null
    for (const nd of nodeList) {
      let s = 1
      let bright = 0
      let hs = 1
      let ho = 0
      const op = nd.active
        ? nd.silent || reduced
          ? clamp((now - nd.actAt) / (reduced ? 450 : 1))
          : clamp((now - nd.actAt) / 140)
        : 0
      const age = now - nd.popAt
      if (nd.popAt > 0 && age >= 0 && age < nd.pop.dur * 1.4) {
        const env = popEnv(age / nd.pop.dur)
        s = 1 + (nd.pop.peak - 1) * env
        bright = env * 0.42
        const hu = clamp(age / (nd.pop.dur * 1.4))
        hs = 1 + (nd.pop.halo - 1) * easeOutCubic(hu)
        ho = nd.pop.hop * Math.pow(1 - hu, 1.6)
      }
      const anticipation = pre[nd.n]
      if (!nd.active && anticipation) {
        ho = Math.max(ho, anticipation)
        hs = Math.max(hs, 1.35)
      }
      if (reduced) {
        s = 1
        ho = 0
        bright *= 0.5
      }
      nd.g.setAttribute('opacity', String(op))
      nd.g.setAttribute(
        'transform',
        `translate(${nd.cx} ${nd.cy}) scale(${s}) translate(${-nd.cx} ${-nd.cy})`,
      )
      nd.circle.setAttribute('fill', mix(COLORS.blue, COLORS.blueHi, bright))
      nd.halo.setAttribute('opacity', String(ho))
      nd.halo.setAttribute('r', String(nd.r * hs))
      nd.base.style.opacity = op >= 1 ? '0' : '1'
      if (nd.active && (!frontier || nd.actP > frontier.actP)) frontier = nd
    }

    // Connections + travelling signals
    for (const s of signals) {
      const L = s.L
      const te = signalEase(ramp(vp, s.s, s.e))
      L.active.setAttribute('visibility', te > 0 ? 'visible' : 'hidden')
      if (reduced) {
        L.active.setAttribute('stroke-dashoffset', '0')
        L.active.style.opacity = String(te)
      } else {
        L.active.setAttribute('stroke-dashoffset', String(s.reverse ? -(1 - te) : 1 - te))
        L.active.style.opacity = '1'
      }
      if (L === flickerLine && errorMix > 0.01) {
        const f = 0.5 + 0.5 * Math.sin(now / 190) * Math.sin(now / 530)
        L.active.style.opacity = String(1 - errorMix * 0.62 * clamp((f - 0.35) / 0.4))
      }
      L.base.style.opacity = te >= 1 ? '0' : '1'

      let ht = -1
      let rev = s.reverse
      let gain = 1
      if (!reduced && te > 0 && te < 1) ht = te
      else if (!reduced && L.echo && now - L.echo.at < 820) {
        ht = easeInOutSine((now - L.echo.at) / 820)
        rev = L.echo.reverse
        gain = 0.5
      }
      if (ht >= 0) {
        const f = rev ? 1 - ht : ht
        const fade = gain * clamp(Math.min(ht / 0.08, (1 - ht) / 0.07))
        L.head.setAttribute('cx', String(lerp(L.x0, L.x1, f)))
        L.head.setAttribute('cy', String(lerp(L.y0, L.y1, f)))
        L.head.setAttribute('opacity', String(fade))
        L.trail.setAttribute('stroke-dashoffset', String(rev ? -(1 - ht) : 0.22 - ht))
        L.trail.setAttribute('opacity', String(fade * 0.85))
      } else {
        L.head.setAttribute('opacity', '0')
        L.trail.setAttribute('opacity', '0')
      }
    }

    // Warning accent (error): a thin amber ring on the signal frontier.
    const front = frontier as NodeState | null
    if (front && errorMix > 0.01) {
      warnRing.setAttribute('cx', String(front.cx))
      warnRing.setAttribute('cy', String(front.cy))
      warnRing.setAttribute('r', String(front.r + 17))
      warnRing.setAttribute('opacity', String(errorMix * (0.45 + 0.2 * Math.sin(now / 650))))
    } else warnRing.setAttribute('opacity', '0')

    // Center convergence + energy transfer (blue -> cyan -> teal)
    const ct = ramp(vp, TRANSFER.start, TRANSFER.end)
    const eCol = energyColor(ct)
    const charge = ramp(vp, 56, 62)
    centerStops.forEach((st) => st.setAttribute('stop-color', energyColor(ct * 0.6)))
    centerLight.setAttribute(
      'opacity',
      String(0.85 * easeOutCubic(ramp(vp, 56, 59.5)) * (1 - 0.82 * ramp(vp, 65, 72))),
    )
    centerLight.setAttribute(
      'r',
      String(
        c7.r *
          (1.85 + (reduced ? 0 : (0.08 + 0.1 * charge) * Math.sin(now / (520 - 200 * charge)))),
      ),
    )
    if (!reduced && vp > TRANSFER.start && vp < TRANSFER.end + 0.6) {
      energyStops.slice(1).forEach((st) => st.setAttribute('stop-color', eCol))
      energyDot.setAttribute('cx', String(lerp(TRANSFER.x0, TRANSFER.x1, easeInOutSine(ct))))
      energyDot.setAttribute(
        'opacity',
        String(
          ramp(vp, TRANSFER.start, TRANSFER.start + 1.2) *
            (1 - ramp(vp, TRANSFER.end, TRANSFER.end + 0.6)),
        ),
      )
    } else energyDot.setAttribute('opacity', '0')

    // Heartbeat reveal (left -> right) along the original path
    const hp = ramp(vp, HEART.start, HEART.end)
    hbActive.setAttribute('stroke-dashoffset', String(HB_LEN * (1 - hp)))
    hbActive.setAttribute('visibility', hp > 0 ? 'visible' : 'hidden')
    ;(hbBase.querySelector('path') as SVGPathElement).style.opacity = hp >= 1 ? '0' : '1'
    hbG.style.opacity = String(1 - 0.5 * errorMix)

    let headT = -1
    let headOp = 0
    if (!reduced && hp > 0 && hp < 1) {
      headT = hp
      headOp = clamp(Math.min(hp / 0.03, (1 - hp) / 0.05))
    } else if (!reduced && hp >= 1 && !completed && completeAt < 0) {
      if (now >= nextBeat) {
        beatAt = now
        nextBeat = now + (isError ? 4800 : 2800)
      }
      const dur = isError ? 1500 : 1050
      const a = now - beatAt
      if (a < dur) {
        headT = a / dur
        headOp = (isError ? 0.35 : 0.75) * clamp(Math.min(headT / 0.1, (1 - headT) / 0.1))
      }
    }
    let cu = -1
    if (completeAt > 0 && now >= completeAt) cu = clamp((now - completeAt) / COMPLETE_MS)
    if (cu >= 0 && !reduced && cu < 0.55) {
      headT = cu / 0.55
      headOp = clamp(Math.min(headT / 0.06, (1 - headT) / 0.12))
    }

    let hx = 0
    let hy = 0
    if (headT >= 0) {
      const p = hbPath.getPointAtLength(headT * HB_LEN)
      hx = p.x
      hy = p.y
      hbHead.setAttribute('cx', String(hx))
      hbHead.setAttribute('cy', String(hy))
      hbTrail.setAttribute('stroke-dashoffset', String(HEART.trail - headT * HB_LEN))
    }
    hbHead.setAttribute('opacity', String(headOp))
    hbTrail.setAttribute('opacity', String(headOp * 0.9))

    // Brain illumination follows the pulse
    if (hp > 0 && hp < 1) sweepX = Math.max(sweepX, hbPath.getPointAtLength(hp * HB_LEN).x)
    if (hp >= 1) sweepX = 1e4
    const brainLevel = vp < HEART.start ? 0 : lerp(0.62, 1, ramp(vp, HEART.end, BRAIN_FULL))
    brainActive.setAttribute('opacity', String(brainLevel))
    sweepGrad.setAttribute('x1', String(sweepX + 20))
    sweepGrad.setAttribute('x2', String(sweepX + 280))
    ;(brainBase.querySelector('path') as SVGPathElement).style.opacity =
      brainLevel >= 1 && sweepX > 2000 ? '0' : '1'
    spotGrad.setAttribute('cx', String(hx))
    spotGrad.setAttribute('cy', String(hy))
    brainSpot.setAttribute('opacity', String(headOp * 0.5 * (1 - 0.4 * errorMix)))

    // Completion: one strong heartbeat, brighten, scale up ~7% and settle, glow expands.
    if (cu >= 0) {
      const env = cu < 0.3 ? easeOutCubic(cu / 0.3) : 1 - 0.75 * easeInOutSine((cu - 0.3) / 0.7)
      const sc = reduced
        ? 1
        : cu < 0.36
          ? 1 + 0.07 * easeOutCubic(cu / 0.36)
          : 1 + 0.07 * (1 - easeInOutSine((cu - 0.36) / 0.64))
      svg.style.transform = `scale(${sc})`
      svg.style.filter = `brightness(${1 + 0.24 * env})`
      hbActive.setAttribute('stroke', mix(COLORS.teal, COLORS.tealHi, reduced ? 0 : env * 0.55))
      haloDiv.style.opacity = String(0.75 * env)
      haloDiv.style.transform = `scale(${0.85 + 0.25 * easeOutCubic(cu)})`
      completeGlow.setAttribute('r', String(reduced ? 560 : 60 + 500 * easeOutCubic(cu)))
      completeGlow.setAttribute('opacity', String(0.6 * env))
      if (cu >= 1 && !completed) {
        completed = true
        status = 'complete'
        emit('status', { status })
        emit('complete', {})
        const waiters = completeWaiters
        completeWaiters = []
        waiters.forEach((resolve) => resolve())
      }
    }

    rafId = requestAnimationFrame(frame)
  }

  // ---------- API ----------
  function resetVisuals() {
    svg.style.transform = ''
    svg.style.filter = ''
    haloDiv.style.opacity = '0'
    haloDiv.style.transform = ''
    hbActive.setAttribute('stroke', COLORS.teal)
    completeGlow.setAttribute('opacity', '0')
  }

  const api: LogoLoader = {
    setProgress(value, opts = {}) {
      const v = clamp(Number(value) || 0, 0, 100)
      if (opts.immediate) {
        if (v < vp) api.resetLoader()
        target = vp = Math.max(vp, v)
        syncDiscrete(performance.now(), true)
        if (vp >= 100) target = 100
      } else if (v > target) target = v
      lastChange = performance.now()
    },
    setStatus(s) {
      if (s === 'error') {
        if (completed || completeAt > 0) return
        status = 'error'
        const drawn = signals.filter((x) => x.arrived)
        flickerLine = drawn.length ? (drawn[drawn.length - 1] as Signal).L : null
      } else if (s === 'loading') {
        if (completed) return
        status = 'loading'
      } else if (s === 'complete') {
        if (status === 'error') status = 'loading'
        api.setProgress(100)
      } else return
      emit('status', { status })
    },
    recover() {
      api.setStatus('loading')
    },
    resetLoader() {
      target = vp = 0
      status = 'loading'
      completed = false
      completeAt = -1
      errorMix = 0
      sweepX = -1e4
      flickerLine = null
      lastChange = performance.now()
      for (const nd of nodeList) Object.assign(nd, { active: false, silent: false, popAt: -1 })
      for (const s of signals) s.arrived = false
      for (const L of lineList) L.echo = null
      resetVisuals()
      emit('status', { status })
    },
    setReducedMotion(b) {
      reduced = !!b
    },
    getState() {
      return {
        target,
        visual: vp,
        status: completeAt > 0 && !completed ? 'completing' : status,
        reducedMotion: reduced,
        idle: !completed && performance.now() - lastChange > IDLE_AFTER_MS && target - vp < 0.05,
      }
    },
    whenComplete() {
      if (completed) return Promise.resolve()
      return new Promise<void>((resolve) => completeWaiters.push(resolve))
    },
    element: root,
    destroy() {
      destroyed = true
      cancelAnimationFrame(rafId)
      mq.removeEventListener?.('change', onMotionPref)
      const waiters = completeWaiters
      completeWaiters = []
      waiters.forEach((resolve) => resolve())
    },
  }

  rafId = requestAnimationFrame(frame)
  return api
}
