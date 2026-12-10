import gsap from 'gsap'

type Point = { x: number; y: number }

function centerOf(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/**
 * Flies a name chip from a suggestion row to the staff section on the same arc and timing as
 * the drone assignment flight. Resolves when the chip has landed; never rejects.
 */
export function flyStaffChip(
  source: HTMLElement | null,
  target: HTMLElement | null,
  name: string,
): Promise<void> {
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!source || !target || reducedMotion) return Promise.resolve()

  const start = centerOf(source.getBoundingClientRect())
  const end = centerOf(target.getBoundingClientRect())
  const arc = Math.max(34, Math.min(78, Math.abs(end.x - start.x) * 0.15))
  const control = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - arc }

  const chip = document.createElement('div')
  chip.className = 'mg-staff-flying-chip'
  chip.setAttribute('aria-hidden', 'true')
  const avatar = document.createElement('span')
  avatar.textContent = name.trim().charAt(0).toUpperCase() || '?'
  const label = document.createElement('strong')
  label.textContent = name
  chip.append(avatar, label)
  document.body.append(chip)

  const proxy = { progress: 0 }
  const render = () => {
    const p = proxy.progress
    const inverse = 1 - p
    gsap.set(chip, {
      x: inverse * inverse * start.x + 2 * inverse * p * control.x + p * p * end.x,
      y: inverse * inverse * start.y + 2 * inverse * p * control.y + p * p * end.y,
      scale: p < 0.4 ? 0.9 + (p / 0.4) * 0.15 : 1.05 - ((p - 0.4) / 0.6) * 0.3,
    })
  }

  return new Promise((resolve) => {
    gsap.set(chip, { xPercent: -50, yPercent: -50, autoAlpha: 0 })
    render()
    gsap
      .timeline({
        onComplete: () => {
          chip.remove()
          target.classList.add('is-receiving')
          window.setTimeout(() => target.classList.remove('is-receiving'), 700)
          resolve()
        },
      })
      .to(chip, { autoAlpha: 1, duration: 0.12, ease: 'power1.out' })
      .to(proxy, { progress: 1, duration: 0.98, ease: 'power3.inOut', onUpdate: render })
      .to(chip, { scale: 0.5, autoAlpha: 0, duration: 0.2, ease: 'power2.in' })
  })
}
