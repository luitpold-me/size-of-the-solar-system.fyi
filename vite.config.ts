import { defineConfig } from 'vite'

export default defineConfig({
  // Works at any address, also in a folder.
  base: './',
  // The licenses of three.js and others ask that their text comes along with every copy.
  build: { license: { fileName: 'licenses.txt' } },
})
