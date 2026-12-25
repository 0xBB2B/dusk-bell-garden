const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../src/game.js')
const ui = require('../src/ui.js')

test('游戏提示跟随场景、解谜状态与守关状态', () => {
  const g = new Game()
  assert.match(ui.guidance(g).goal, /篱|松土/)
  const outside = new Game({ v: 1, stage: 0, cleared: true })
  assert.match(ui.guidance(outside).goal, /门|出口/)
  assert.match(ui.guidance(new Game({ v: 1, stage: 1 })).goal, /书柜|交叉/)
  assert.match(ui.guidance(new Game({ v: 1, stage: 2 })).goal, /木|河|岸/)
  assert.match(ui.guidance(new Game({ v: 1, stage: 3 })).goal, /钟|铃/)
  assert.match(ui.guidance(new Game({ v: 1, stage: 3, awakened: true })).goal, /风雷鬼/)
})

test('钟楼和挑战中不重复显示飞刀，互动键用于机关和出口',()=>{
  for(const g of [new Game({v:1,stage:3}),new Game({v:1,stage:3,awakened:true}),new Game(null,true)]) {
    assert.equal(ui.guidance(g).action,'')
    g.act('use')
    assert.equal(g.shots.length,0)
  }
  const end=new Game({v:1,stage:3,cleared:true})
  Object.assign(end.p,end.room.exit)
  assert.equal(ui.guidance(end).action,'进入')
  end.act('use')
  assert.ok(end.exitDelay>0)
})

test('庭院、书库和钟楼的操作提示与竹篱、阴阳纹和风雷鬼一致', () => {
  const rooms = [0, 1, 2, 3].map(stage => new Game({v:1, stage}))
  assert.deepEqual(rooms.map(g => g.room.name), ['竹林别院','红魔馆书库','樱花神社','朱漆钟楼'])
  assert.match(ui.guidance(rooms[0]).goal, /竹篱/)
  assert.match(ui.guidance(rooms[1]).goal, /阴阳/)
  assert.match(ui.tip(rooms[3]), /双铃|两只铃/)
  for(const g of rooms) {
    assert.doesNotMatch(g.room.clue+g.room.memory+ui.tip(g), /金蛾|花篱|星纹|守钟蛾|阿檀/)
  }
})

test('双铃提示按对准的铃计数，落空时仍要走位', () => {
  const g = new Game({ v: 1, stage: 3 })
  const wait = (n,input) => { for (let i=0; i<n; i++) g.step(0.1,input) }
  g.act('time')
  assert.match(ui.guidance(g).goal, /对准|走到/)
  g.act('shot')
  wait(12,{ y:-1 })
  wait(1,{ x:-1 })
  assert.match(ui.guidance(g).goal, /左铃/)
  g.act('shot')
  assert.match(ui.guidance(g).goal, /右铃/)
  assert.match(ui.guidance(g).goal, /1 *\/ *2/)
  wait(3,{ x:1 })
  g.act('shot')
  assert.match(ui.guidance(g).goal, /恢复|解除/)
})

test('护盾提示只计瞄准的悬镖，到三枚后提示解冻', () => {
  const g = new Game({ v: 1, stage: 3, awakened: true })
  for (let i=0; i<18; i++) g.step(0.1)
  g.act('time')
  for (let i=0; i<9; i++) g.step(0.1,{y:-1})
  g.step(0.1,{x:1})
  for (let i=0; i<13; i++) g.step(0.1, {fire:true})
  g.act('time')
  for (let i=0; i<21 && !g.boss?.shield; i++) g.step(0.1, { fire: true })
  assert.match(ui.guidance(g).goal, /破盾/)
  assert.match(ui.tip(g), /三把飞刀/)
  g.act('time')
  g.step(0.2,{x:-1})
  g.step(0.2)
  g.act('shot')
  assert.match(ui.guidance(g).goal, /0 *\/ *3/)
  g.step(0.2,{x:1})
  g.step(0.08)
  g.act('shot')
  assert.match(ui.guidance(g).goal, /1 *\/ *3/)
  for (let i = 0; i < 6; i++) g.step(0.1, { fire: true })
  assert.match(ui.guidance(g).goal, /解除停时/)
})

test('移动和投镖处于同一帧也能按照新方向出手', () => {
  const g = new Game()
  assert.equal(g.p.dir, 'up')
  g.turn({x:1, y:0})
  g.act('shot')
  assert.equal(g.shots[0].dx, 1)
  assert.equal(g.shots[0].dy, 0)
  g.paused = true
  g.turn({x:-1,y:0})
  assert.equal(g.p.dir, 'right')
})

test('指针位置按画面矩形换算，边框外不触发游戏操作', () => {
  const rect = { left: 105, top: 50, width: 990, height: 660 }
  assert.deepEqual(ui.mapPoint(rect, 600, 380), { x: 768, y: 512 })
  assert.equal(ui.mapPoint(rect, 100, 50), null)
  assert.equal(ui.mapPoint(rect, 250, 751), null)
})

test('键盘动作好记且互不冲突，时长在一分钟处进位', () => {
  assert.deepEqual(['Space','KeyJ','KeyE','KeyK','KeyZ','KeyQ'].map(ui.command), ['time','shot','use','slide','undo',''])
  assert.equal(ui.duration(59.9), '00:59')
  assert.equal(ui.duration(121), '02:01')
})
