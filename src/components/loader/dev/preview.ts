/* DEVELOPMENT ONLY: the loader test bench (loader-preview.html). Never imported by the app. */
import { mountLogoLoader, type LogoLoader } from '../logo-loader'

const style = document.createElement('style')
style.textContent = `
  :root { color-scheme: dark; }
  html, body { margin: 0; height: 100%; background: #0E1013; }
  body[data-bg="light"] { background: #F0F4F8; color-scheme: light; }
  body[data-bg="checker"] { background: repeating-conic-gradient(#1b1f26 0 25%, #12151a 0 50%) 0 0 / 28px 28px; }
  #preview { min-height: 100%; display: grid; place-items: center; overflow: hidden; padding-bottom: 168px; box-sizing: border-box; }
  .sl-dev { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; flex-direction: column; gap: 10px;
    padding: 10px 12px; background: rgba(22,25,30,.94); border: 1px solid #2A2F37; border-radius: 10px;
    font: 12px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #AEB6C1; width: min(720px, calc(100vw - 24px)); z-index: 10; box-sizing: border-box; }
  .sl-dev__row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .sl-dev button { font: inherit; color: #D9DEE5; background: #252A32; border: 1px solid #343A44; border-radius: 6px; padding: 6px 9px; cursor: pointer; }
  .sl-dev button:hover { background: #2F3540; border-color: #46505C; }
  .sl-dev button[data-accent] { border-color: #24A3DF; color: #BFE6FA; }
  .sl-dev input[type=range] { flex: 1; min-width: 160px; accent-color: #24A3DF; }
  .sl-dev__read { color: #7D8794; white-space: pre; }
  .sl-dev label { display: flex; gap: 6px; align-items: center; cursor: pointer; }
`
document.head.appendChild(style)

const main = document.getElementById('preview') as HTMLElement
const loader: LogoLoader = mountLogoLoader(main)
const w = window as unknown as {
  loader: LogoLoader
  setProgress: LogoLoader['setProgress']
  setStatus: LogoLoader['setStatus']
  resetLoader: LogoLoader['resetLoader']
}
w.loader = loader
w.setProgress = loader.setProgress
w.setStatus = loader.setStatus
w.resetLoader = loader.resetLoader

// Size to fit above the control panel on short viewports, never exceeding the production clamp.
loader.element.style.width = 'min(clamp(168px, 62vmin, 540px), calc((100vh - 190px) * 1.115))'

const panel = document.createElement('div')
panel.className = 'sl-dev'
panel.innerHTML = `
  <div class="sl-dev__row" data-steps></div>
  <div class="sl-dev__row">
    <button data-accent data-act="demo">Play Demo</button>
    <button data-act="reset">Reset</button>
    <button data-act="loading">Loading</button>
    <button data-act="error">Error</button>
    <button data-act="complete">Complete</button>
    <label><input type="checkbox" data-act="rm"> Reduced motion</label>
    <label>Background
      <select data-act="bg"><option value="dark">dark</option><option value="light">light</option><option value="checker">transparent</option></select>
    </label>
  </div>
  <div class="sl-dev__row"><input type="range" min="0" max="100" step="1" value="0" data-act="scrub"><span class="sl-dev__read" data-read></span></div>`
document.body.appendChild(panel)

let timers: number[] = []
const stopDemo = () => {
  timers.forEach(clearTimeout)
  timers = []
}
/** Jump to a value: forward glides, backward restarts the cycle at that value. */
const go = (v: number) => {
  if (v < loader.getState().target) {
    loader.resetLoader()
    loader.setProgress(v, { immediate: true })
  } else loader.setProgress(v)
}

const steps = panel.querySelector('[data-steps]') as HTMLElement
for (const v of [0, 10, 25, 50, 70, 90, 99, 100]) {
  const b = document.createElement('button')
  b.textContent = v + '%'
  b.onclick = () => {
    stopDemo()
    go(v)
  }
  steps.appendChild(b)
}

panel.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).dataset.act
  if (act === 'demo') {
    stopDemo()
    loader.resetLoader()
    // Irregular, real-world-like progress, including a stall to show idle behaviour.
    const script: Array<[number, number]> = [
      [500, 6],
      [700, 13],
      [900, 21],
      [800, 29],
      [1100, 37],
      [700, 46],
      [4600, 54],
      [900, 61],
      [1000, 68],
      [900, 74],
      [1100, 81],
      [1000, 89],
      [900, 95],
      [2800, 99],
      [2400, 100],
    ]
    let t = 0
    for (const [d, v] of script) {
      t += d
      timers.push(window.setTimeout(() => loader.setProgress(v), t))
    }
  } else if (act === 'reset') {
    stopDemo()
    loader.resetLoader()
  } else if (act === 'loading') loader.setStatus('loading')
  else if (act === 'error') {
    stopDemo()
    loader.setStatus('error')
  } else if (act === 'complete') {
    stopDemo()
    loader.setStatus('complete')
  }
})

const rm = panel.querySelector('[data-act=rm]') as HTMLInputElement
rm.checked = loader.getState().reducedMotion
rm.onchange = () => loader.setReducedMotion(rm.checked)

const bg = panel.querySelector('[data-act=bg]') as HTMLSelectElement
bg.onchange = () => {
  document.body.dataset.bg = bg.value
}

const scrub = panel.querySelector('[data-act=scrub]') as HTMLInputElement
scrub.oninput = () => {
  stopDemo()
  go(+scrub.value)
}

let completions = 0
loader.element.addEventListener('startuploader:complete', () => {
  completions++
})

const read = panel.querySelector('[data-read]') as HTMLElement
;(function tick() {
  const s = loader.getState()
  read.textContent = `target ${s.target.toFixed(0).padStart(3)}  visual ${s.visual.toFixed(1).padStart(5)}  ${s.status}${s.idle ? ' · idle' : ''}  completions ${completions}`
  if (document.activeElement !== scrub) scrub.value = String(Math.round(s.target))
  requestAnimationFrame(tick)
})()
