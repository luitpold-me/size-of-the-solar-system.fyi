import { ACCENTS } from './accents.ts'
import type { Body } from './bodies.ts'
import type { Border } from './borders.ts'
import type { Figure } from './figures.ts'
import type { Group } from './groups.ts'
import type { Orbit } from './orbits.ts'
import type { STAR_MAP } from './stars.ts'
import { icon, node } from './ui.ts'

type Goal = Body | Group | Orbit | Border | typeof STAR_MAP | Figure

/** An empty search shows only the best known. */
const LIMIT = 7
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const squeeze = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

/** Best matches first: the whole name, start of the name, start of a word, inside the name, kind of object. */
export function find<T extends Pick<Body, 'name' | 'kind' | 'rank' | 'also'>>(query: string, bodies: readonly T[]): T[] {
  const q = squeeze(query)
  const first = q ? bodies.length : LIMIT
  const score = (b: T) => {
    if (squeeze(b.name) === q) return -1
    if (squeeze(b.name).startsWith(q)) return 0
    if (plain(b.name).split(/\s+/).some((w) => w.startsWith(q))) return 1
    if (squeeze(b.name).includes(q)) return 2
    return [b.kind, b.also ?? ''].some((kind) => {
      const words = plain(kind).split(/\s+/)
      return words.some((w, i) => {
        const rest = words.slice(i).join('')
        return rest.startsWith(q) || [w, rest].includes(q.replace(/s$/, ''))
      })
    }) ? 3 : Infinity
  }
  return bodies.map((b) => ({ b, s: score(b) })).filter((x) => x.s < Infinity)
    .sort((x, y) => x.s - y.s || y.b.rank - x.b.rank).slice(0, first).map((x) => x.b)
}

/** One field that names the object in focus and finds another. The list follows the ARIA combobox pattern. */
export class Search {
  private readonly input = node('input')
  private readonly kind = node('span', 'kind')
  private readonly list = node('ul')
  /** Tells screen readers how many were found. */
  private readonly count = node('p', 'unseen')
  private readonly root: HTMLElement
  private readonly bodies: readonly Goal[]
  private readonly choose: (id: Goal['id']) => void
  private found: Goal[] = []
  private active = 0
  private shown: Goal | null = null

  constructor(root: HTMLElement, bodies: readonly Goal[], choose: (id: Goal['id']) => void) {
    this.root = root
    this.bodies = bodies
    this.choose = (id) => {
      this.input.blur()
      choose(id)
    }
    const { input, list } = this
    list.id = 'found'
    list.role = 'listbox'
    list.ariaLabel = 'Objects'
    list.hidden = true
    Object.assign(input, { type: 'text', placeholder: 'Find an object', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', role: 'combobox', ariaLabel: 'Find an object', ariaExpanded: 'false', ariaAutoComplete: 'list' })
    input.setAttribute('aria-controls', list.id)
    root.insertAdjacentHTML('afterbegin', icon('find'))
    this.count.role = 'status'
    root.append(node('span', 'field', input, this.kind), list, this.count)

    root.addEventListener('pointerdown', (e) => {
      // A press on the icon or the list must not take the focus from the field.
      if (e.target === input) return
      e.preventDefault()
      input.focus()
    })
    input.addEventListener('focus', () => {
      input.value = ''
      this.root.classList.add('on')
      this.update()
    })
    input.addEventListener('blur', () => {
      this.root.classList.remove('on')
      list.hidden = true
      this.count.textContent = ''
      input.ariaExpanded = 'false'
      this.write()
    })
    input.addEventListener('input', () => this.update())
    input.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (step && this.found.length) {
        e.preventDefault()
        this.mark((this.active + step + this.found.length) % this.found.length)
      } else if (e.key === 'Enter' && !e.isComposing && this.found[this.active]) this.choose(this.found[this.active].id)
      else if (e.key === 'Escape') input.blur()
    })
  }

  focus() {
    this.input.focus()
  }

  /** The object in focus, or null for none. */
  show(body: Goal | null) {
    if (body === this.shown) return
    this.shown = body
    if (document.activeElement !== this.input) this.write()
  }

  private write() {
    this.input.value = this.shown?.name ?? ''
    // As wide as the name, so that the kind drops out of sight when there is no room for both.
    this.input.size = this.input.value.length || 1
    this.kind.textContent = this.shown?.kind ?? ''
    this.root.style.setProperty('--c', this.shown && ACCENTS[this.shown.id])
  }

  private update() {
    this.found = find(this.input.value, this.bodies)
    this.list.replaceChildren(...this.found.map((b, i) => {
      const el = node('li', '', node('span', '', b.name), node('small', '', b.kind))
      el.style.setProperty('--c', ACCENTS[b.id])
      el.id = `found-${i}`
      el.role = 'option'
      el.addEventListener('pointermove', () => this.mark(i))
      el.addEventListener('click', () => this.choose(b.id))
      return el
    }))
    const nothing = 'Nothing with this name here yet.'
    if (!this.found.length) this.list.append(node('li', 'none', nothing))
    this.count.textContent = this.found.length ? `${this.found.length} found` : nothing
    this.list.hidden = false
    this.input.ariaExpanded = 'true'
    this.mark(0)
  }

  private mark(i: number) {
    this.active = i
    ;[...this.list.children].forEach((el, j) => (el.ariaSelected = String(i === j && this.found.length > 0)))
    this.list.children[i].scrollIntoView({ block: 'nearest' })
    if (this.found.length) this.input.setAttribute('aria-activedescendant', `found-${i}`)
    else this.input.removeAttribute('aria-activedescendant')
  }
}
