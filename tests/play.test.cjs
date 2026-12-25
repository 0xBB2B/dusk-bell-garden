const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../src/game.js')
const { bells } = require('../src/world.js')

function advance(g, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step(1 / 60, input)
    g.drain?.()
  }
}

function room(stage) {
  return new Game({ v: 1, stage, sand: 0, time: 0, deaths: 0 })
}

function walk(g, x, y) {
  g.tap(x, y)
  advance(g, 3.4)
}

function waitUntil(g, check, timeout = 8, input = {}) {
  for (let n = 0; n < timeout * 60; n++) {
    if (check()) return
    advance(g, 1 / 60, input)
  }
  assert.ok(check(), JSON.stringify([g.stage, g.p, g.state]))
}

function lineUpBells(g) {
  waitUntil(g, () => g.p.y <= 505, 2, { y: -1 })
  g.act('time')
  advance(g, 0.12, { x: -1 })
  g.act('shot')
  advance(g, 0.28, { x: 1 })
  g.act('shot')
}

function firstWave(g) {
  waitUntil(g, () => g.boss.attack < 0.72, 3.5)
  g.act('time')
  const dy = g.boss.y + 53 - g.p.y
  advance(g, Math.abs(dy) / 340, { y: Math.sign(dy) })
  waitUntil(g, () => g.p.x <= 655, 2, { x: -1 })
  advance(g, 0.08, { x: 1 })
  advance(g, 1.25, { fire: true })
  g.act('time')
  waitUntil(g, () => g.boss?.shield, 4, { fire: true })
}

function finishFight(g) {
  firstWave(g)
  g.act('time')
  advance(g, 1.25, { fire: true })
  g.act('time')
  advance(g, 0.65, { fire: true })
  advance(g, 0.62, { y: -1 })
  advance(g, 0.09, { x: 1 })
  waitUntil(g, () => g.solved, 4, { fire: true })
}

test('转身与松手后四向直射，点击敌人也不能改变朝向', () => {
  for (const [x, y] of [[1,0],[-1,0],[0,-1],[0,1]]) {
    const g = new Game()
    advance(g, 0.07, { x, y })
    advance(g, 0.05)
    const dir = g.p.dir
    g.tap(g.enemies[0].x, g.enemies[0].y)
    const s = g.shots[0]
    assert.equal(g.p.dir, dir)
    assert.deepEqual([s.dx,s.dy], [x,y])
    assert.equal(x ? s.y : s.x, x ? g.p.y - 53 : g.p.x)
    const from = { ...s }
    advance(g, 0.11, { x: -x, y: -y })
    assert.deepEqual([s.dx,s.dy], [x,y])
    assert.ok((s.x - from.x) * x + (s.y - from.y) * y > 0)
    assert.equal(x ? s.y : s.x, x ? from.y : from.x)
  }
})

test('连射跟随新的朝向，旧镖在敌人移动和停时前后始终走直线', () => {
  const g = new Game({ v: 1, stage: 3, awakened: true })
  advance(g, 0.18, { x: 1 })
  const x = g.p.x
  g.act('shot', { x: 0, y: 0 })
  const shot = g.shots[0]
  const line = shot.y
  advance(g, 0.14, { y: -1 })
  assert.deepEqual([shot.dx, shot.dy, shot.y], [1,0,line])
  assert.ok(shot.x > x)
  g.act('time')
  const fixed = { ...shot }
  advance(g, 0.42, { y: 1, fire: true })
  assert.deepEqual(shot, fixed)
  assert.ok(g.shots.some(s => s.held))
  assert.ok(g.shots.filter(s => s.held).every(s => s.dx === 0 && s.dy === 1))
  const health = g.boss.hp
  g.act('time')
  advance(g, 0.8)
  assert.equal(shot.y, line)
  assert.equal(g.boss.hp, health)
})

test('站在入口点两只铃和在中线只向一边投镖都不能过关', () => {
  const g = room(3)
  g.act('time')
  for (const b of bells) {
    g.tap(b.x,b.y)
    advance(g, 0.3)
  }
  assert.ok(g.shots.length > 0)
  assert.ok(g.shots.every(s => s.dx === 0 && s.dy === -1))
  g.act('time')
  advance(g, 1.2)
  assert.equal(g.boss, null)
  advance(g, 1.23, { y: -1 })
  advance(g, 0.15, { x: -1 })
  g.act('time')
  advance(g, 1.1, { fire: true })
  g.act('time')
  advance(g, 0.5)
  assert.equal(g.boss, null)
  assert.ok(g.bellGlow[0] > 0 && g.bellGlow[1] === 0)
})

