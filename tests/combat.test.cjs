const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Game, HEARTS } = require('../src/game.js')

const room = (stage = 0, extra = {}) => new Game({ v: 1, stage, ...extra })
function run(g, seconds, input = {}) {
  for (let i = 0; i < Math.round(90 * seconds); i++) g.step(1 / 90, input)
  return g.drain()
}
function range() {
  const g = room()
  g.enemies = []
  g.drain()
  return g
}
function orb(g, side = 48, y = -64, dy = 300) {
  const o = { x: g.p.x + side, y: g.p.y - 45 + y, dx: 0, dy, life: 5 }
  g.orbs.push(o)
  return o
}

test('四关分布四种小妖，读提示时安全，行动后先预警再出弹', () => {
  for (const [stage, n] of [10, 12, 14, 8].entries()) {
    const g = room(stage)
    assert.equal(g.enemies.length, n)
    assert.equal(new Set(g.enemies.map(e => e.kind)).size, 4)
    assert.ok(g.enemies.every(e => Math.hypot(e.x-g.p.x, e.y-g.p.y+45) > 150))
    run(g, 8)
    assert.equal(g.p.hp, HEARTS)
    assert.equal(g.orbs.length, 0)
    run(g, .12, {y:-1})
    let warning
    for (let i=0;i<35 && !g.orbs.length;i++) {
      run(g,.1)
      warning ||= g.enemies.some(e => e.charge > 0)
    }
    assert.ok(warning && g.orbs.length, '先蓄力再攻击')
    g.act('time')
    const frozen = () => [...g.enemies,...g.orbs].map(o => [o.x,o.y,o.dx,o.dy,o.life,o.flash,o.charge,o.arrival,o.angle,o.hp])
    const snapshot = frozen()
    run(g, .6, {x:1})
    assert.deepEqual(frozen(),snapshot)
  }
})

test('擦弹等到安全错身再加八点灵力，同一颗弹只计一次', () => {
  const g = range()
  const initial = g.energy
  const o = orb(g)
  assert.equal(run(g,.15).filter(e => e.type === 'graze').length, 0)
  const events = run(g,.18)
  assert.equal(events.filter(e => e.type === 'graze').length, 1)
  assert.equal(g.grazes, 1)
  assert.equal(g.p.hp, HEARTS)
  assert.ok(Math.abs(g.energy - (initial + 8 + g.time*6)) < 1e-6)
  o.dy = -o.dy
  run(g,.36)
  assert.equal(g.grazes, 1)
  assert.ok(Math.abs(g.energy - (initial + 8 + g.time*6)) < 1e-6)
})

test('书库的书柜挡掉飞来的敌弹，随柜子移动的掩护不产生擦弹', () => {
  const g = room(1)
  const incoming = {x:768,y:405,dx:0,dy:300,life:4}
  const free = {...incoming,x:1010}
  g.orbs.push(incoming,free)
  const events = run(g,.8)
  assert.deepEqual(g.orbs,[free])
  assert.ok(events.some(e => e.type==='block'))
  assert.equal(g.grazes,0)
  g.crates[1].y = 362
  g.orbs.push({...incoming,y:405})
  run(g,.8)
  assert.equal(g.orbs.length,2)
})

test('正中、擦身过远、受击保护或贴着静止弹站立均不送能量', () => {
  for (const side of [0, 25, 72, 320]) {
    const g = range()
    orb(g, side)
    assert.ok(!run(g,.41).some(e => e.type === 'graze'))
    assert.equal(g.p.hp, HEARTS - (side <= 25 ? 1 : 0))
  }
  const g = range()
  g.p.immune = .8
  orb(g)
  run(g,.42)
  assert.equal(g.grazes, 0)
  g.act('time')
  orb(g, 46, 0)
  run(g,.7)
  assert.equal(g.grazes, 0)
})

test('停时能主动贴弹走过，绕回来不重复计算，擦弹帮助上弦', () => {
  const g = range()
  const o = orb(g, 50, -90)
  g.act('time')
  const first = o.y
  const events = run(g,.5,{y:-1})
  assert.equal(o.y, first)
  assert.equal(events.filter(e => e.type === 'graze').length, 1)
  run(g,.5,{y:1})
  assert.equal(g.grazes, 1)
  g.act('time')
  g.cooldown = 2
  orb(g, -42)
  run(g,.38)
  assert.ok(g.cooldown < 1.3)
  assert.equal(g.grazes, 2)
})

