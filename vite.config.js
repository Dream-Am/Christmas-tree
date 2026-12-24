import { defineConfig } from 'vite'
import { copyFile, readFile } from 'node:fs/promises'

// Produce the single shareable page beside the source folders.
export default defineConfig(({ command, isPreview }) => ({
  root: command === 'serve' && !isPreview ? 'src' : '.',
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: 'src/main.js', formats: ['iife'], name: 'MidnightFir' },
  },
  plugins: [{
    name: 'standalone-christmas-page',
    apply: 'build',
    enforce: 'post',
    async writeBundle() {
      await copyFile('dist/Christmas_Tree.html', 'Christmas_Tree.html')
    },
    async generateBundle(_, bundle) {
      const files = Object.values(bundle)
      const [entry] = files
      if (files.length !== 1 || entry.type !== 'chunk' || entry.imports.length || entry.dynamicImports.length) {
        this.error('Expected one self-contained JavaScript bundle')
      }
      const template = await readFile('src/index.html', 'utf8')
      const license = await readFile('node_modules/three/LICENSE', 'utf8')
      const fontLicense = await readFile('src/Cormorant-OFL.txt', 'utf8')
      const tag = '<script type="module" src="/main.js"></script>'
      if (!template.includes(tag)) this.error('Missing entry script in src/index.html')
      const code = entry.code.replace(/<\/script/gi, '<\\/script')
      const source = template.replace(tag, () =>
        '<!--\n' + license + '\n-->\n    <script type="text/plain" id="font-license">' +
        fontLicense + '</script>\n    <script>\n' + code + '\n</script>')
      delete bundle[entry.fileName]
      this.emitFile({ type: 'asset', fileName: 'Christmas_Tree.html', source })
    },
  }],
}))