test('停时下走到两只铃的下方分别向上投镖也能过关', () => {
  const g = room(3)
  walk(g, 386, 733)
  g.act('time')
  advance(g, 0.2, { y: -1 })
  g.act('use')
  const left = { ...g.shots[0] }
  advance(g, 2.24, { x: 1 })
  advance(g, 0.23, { y: -1 })
  g.act('shot')
  assert.deepEqual(g.shots[0], left)
  assert.equal(g.shots.length, 2)
  assert.ok(g.shots.every(s => s.dx === 0 && s.dy === -1))
  g.act('time')
  advance(g, 0.6)
  assert.ok(g.boss)
})

test('双铃齐鸣后风雷鬼从门前落下，出场时让开中央的玩家', () => {
  const g = room(3)
  lineUpBells(g)
  g.act('time')
  waitUntil(g, () => g.boss)
  const origin = g.boss.y
  advance(g, .39)
  assert.ok(g.boss.y > origin)
  assert.ok(g.boss.y + 145 < g.p.y - 124, '云底不挡住咲夜的头')
  advance(g, .83)
  assert.ok(g.boss.x > g.p.x + 150 && g.boss.y > g.p.y)
})

test('双铃之间朝同一侧持续射击，风雷鬼能离开这条射线', () => {
  const g = room(3)
  lineUpBells(g)
  g.act('time')
  waitUntil(g, () => g.boss)
  const hp = g.boss.hp
  advance(g, 3.8, { fire: true })
  assert.ok(g.boss.hp < hp && g.boss.hp > hp / 2)
  assert.equal(g.boss.shield, false)
})

test('点地左右走位到非整格落点，最后几像素不能让角色反向', () => {
  const g = room(3)
  walk(g, 768, 502)
  g.act('time')
  g.tap(663, 502)
  advance(g, 0.55)
  assert.equal(g.p.dir, 'left')
  g.tap(386, 449)
  g.tap(859, 505)
  advance(g, 0.9)
  assert.equal(g.p.dir, 'right')
  g.tap(1148, 449)
  assert.deepEqual(g.shots.map(s => [s.dx,s.dy]), [[-1,0],[1,0]])
  g.act('time')
  advance(g, 0.5)
  assert.ok(g.boss)
})

test('庭院从正面走会被篱笆挡住，松土可双向穿过', () => {
  const g = new Game()
  advance(g, 0.76, { y: -1 })
  advance(g, 0.8, { x: 1 })
  assert.ok(g.p.x > 795 && g.p.x < 855, '应到达篱笆左沿并停住')
  assert.equal(g.solved, false)
  g.act('use')
  advance(g, 0.7)
  assert.ok(g.p.x > 928 && g.p.x < 1030, '从松土进入竹篱内院')
  g.act('use')
  advance(g, 0.7)
  assert.ok(g.p.x < 855)
})

test('未解谜不可通过出口，存档损坏时从安全入口开始', () => {
  const g = new Game({ v: 1, stage: 99, sand: 5000, cleared: true })
  assert.equal(g.stage, 0)
  assert.equal(g.sand, 0)
  advance(g, 3, { y: -1 })
  g.act('use')
  advance(g, 1)
  assert.equal(g.stage, 0)
  assert.equal(g.solved, false)
})

test('书库交叉口被占时不可穿柜，回退恢复书柜与站位', () => {
  const g = room(1)
  const initial = structuredClone(g.crates)
  walk(g, 493, 568)
  advance(g, 0.6, { x: 1 })
  assert.deepEqual(g.crates, initial)
  walk(g, 768, 687)
  advance(g, 0.36, { y: -1 })
  assert.ok(g.crates[1].y < initial[1].y)
  g.act('undo')
  assert.deepEqual(g.crates, initial)
  assert.equal(g.solved, false)
})

test('怀表暂停河流，错位时无法跳河，手动解除仍能再试', () => {
  const g = room(2)
  walk(g, 768, 819)
  waitUntil(g, () => !g.aligned())
  g.act('time')
  const logs = g.logs()
  advance(g, 0.8)
  assert.deepEqual(g.logs(), logs)
  g.act('use')
  advance(g, 0.5)
  assert.ok(g.p.y > 765)
  g.act('time')
  advance(g, 0.8)
  assert.equal(g.frost, 0)
  assert.notDeepEqual(g.logs(), logs)
})

