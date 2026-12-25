import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { feedback } from '../src/feedback.ts'

test('the links for feedback fill in fields that the forms have', () => {
  for (const form of ['wrong-data', 'problem', 'idea'] as const) {
    const fields = new URL(feedback(form, 'https://example.org/io/#at=io&view=top')).searchParams
    const file = readFileSync(`.github/ISSUE_TEMPLATE/${fields.get('template')}`, 'utf8')
    fields.delete('template')
    for (const name of fields.keys()) expect(file, form).toContain(`id: ${name}\n`)
    if (form !== 'idea') expect(fields.get('view')).toBe('https://example.org/io/#at=io&view=top')
  }
})
