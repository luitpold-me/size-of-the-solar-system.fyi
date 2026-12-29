/** Where the files of the faint stars are. There are hundreds, so the browser only gets this list once it needs one of them. */
export const FILES = import.meta.glob<string>('./data/faint/*.bin', { eager: true, query: '?url', import: 'default' })
export { default as index } from './data/faint.json'