test('过河时解冻会回到南岸，重新停时后可以跳过三根浮木', () => {
  const g = room(2)
  walk(g, 768, 813)
  waitUntil(g, () => g.aligned())
  g.act('time')
  g.act('use')
  advance(g, 0.45)
  assert.equal(g.log, 1)
  g.act('time')
  advance(g, 1.2)
  assert.ok(g.p.y > 768)
  assert.equal(g.log, 0)
  waitUntil(g, () => g.aligned())
  g.act('time')
  advance(g, 2.4, { y: -1 })
  assert.ok(g.solved || g.stage === 3)
})

test('双铃需要同步，菜单暂停不能消耗怀表时间', () => {
  const g = room(3)
  g.act('shot')
  advance(g, 1.5)
  assert.ok(!g.boss)
  lineUpBells(g)
  advance(g, 0.4)
  assert.equal(g.shots.length, 2)
  const before = structuredClone(g.shots)
  const time = g.frost
  g.paused = true
  advance(g, 8)
  assert.equal(g.frost, time)
  assert.deepEqual(g.shots, before)
  g.paused = false
  g.act('time')
  advance(g, 1)
  assert.ok(g.boss)
})

test('守关战失败可直接重试，回读进度时保留收集物与双铃状态', () => {
  const g = new Game({ v: 1, stage: 3, sand: 7, time: 123, deaths: 0, awakened: true })
  assert.ok(g.boss)
  waitUntil(g, () => g.state === 'dead', 55)
  g.retry()
  assert.ok(g.boss && g.p.hp > 0)
  const h = new Game(g.save())
  assert.equal(h.stage, 3)
  assert.equal(h.sand, 7)
  assert.equal(h.deaths, 1)
  assert.ok(h.boss)
  assert.equal(h.state, 'play')
})

test('护盾挡住普通连射和分批攻击，同一次停时的三枚飞镖都击中才能破盾', () => {
  const g = new Game({ v: 1, stage: 3, awakened: true })
  firstWave(g)
  const hp = g.boss.hp
  advance(g, 7, { fire: true })
  assert.equal(g.boss.hp, hp)
  assert.equal(g.orbs.length, 0)
  g.act('time')
  advance(g, 0.4)
  g.act('shot')
  advance(g, 0.28)
  g.act('shot')
  advance(g, 0.28, { x: -1 })
  g.act('shot')
  assert.equal(g.heldCount, 3)
  assert.equal(g.linedShots, 2)
  g.act('time')
  advance(g, 1, { x: 1 })
  advance(g, 0.72, { x: -1 })
  advance(g, 0.06, { x: 1 })
  assert.equal(g.boss.hp, hp)
  assert.equal(g.boss.shield, true)
  for (const count of [1, 2, 3]) {
    g.act('time')
    advance(g, 0.4)
    for (let i = 0; i < count; i++) {
      g.act('shot')
      advance(g, 0.25)
    }
    g.act('time')
    advance(g, 1.2)
    assert.equal(g.boss.shield, count < 3)
    assert.equal(g.boss.hp, count < 3 ? hp : hp - 3)
  }
})

test('完整游戏输入路线，四关、四枚时砂、首领与结局', () => {
  const g = new Game()
  walk(g, 462, 388)
  assert.equal(g.sand, 1)
  walk(g, 804, 646)
  g.act('use')
  advance(g, 0.7)
  walk(g, 1090, 550)
  assert.ok(g.solved)
  walk(g, 968, 645)
  g.act('use')
  advance(g, 0.7)
  walk(g, 768, 253)
  assert.equal(g.stage, 1)
  walk(g, 768, 665)
  advance(g, 1.15, { y: -1 })
  walk(g, 350, 546)
  assert.equal(g.sand, 3)
  walk(g, 510, 570)
  advance(g, 1.8, { x: 1 })
  assert.ok(g.solved)
  walk(g, 768, 252)
  assert.equal(g.stage, 2)
  walk(g, 769, 814)
  waitUntil(g, () => g.aligned())
  g.act('time')
  for (let i = 0; i < 4; i++) {
    g.act('use')
    advance(g, 0.43)
  }
  assert.ok(g.solved)
  walk(g, 322, 342)
  assert.equal(g.sand, 7)
  walk(g, 770, 123)
  assert.equal(g.stage, 3)
  walk(g, 1301, 733)
  assert.equal(g.sand, 15)
  walk(g, 768, 785)
  lineUpBells(g)
  g.act('time')
  advance(g, 1.1)
  assert.ok(g.boss)
  finishFight(g)
  walk(g, 768, 310)
  assert.equal(g.state, 'won')
  assert.equal(g.sand, 15)
})

