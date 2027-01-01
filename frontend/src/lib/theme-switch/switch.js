import { transition } from './transition.js'

const reduced = '(prefers-reduced-motion: reduce)'
let pending
let latest = 0
let pressed

// The theme a press is already heading to, or the current one if nothing is waiting.
export function upcoming(dark) {
  return pending ?? dark
}

// Animate to a theme from a click or a key press. `applyTheme` must update the DOM before it
// returns, or return a promise that settles once it has.
export function switchTheme(event, frames, dark, applyTheme) {
  const root = document.documentElement
  const turn = ++latest
  // A shortcut listens on the window, so it has no control to start from.
  const control = event.currentTarget
  pressed = control instanceof Element && control !== root ? control : undefined
  pending = dark
  const rect = pressed?.getBoundingClientRect() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight }
  // A keyboard press has no position, so start from the middle.
  const x = event.detail ? event.clientX : rect.left + rect.width / 2
  const y = event.detail ? event.clientY : rect.top + rect.height / 2
  const settle = () => { if (turn === latest) pending = undefined }

  function apply() {
    const change = applyTheme()
    if (change?.then) return change.then(settle, error => { settle(); throw error })
    settle()
  }

  if (matchMedia(reduced).matches || !document.startViewTransition) {
    // Hold the project's own color fades back so the switch is really instant.
    root.dataset.reveal = 'instant'
    const release = () => {
      void root.offsetWidth
      if (turn === latest) delete root.dataset.reveal
    }
    const change = apply()
    if (change) change.then(release, release)
    else release()
    return
  }

  document.addEventListener('mousedown', keepFocus, true)
  document.addEventListener('click', passThrough, true)
  transition(frames, { dark, x, y }, apply)
}

// While the page is a snapshot, the browser sends presses to <html>.
function missed(event) {
  if (event.target !== document.documentElement || !document.documentElement.dataset.reveal) return false
  if (!pressed?.isConnected) return false
  const box = pressed.getBoundingClientRect()
  return event.clientX >= box.left && event.clientX <= box.right &&
    event.clientY >= box.top && event.clientY <= box.bottom
}

function keepFocus(event) {
  if (missed(event)) event.preventDefault()
}

function passThrough(event) {
  if (missed(event)) pressed.click()
}
