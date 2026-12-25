import { bugs, version } from '../package.json'

export const REPOSITORY = bugs.url.replace(/\/issues$/, '')

/** The forms are in .github/ISSUE_TEMPLATE. What is given here is filled in there, by the names of the fields. */
export const feedback = (form: 'wrong-data' | 'problem' | 'idea', view = '') =>
  `${bugs.url}/new?${new URLSearchParams({ template: `${form}.yml`, ...(form === 'idea' ? {} : { view, version }) })}`