test('只点目标也能从竹篱内院穿回庭院，再把两辆书柜都推到阴阳石', () => {
  const g = new Game()
  for (const [x, y] of [[1090, 553], [766, 190], [768, 530], [768, 415], [628, 520], [768, 520], [908, 520], [763, 204]]) {
    walk(g, x, y)
  }
  assert.equal(g.stage, 2)
})

test('站在左铃旁停时向左再向右投镖，远近两铃同一帧响起', () => {
  const g = room(3)
  walk(g, 563, 502)
  advance(g, 0.13, { x: -1 })
  assert.ok(g.p.x < 525)
  g.act('time')
  g.act('shot')
  advance(g, 0.35, { x: 1 })
  g.act('shot')
  advance(g, 0.35)
  g.act('time')
  const strikes = []
  for (let frame = 0; frame < 40; frame++) {
    g.step(1 / 60)
    for (const event of g.drain()) if (event.type === 'bell') strikes.push(frame)
  }
  assert.ok(g.boss)
  assert.equal(strikes.length, 2)
  assert.equal(strikes[0], strikes[1])
})

test('滑铲不能直接越过墙壁或跳进水里', () => {
  const g = room(2)
  advance(g, 0.3, { y: -1 })
  g.act('slide', { x: 0, y: -1 })
  advance(g, 1)
  assert.ok(g.p.y >= 774)
  assert.equal(g.log, 0)
  assert.equal(g.solved, false)
})

test('单独一枚悬镖和未经停时的两次命中都不能解锁双铃', () => {
  const g = room(3)
  advance(g, 1.23, { y: -1 })
  advance(g, 0.12, { x: -1 })
  g.act('time')
  g.act('shot')
  advance(g, 0.43)
  g.act('time')
  advance(g, 0.45)
  assert.ok(g.bellGlow[0] > 0 && g.bellGlow[1] === 0)
  advance(g, 0.15, { x: 1 })
  advance(g, 0.38, { fire: true })
  assert.ok(g.bellGlow[0] > 0 && g.bellGlow[1] > 0)
  assert.equal(g.boss, null)
  assert.equal(g.solved, false)
})

test('只靠方向和动作键，不点击地图也能打通四关、触发普通结局', () => {
  const g = new Game()
  const move = (seconds, x, y) => advance(g, seconds, { x, y })
  const up = { y: -1 }
  move(0.8, 0, -1)
  g.act('use')
  advance(g, 0.5)
  move(0.35, 1, 0)
  move(0.28, 0, -1)
  assert.ok(g.solved)
  move(0.28, 0, 1)
  move(0.36, -1, 0)
  g.act('use')
  advance(g, 0.5)
  waitUntil(g, () => g.stage === 1, 3, up)

  move(1.8, 0, -1)
  move(0.76, -1, 0)
  move(0.43, 0, 1)
  move(1.93, 1, 0)
  assert.ok(g.solved)
  move(1, 0, -1)
  waitUntil(g, () => g.stage === 2, 3, { x: -1 })

  move(0.5, 0, -1)
  waitUntil(g, () => g.aligned())
  g.act('time')
  waitUntil(g, () => g.stage === 3, 4, up)
  lineUpBells(g)
  g.act('time')
  waitUntil(g, () => g.boss)
  finishFight(g)
  move(0.22, 1, 0)
  waitUntil(g, () => g.state === 'won', 4, up)
  assert.equal(g.sand, 0)
})

test('时间耗尽与手动恢复的规则一致，在浮木上会被冲回南岸', () => {
  const g = room(2)
  advance(g, 0.6, { y: -1 })
  waitUntil(g, () => g.aligned())
  g.act('time')
  g.act('use')
  advance(g, 1)
  assert.equal(g.log, 1)
  advance(g, 6)
  assert.equal(g.frost, 0)
  assert.equal(g.log, 0)
  assert.ok(g.onBank())
  assert.equal(g.solved, false)
})
