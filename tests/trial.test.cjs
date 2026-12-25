const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../src/game.js')
const { guidance } = require('../src/ui.js')
const trial = () => new Game(null,true)

function run(g, seconds, input={}) {
  for (let i=0;i<Math.round(seconds*60);i++) g.step(1/60,input)
  return g.drain()
}
function lastEnemy(g) {
  for (const e of g.enemies) g.strike(e,{ x:e.x, y:e.y, damage:5 })
}

test('百鬼夜行独立于冒险，五轮共百只，所有符文归身后才进入强化或结算', () => {
  const g = trial()
  assert.equal(g.wave,1)
  assert.equal(g.ringing,false)
  assert.equal(g.save(),null)
  let total = 0
  for (const size of [16,18,20,22,24]) {
    assert.equal(g.enemies.length,size)
    assert.equal(g.state,'play')
    assert.match(guidance(g).goal,/剩余/)
    assert.equal(g.boss,null)
    assert.ok(g.enemies.every(e=>Math.hypot(e.x-g.p.x,e.y-g.p.y+45)>158))
    assert.equal(new Set(g.enemies.map(e=>e.id)).size,size)
    total += size
    lastEnemy(g)
    assert.equal(g.enemies.length,0)
    assert.equal(g.runes.length,size)
    assert.equal(g.state,'play')
    const events = run(g,1.2)
    assert.equal(g.seals,total)
    assert.equal(g.runes.length,0)
    if (total===100) {
      assert.equal(g.state,'won')
      assert.equal(events.filter(e=>e.type==='won').length,1)
    } else {
      assert.equal(g.state,'choose')
      assert.equal(g.choices.length,2)
      const t = g.time
      run(g,1)
      assert.equal(g.time,t)
      g.choose(-1)
      assert.equal(g.state,'choose')
      g.choose(0)
      assert.equal(g.perks.length,g.wave-1)
    }
  }
  assert.equal(total,100)
  assert.equal(g.save(),null)
  assert.equal(new Game().save().stage,0)
})

test('战斗中无法提前挑符，选轻身后滑铲消耗下降，重试保留上轮成长', () => {
  const g = trial()
  assert.equal(g.slideCost,24)
  g.choose(1)
  assert.equal(g.wave,1)
  lastEnemy(g)
  run(g,1)
  g.choose(1)
  assert.equal(g.slideCost,16)
  g.act('slide')
  assert.equal(g.energy,84)
  run(g,.35)
  g.turn({x:0,y:-1})
  run(g,2.2,{fire:true})
  assert.ok(g.seals>16)
  g.retry()
  assert.equal(g.wave,2)
  assert.equal(g.state,'play')
  assert.equal(g.enemies.length,18)
  assert.equal(g.seals,16)
  assert.equal(g.slideCost,16)
  assert.equal(g.energy,100)
})

test('夜行强化可缩短滑铲间隔，冷却和免伤分别计时，冒险规则独立',()=>{
  for(const choice of [0,1]) {
    const g = trial()
    assert.ok(g.enemies.length>=16)
    for(let i=0;i<4;i++){
      lastEnemy(g)
      run(g,1)
      g.choose(choice)
    }
    g.act('shot')
    assert.equal(g.shots[0].damage,choice ? 1 : 2)
    assert.equal(g.slideDelay,0)
    assert.equal(g.energy,choice ? 100 : 97)
    assert.equal(g.shotDelay,choice ? .19 : .225)
    g.p.hp = 2
    g.cooldown = 5
    for(let i=0;i<3;i++)g.graze(g.p)
    assert.equal(g.p.hp,choice ? 3 : 2)
    assert.ok(g.cooldown < (choice ? 4 : 2))
    g.act('slide',{x:1,y:0})
    assert.equal(g.p.immune,choice ? .46 : .64)
    assert.equal(g.slideDelay,choice ? .85 : .7)
    assert.equal(g.slideDelay,g.slideCooldown)
    run(g,.65)
    assert.equal(g.slideGuard,false)
    assert.equal(g.canSlide,false)
    run(g,.08)
    assert.equal(g.canSlide,choice===0)
  }
  const old = new Game({v:1,stage:3,awakened:true})
  assert.equal(old.wave,0)
  assert.equal(old.slideCost,24)
  assert.equal(old.slideCooldown,.85)
  assert.ok(old.boss)
})

test('夜行弹幕预警在先，不会走进钟楼门，击倒可按本轮起点重来',()=>{
  const g = trial()
  assert.equal(g.wave,1)
  run(g, .25)
  assert.equal(g.orbs.length,0)
  run(g, .2, {x:1})
  const warnings = run(g,2)
  assert.ok(g.orbs.length)
  assert.ok(warnings.some(e=>e.type==='salvo'))
  g.act('time')
  run(g,1.4,{y:-1})
  g.act('time')
  assert.ok(g.cooldown>=4)
  assert.ok(!g.exitDelay && !g.boss)
  run(g,70)
  assert.equal(g.state,'dead')
  g.retry()
  assert.equal(g.deaths,1)
  assert.equal(g.wave,1)
  assert.equal(g.p.hp,4)
})

test('百鬼夜行用方向、飞刀、滑铲和停时清空五轮，不能跳过送回的一百枚金符',()=>{
  const g = trial()
  assert.equal(g.wave,1)
  let thunder = 0, slides = 0
  for(let i=0;i<60*150 && g.state!=='won';i++){
    if(g.state==='choose') {
      g.choose([1,1,0,0][g.wave-1])
      continue
    }
    if(g.state==='dead') {
      if (g.deaths>2) break
      g.retry()
      continue
    }
    const input = {}
    if(g.enemies.length && g.age>.7){
      const targets = g.enemies.slice().sort((a,b)=>Math.abs(a.x-g.p.x)-Math.abs(b.x-g.p.x))
      const dx = targets[0].x-g.p.x
      if(!g.frost && !g.cooldown && g.enemies.length>=3 && g.orbs.length>=3) g.act('time')
      if(g.frost && (g.heldCount>=5 || g.frost<1.4 || g.heldCount>=g.enemies.length)) g.act('time')
      if(!g.frost && g.canSlide && Math.abs(dx)>232) g.act('slide',{x:Math.sign(dx),y:0})
      else if(Math.abs(dx)>27) input.x=Math.sign(dx)
      else {
        g.turn({x:0,y:-1})
        input.fire=true
      }
    }
    g.step(1/60,input)
    const events=g.drain()
    thunder += events.filter(e=>e.type==='thunder').length
    slides += events.filter(e=>e.type==='slide').length
  }
  assert.equal(g.state,'won')
  assert.equal(g.seals,100)
  assert.ok(thunder>0 && slides>0)
})
