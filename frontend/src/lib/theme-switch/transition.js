// Keep the same number of points at each step so CSS can interpolate the outline.
function keyframes(effect) {
  if (effect.clip) {
    return 'from { clip-path: ' + effect.clip[0] + ' } to { clip-path: ' + effect.clip[1] + ' }'
  }
  const steps = effect.steps ?? 12
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const eased = (1 - Math.cos(t * Math.PI)) / 2
    const frame = effect.draw(eased)
    const rules = typeof frame === 'string' ? { 'clip-path': frame } : frame
    const css = Object.entries(rules).map(([name, value]) => name + ':' + value).join(';')
    return (t * 100) + '%{' + css + '}'
  }).join('\n')
}

// Pass a synchronous theme update and the origin in viewport coordinates.
export function transition(frames, options, applyTheme) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches || !document.startViewTransition) {
    applyTheme()
    return
  }

  const effect = frames(options)
  const root = document.documentElement
  const style = document.createElement('style')
  style.textContent = '@keyframes reveal-theme {' + (effect.enter ?? keyframes(effect)) + '}'
  if (effect.exit) style.textContent += '@keyframes leave-theme {' + effect.exit + '}'
  document.head.append(style)
  const ms = effect.duration / (options.speed ?? 1)
  root.style.setProperty('--timing', ms + 'ms ' + (effect.easing ?? 'linear'))
  root.dataset.reveal = effect.exit ? 'both' : effect.reverse ? 'old' : 'new'
  const change = document.startViewTransition(applyTheme)
  change.ready.catch(() => {}) // A resize or another tap can skip a capture.
  const skip = () => change.skipTransition()
  reduced.addEventListener('change', skip)
  change.finished.finally(() => {
    style.remove()
    reduced.removeEventListener('change', skip)
    if (current !== change) return
    current = undefined
    delete root.dataset.reveal
    root.style.removeProperty('--timing')
  })
  current = change
  return skip
}
let current