test('安全擦过六次回一格，受击打断连续计数，灵力上限一百', () => {
  const g = range()
  g.p.hp = 2
  for (let i=0;i<6;i++) {
    orb(g)
    run(g,.36)
    assert.equal(g.p.hp, i < 5 ? 2 : 3)
  }
  assert.equal(g.energy, 100)
  orb(g)
  run(g,.36)
  assert.equal(g.streak, 1)
  orb(g,0)
  run(g,.36)
  assert.equal(g.streak, 0)
  assert.equal(g.grazes, 7)
})

test('从入口朝前实际击杀，金符先离开妖怪再追到移动中的咲夜，到账一次', () => {
  const g = room()
  g.act('shot')
  const afterShot = g.energy
  let events = []
  for(let i=0;i<65 && !g.runes?.length;i++) events.push(...run(g, 1/90))
  assert.ok(events.some(e => e.type === 'break'))
  assert.equal(g.runes.length, 1)
  assert.equal(g.seals, 0)
  assert.equal(g.energy, afterShot)
  const start = { ...g.runes[0] }
  assert.ok(start.y < g.p.y - 200)
  run(g,.15,{x:-1})
  assert.notDeepEqual(g.runes[0], start)
  g.paused = true
  const snapshot = { ...g.runes[0] }
  run(g,.55)
  assert.deepEqual(g.runes[0], snapshot)
  g.paused = false
  g.act('time')
  events = run(g,.9,{y:-1})
  const picked = events.filter(e=>e.type==='absorb')
  assert.equal(picked.length, 1)
  assert.ok(Math.abs(picked[0].x - g.p.x) <= 1)
  assert.equal(g.runes.length, 0)
  assert.equal(g.seals, 1)
  assert.equal(picked[0].gain,16)
  const afterPickup = g.energy
  const time = g.time
  assert.ok(afterPickup >= afterShot+16 && afterPickup < afterShot+17)
  assert.ok(!run(g,.75).some(e=>e.type==='absorb'))
  assert.ok(Math.abs(g.energy-afterPickup-(g.time-time)*6)<1e-6)
})

test('飞镖消耗灵力，空槽仍可反击，停时悬镖不锁死解谜', () => {
  const g = range()
  const first = g.energy
  assert.equal(first,60)
  g.act('shot')
  assert.equal(g.energy, first-3)
  run(g,.35)
  g.energy = 0
  g.act('shot')
  assert.equal(g.energy, 0)
  assert.ok(g.shotDelay > .3)
  run(g,1.5)
  assert.ok(g.energy > 0)
  const bells = room(3)
  bells.energy = 0
  bells.act('time')
  run(bells,1.21,{y:-1})
  run(bells,.08,{x:-1})
  bells.act('shot')
  run(bells,.26,{x:1})
  bells.act('shot')
  bells.act('time')
  run(bells,.45)
  assert.ok(bells.boss)
  assert.equal(bells.enemies.length,0)
})

test('低灵力时有符文在飞，自动恢复等归身后再开始', () => {
  const g = room()
  g.enemies = [g.enemies[0]]
  g.energy = 7
  g.act('shot')
  run(g,.75)
  assert.equal(g.runes.length,1)
  assert.equal(g.energy,4)
  const events = run(g,.4)
  assert.equal(g.energy,20)
  assert.equal(events.filter(e=>e.type==='absorb').length,1)
  run(g,1.4)
  assert.ok(g.energy>26 && g.energy<29)
  run(g,13)
  assert.equal(g.energy,100)
})

test('风雷鬼的落雷先预告再落下。停时可横向穿过，边缘结算一次，护盾清掉落雷',()=>{
  const g = room(3,{awakened:true})
  run(g,4.6)
  assert.ok(g.lightning?.left > 1)
  const freeze = g.lightning.left
  const locked = g.lightning.lanes.slice()
  g.act('time')
  run(g,.16,{x:-1})
  assert.equal(g.lightning.left,freeze)
  assert.deepEqual(g.lightning.lanes,locked)
  g.act('time')
  g.orbs = []
  g.p.immune = 0
  const hp=g.p.hp
  const v=g.grazes
  const e=run(g,1.43)
  assert.equal(e.filter(q=>q.type==='thunder').length,1)
  assert.equal(g.p.hp,hp)
  assert.equal(g.grazes,v+1)
  run(g,.4)
  assert.equal(g.lightning,null)
  run(g,2.6)
  assert.ok(g.lightning)
  g.strike(g.boss,{x:0,y:0,damage:10})
  assert.equal(g.lightning,null)
})

