export interface InputHandlers {
  /** `pan` is true for two fingers, the right button or shift. */
  drag(dx: number, dy: number, pan: boolean): void
  zoom(logFactor: number, x: number, y: number): void
  tap(x: number, y: number): void
  /** Mouse moving without a button. Null when it leaves. */
  hover(x: number | null, y: number): void
}

export function listen(canvas: HTMLCanvasElement, on: InputHandlers) {
  const pointers = new Map<number, { x: number; y: number }>()
  let moved = 0
  let multi = false

  const middle = () => {
    const p = [...pointers.values()]
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    if (!pointers.size) {
      moved = 0
      multi = false
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size > 1) multi = true
  })

  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId)
    if (!last) {
      if (e.pointerType === 'mouse') on.hover(e.clientX, e.clientY)
      return
    }
    if (pointers.size === 2) {
      const before = middle()
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const after = middle()
      on.drag(after.x - before.x, after.y - before.y, true)
      if (before.d > 0 && after.d > 0) on.zoom(Math.log(before.d / after.d), after.x, after.y)
      return
    }
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y]
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    moved += Math.abs(dx) + Math.abs(dy)
    if (moved > 4 && !multi) on.drag(dx, dy, e.shiftKey || (e.buttons & 2) !== 0)
  })

  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    if (e.type === 'pointerup' && !pointers.size && !multi && moved <= 4 && e.button === 0) on.tap(e.clientX, e.clientY)
  }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('pointerleave', () => on.hover(null, 0))
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())

  // Labels sit above the canvas, so the wheel is handled for the whole page except where a list can scroll.
  addEventListener('wheel', (e) => {
    if ((e.target as Element).closest?.('#panel, #found, dialog')) return
    e.preventDefault()
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    on.zoom(Math.max(-0.9, Math.min(0.9, px * (e.ctrlKey ? 0.012 : 0.0022))), e.clientX, e.clientY)
  }, { passive: false })
}
