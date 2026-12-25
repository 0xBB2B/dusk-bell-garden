const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { Script } = require('node:vm')

const read = (name, encoding = 'utf8') => readFileSync(join(__dirname, '..', name), encoding)
const html = read('暮钟花庭.html')

test('标题、主角头像和关卡提示随游戏一起离线交付', () => {
  const entry = read('index.html')
  const ui = entry.slice(0,entry.indexOf('<script'))
  assert.ok(html.startsWith(ui.replace('<link rel="stylesheet" href="src/style.css">', () => '<style>\n' + read('src/style.css') + '</style>')))
  assert.ok(html.includes('十六夜咲夜') && html.includes('id="portrait"'))
  assert.ok(html.includes('风雷鬼') && html.includes('红魔馆书库'))
  assert.ok(!/守钟蛾|阿檀|金蛾|自动瞄准/.test(html))
})

test('离线操作按键、滑铲与手柄适配随游戏交付',()=>{
  assert.match(html.slice(0,html.indexOf('<body>')+10000),/data-action="slide"/)
  assert.ok(html.includes('左键') && html.includes('右键') && html.includes('R1') && html.includes('L2'))
  assert.ok(html.includes('getGamepads'))
  assert.ok(!/冲刺|ShiftLeft|ShiftRight|dashDelay|['"]dash['"]/.test(html))
  assert.ok(html.includes('滑铲间隔') && html.includes('滑铲擦弹'))
  assert.ok(!/最多五把|刀已满|悬停飞刀.*\/ 5/.test(html))
  assert.ok(html.includes('不限数量') && html.includes('自动回满'))
  assert.ok(!/月刀|月刃|crescent|canMoon|newMoon|data-action="moon"/i.test(html))
})

test('单文件包含同一份样式与九段源代码，能被直接解析', () => {
  const source = read('index.html')
  const files = [...source.matchAll(/<script src="(.+?)"><\/script>/g)].map(m => m[1])
  assert.equal(files.length, 9)
  assert.ok(!/<script[^>]+src=|<link rel="stylesheet"|<img[^>]+src=/.test(html))
  assert.ok(html.includes('<style>\n' + read('src/style.css') + '</style>'))
  const body = html.match(/<script>([\s\S]+?)<\/script>/)?.[1]
  assert.ok(body?.includes(files.map(f => read(f)).join('\n;\n')), '离线脚本和源文件的内容或加载顺序不一致')
  assert.doesNotThrow(() => new Script(body))
})

test('离线版内含十三张完整 PNG，逐张与资源文件相同', () => {
  const files = ['dusk', 'dawn', 'garden', 'archive', 'river', 'tower', 'sakuya', 'action', 'motion', 'objects', 'oni', 'yokai', 'slide']
  const images = JSON.parse(html.match(/window\.GARDEN_ART = (.+);/)?.[1])
  assert.deepEqual(Object.keys(images).sort(), files.sort())
  for (const name of files) {
    const encoded = 'data:image/png;base64,' + read('assets/' + name + '.png', 'base64')
    assert.ok(images[name] === encoded, name + ' 的内嵌图片与文件不一致')
  }
})
