import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = (file, encoding = 'utf8') => readFile(new URL(file, root), encoding)
let html = await read('index.html')
const css = await read('src/style.css')
html = html.replace('<link rel="stylesheet" href="src/style.css">', () => '<style>\n' + css + '</style>')

const images = {}
for (const name of ['garden', 'archive', 'river', 'tower', 'sakuya', 'action', 'motion', 'slide', 'oni', 'objects', 'dusk', 'dawn', 'yokai']) {
  images[name] = 'data:image/png;base64,' + await read('assets/' + name + '.png', 'base64')
}
const scripts = ['window.GARDEN_ART = ' + JSON.stringify(images) + ';']
for (const match of html.matchAll(/<script src="(src\/[a-z]+\.js)"><\/script>/g)) {
  scripts.push(await read(match[1]))
}
if (scripts.length !== 10) throw new Error('需要按入口顺序嵌入全部九个程序文件')
html = html.replace(/<script src="src\/[a-z]+\.js"><\/script>\s*/g, '')
html = html.replace('</body>', () => '<script>\n' + scripts.join('\n;\n') + '\n</script>\n</body>')
const out = new URL('暮钟花庭.html', root)
await writeFile(out, html)
console.log(fileURLToPath(out), (Buffer.byteLength(html)/1048576).toFixed(1) + ' MiB')