test('正中雷带只扣一格，提前滑铲不能提前清掉落雷',()=>{
  const g = room(3,{awakened:true})
  run(g,4.6)
  g.orbs = []
  g.p.immune = 0
  const hp=g.p.hp
  const v=g.grazes
  g.act('slide', {x:0,y:-1})
  run(g,1.52)
  assert.equal(g.p.hp,hp-1)
  assert.equal(g.grazes,v)
})

test('符文带来成长，续玩和重试保留归身记录，不刷已击杀的怪', () => {
  const g = room(0,{seals:3,energy:68,grazes:7})
  g.p.hp = 2
  g.act('shot')
  const ev = run(g,1.2)
  assert.ok(ev.some(e=>e.type==='rank'))
  assert.equal(g.level,2)
  assert.equal(g.seals,4)
  assert.equal(g.p.hp,3)
  const h = new Game(g.save())
  assert.equal(h.seals,4)
  assert.equal(h.grazes,7)
  assert.equal(h.energy,g.energy)
  assert.equal(h.enemies.length,9)
  h.retry()
  assert.equal(h.enemies.length,9)
  assert.equal(h.seals,4)
  assert.equal(h.runes.length,0)
})

test('四关清到一半才增援，重载也不会提前刷出或重复补员',()=>{
  for(let stage=0; stage<4; stage++){
    const g=room(stage)
    const n=g.enemies.length
    const defeat = e=>g.strike(e,{ x:e.x, y:e.y, damage:5 })
    for(const e of g.enemies.slice(0,n/2-1)) defeat(e)
    assert.equal(g.enemies.length,n/2+1)
    assert.ok(!run(g,.9).some(e=>e.type==='wave'))
    assert.equal(new Game(g.save()).enemies.length,n/2+1)
    defeat(g.enemies[0])
    assert.equal(g.enemies.filter(e=>e.arrival>0).length,4)
    const events = run(g,1.6)
    assert.equal(events.filter(e=>e.type==='wave').length,1)
    assert.equal(g.enemies.length,n/2+4)
    const h=new Game(g.save())
    assert.deepEqual(h.enemies.map(e=>e.id),g.enemies.map(e=>e.id))
    for(const e of h.enemies)h.strike(e,{ x:e.x,y:e.y,damage:5 })
    assert.ok(!run(h,1.1).some(e=>e.type==='wave'))
    assert.equal(h.seals,n+4)
    assert.equal(new Game(h.save()).enemies.length,0)
  }
})

test('风雷鬼最后的金符在解谜结束后仍追身，已结算的符文不会重复到账',()=>{
  const g=room(3,{awakened:true,energy:12})
  g.boss.hp=1
  g.boss.recover=3
  g.act('shot')
  run(g,.62)
  assert.ok(g.solved && g.runes.length===1 && !g.boss)
  assert.equal(g.seals,0)
  const events=run(g,.9,{y:-1})
  assert.equal(events.filter(e=>e.type==='absorb')[0].gain,40)
  assert.equal(g.seals,1)
  assert.equal(g.energy,49)
  const h=new Game(g.save())
  assert.ok(h.solved && !h.boss && !h.runes.length)
  assert.equal(h.seals,1)
})

test('纸鹤和提灯的预警角度对应真实弹道，阴阳玉正好八向，青鬼火单发',()=>{
  const g=room()
  const seen=new Set()
  for(const e of g.enemies){
    if(seen.has(e.kind)) continue
    seen.add(e.kind)
    g.enemies=[e]
    g.orbs=[]
    g.engaged=true
    g.nextAttack=.02
    run(g,.2)
    const angle=e.angle
    assert.ok(e.charge>0)
    run(g,.57,{x:-1})
    assert.equal(g.orbs.length,({crane:2,lantern:3,flame:1,yin:8})[e.kind])
    const offsets = g.orbs.map(o=>Math.atan2(o.dy,o.dx)-angle)
    if (e.kind!=='yin') assert.ok(Math.abs(offsets.reduce((n,x)=>n+Math.sin(x),0))<1e-6)
    else assert.ok(offsets.every((v,i)=>!i || Math.abs(Math.cos(v-offsets[i-1])-Math.SQRT1_2)<1e-6))
  }
  assert.equal(seen.size,4)
})
