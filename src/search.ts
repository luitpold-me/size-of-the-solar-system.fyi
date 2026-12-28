import type { Body } from './bodies.ts'
import type { Border } from './borders.ts'
import type { Figure } from './figures.ts'
import type { Group } from './groups.ts'
import type { Orbit } from './orbits.ts'
import { iconButton, node } from './ui.ts'
import type { Vista } from './vistas.ts'
import { alsoCalled, tr } from './words.ts'

type Goal = Body | Group | Orbit | Border | Vista | Figure
/** What the list shows of it. */
type Hit = Pick<Goal, 'id' | 'name' | 'kind'>

/** An empty search shows only what everybody knows, in the order from the Sun. */
const KNOWN = 4
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd')
const squeeze = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

/** Best matches first: the whole name, start of the name, start of a word, inside the name, kind of object or another name. In any language, the English words find it, too. */
export function find<T extends Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also' | 'deep'>>(query: string, bodies: readonly T[]): T[] {
  const q = squeeze(query)
  if (!q) return bodies.filter((b) => b.rank >= KNOWN && !b.deep)
  const scoreOf = (name: string) => {
    if (squeeze(name) === q) return -1
    if (squeeze(name).startsWith(q)) return 0
    if (plain(name).split(/\s+/).some((w) => w.startsWith(q))) return 1
    return squeeze(name).includes(q) ? 2 : Infinity
  }
  const isKind = (kind: string) => {
    const words = kind.split(/\s+/).map(squeeze)
    return words.some((w, i) => {
      const rest = words.slice(i).join('')
      return rest.startsWith(q) || [w, rest].includes(q.replace(/s$/, ''))
    })
  }
  const score = (b: T) => Math.min(scoreOf(b.name), scoreOf(b.key), [b.kind, tr(b.kind), b.also ?? '', alsoCalled(b.key)].some(isKind) ? 3 : Infinity)
  return bodies.map((b) => ({ b, s: score(b) })).filter((x) => x.s < Infinity)
    .sort((x, y) => x.s - y.s || y.b.rank - x.b.rank).map((x) => x.b)
}

export interface SearchActions {
  choose(id: Goal['id']): void
  /** Somebody went to another line of the list. */
  moved(): void
  /** It has just opened or closed. */
  toggled(open: boolean): void
  /** Whether it stays when the keyboard of a phone goes away. */
  stays(): boolean
  /** What else fits, from lists that are too long to look at. Null while they are still on their way. */
  others(query: string): Hit[] | null
}

/** A field that finds an object by its name or kind. It is there only while somebody searches. The list follows the ARIA combobox pattern. */
export class Search {
  private readonly input = node('input')
  private readonly list = node('ul')
  /** Tells screen readers how many were found. */
  private readonly count = node('p', 'unseen')
  /** What else can be found, for who has not typed anything yet, or nothing that exists. */
  private readonly more = node('p', 'more')
  private readonly root: HTMLElement
  private readonly opener: HTMLElement
  private readonly bodies: readonly Goal[]
  private readonly on: SearchActions
  private found: Hit[] = []
  private active = 0
  /** Opened from the button by keyboard, so that the focus goes back there. */
  private pressed = false

  constructor(root: HTMLElement, opener: HTMLElement, bodies: readonly Goal[], on: SearchActions) {
    this.root = root
    this.opener = opener
    this.bodies = bodies
    this.on = on
    const { input, list } = this
    list.id = 'found'
    list.role = 'listbox'
    list.ariaLabel = tr('Objects')
    Object.assign(input, { type: 'text', placeholder: tr('Find'), autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', role: 'combobox', ariaLabel: tr('Find an object'), ariaExpanded: 'false', ariaAutoComplete: 'list' })
    input.setAttribute('aria-controls', list.id)
    this.count.role = 'status'
    // On a phone, the keyboard covers the button that opened it.
    const shut = iconButton('close', tr('Close'), () => this.leave(), 'close')
    root.append(input, shut, list, this.more, this.count)
    opener.ariaExpanded = 'false'

    // A press on the list or the button must not take the focus from the field, which would close it.
    for (const el of [list, opener]) el.addEventListener('mousedown', (e) => e.preventDefault())
    opener.addEventListener('click', () => (this.open ? this.close() : this.show()))
    input.addEventListener('blur', () => on.stays() || this.close())
    input.addEventListener('input', () => this.update())
    input.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (step && this.found.length) {
        e.preventDefault()
        this.go((this.active + step + this.found.length) % this.found.length)
      } else if (e.key === 'Enter' && !e.isComposing && this.found[this.active]) this.choose(this.found[this.active].id)
      else if (e.key === 'Escape') this.leave()
    })
  }

  get open() {
    return !this.root.hidden
  }

  show() {
    this.pressed = document.activeElement === this.opener
    this.input.value = ''
    this.toggle(true)
    this.update()
    this.input.focus()
  }

  close() {
    if (!this.open) return
    this.toggle(false)
    this.input.blur()
  }

  /** Looks again when more has arrived. */
  refresh() {
    if (this.open) this.update()
  }

  private leave() {
    this.close()
    if (this.pressed) this.opener.focus()
  }

  private choose(id: Goal['id']) {
    this.close()
    this.on.choose(id)
  }

  private toggle(on: boolean) {
    this.root.hidden = !on
    this.opener.ariaExpanded = this.input.ariaExpanded = String(on)
    if (!on) this.count.textContent = ''
    this.on.toggled(on)
  }

  private update() {
    const found = find(this.input.value, this.bodies)
    const others = this.on.others(this.input.value)
    this.found = [...found, ...(others ?? []).filter(({ id }) => !found.some((b) => b.id === id))]
    this.list.replaceChildren(...this.found.map((b, i) => {
      const el = node('li', '', node('span', '', b.name), node('small', '', tr(b.kind)))
      el.id = `found-${i}`
      el.role = 'option'
      el.addEventListener('pointermove', () => this.go(i))
      el.addEventListener('click', () => this.choose(b.id))
      return el
    }))
    const nothing = others ? tr('Nothing by this name.') : tr('The stars without a name are still on their way.')
    const more = tr('Also here: moons, probes, asteroids, stars, and constellations. Most stars go by a number, like HIP 418.')
    if (!this.found.length) this.list.append(node('li', 'none', nothing))
    this.more.textContent = this.found.length && this.input.value ? '' : more
    this.count.textContent = this.found.length ? tr`${this.found.length} found` : nothing
    this.mark(0)
  }

  private go(i: number) {
    if (i !== this.active) this.on.moved()
    this.mark(i)
  }

  private mark(i: number) {
    this.active = i
    ;[...this.list.children].forEach((el, j) => (el.ariaSelected = String(i === j && this.found.length > 0)))
    this.list.children[i].scrollIntoView({ block: 'nearest' })
    if (this.found.length) this.input.setAttribute('aria-activedescendant', `found-${i}`)
    else this.input.removeAttribute('aria-activedescendant')
  }
}
