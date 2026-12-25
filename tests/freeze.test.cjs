const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Game, FREEZE } = require('../src/game.js')
const { guidance } = require('../src/ui.js')
const { bells } = require('../src/world.js')

function advance(g, seconds, input = {}, fps = 60) {
  for (let i=0; i<Math.round(seconds*fps); i++) g.step(1/fps,input)
  return g.drain()
}
function room(stage=0,extra={}) {
  const g = new Game({v:1,stage,...extra})
  g.enemies = []
  g.drain()
  return g
}
const aim = (g,target) => ({x:target.x-g.p.x,y:target.y-g.p.y+53})
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-6,actual+' ≈ '+expected)

test('零灵力开始，按住攻击可持续投到停时结束，单刀不耗能且自动放行',()=>{
  for (const fps of [30,60,90,120,144]) {
    const g=room(0,{energy:0})
    g.act('time')
    const events=advance(g,FREEZE-.2,{fire:true},fps)
    const knives=[...g.shots]
    assert.ok(g.heldCount>=24)
    assert.equal(events.filter(e=>e.type==='throw' && !e.fan).length,knives.length)
    assert.ok(knives.every(s=>s.held && s.dx===0 && s.dy===-1 && s.y>0))
    near(g.energy,g.time*6)
    assert.equal(g.burstIndex,0)
    const release=advance(g,.24,{},fps)
    assert.equal(release.filter(e=>e.type==='release').length,1)
    assert.equal(g.heldCount,0)
    assert.ok(knives.every(s=>!s.held && s.flown>0))
    advance(g,.9,{},fps)
    assert.equal(g.shots.length,0)
  }
})

test('持续按住六秒按 0.23 秒的间隔出刀，不因帧率变化少投或延后解冻',()=>{
  for(const fps of [24,30,45,60,75,90,100,120,144,165,240]){
    const g=room()
    g.act('time')
    const events=advance(g,FREEZE,{fire:true},fps)
    assert.equal(events.filter(e=>e.type==='throw').length,Math.ceil(FREEZE/.23),fps+' fps')
    assert.equal(events.filter(e=>e.type==='release').length,1)
    assert.equal(g.frost,0)
    assert.equal(g.heldCount,0)
  }
})

test('朝墙角长按，悬刀分开可见，命中判定保持在原瞄准线上',()=>{
  for(const [x,y] of [[1350,315],[429,866],[768,993]]){
    for(const dir of [{x:1,y:.4},{x:-1,y:1},{x:0,y:1}]){
      const g=room()
      Object.assign(g.p,{x,y})
      g.act('time')
      advance(g,5.9,{fire:true,aim:dir})
      const spots=new Set()
      for(const s of g.shots){
        const px=s.x-s.dy*s.offset, py=s.y+s.dx*s.offset
        assert.ok(px>=28 && px<=1508 && py>=28 && py<=996)
        spots.add(Math.round(px)+','+Math.round(py))
        near((s.x-x)*s.dy-(s.y-y+53)*s.dx,0)
      }
      assert.equal(spots.size,g.heldCount)
    }
  }
})

test('神社出口贴着画面顶端时，朝外连投仍可看见悬刀',()=>{
  const g=room(2,{cleared:true})
  Object.assign(g.p,{x:690,y:34})
  g.act('time')
  advance(g,5.9,{fire:true,aim:{x:1,y:0}})
  assert.ok(g.heldCount>20)
  assert.ok(g.shots.every(s=>s.y+s.offset>=28))
})

test('停时换向与普通三刀互不影响，暂停冻结刀数、位置、灵力和倒计时',()=>{
  const g=room()
  g.act('shot',{x:1,y:0})
  g.act('time')
  advance(g,2,{fire:true,aim:{x:-1,y:0}})
  const left=g.heldCount
  assert.ok(left>5)
  const snapshot=()=>structuredClone([g.shots,g.energy,g.frost,g.shotDelay])
  const before=snapshot()
  g.paused=true
  advance(g,8,{fire:true})
  assert.deepEqual(snapshot(),before)
  g.paused=false
  advance(g,2,{fire:true,aim:{x:0,y:-1}})
  assert.equal(g.shots.filter(s=>s.held && s.dx===-1).length,left)
  assert.ok(g.shots.filter(s=>s.held && s.dy===-1).length>5)
  assert.equal(g.shots.filter(s=>!s.held).length,3)
  const arrows=g.shots.map(s=>[s.x,s.y,s.dx,s.dy])
  g.act('time')
  assert.equal(g.heldCount,0)
  assert.deepEqual(g.shots.map(s=>[s.x,s.y,s.dx,s.dy]),arrows)
  advance(g,1)
  g.act('shot')
  assert.equal(g.shots.length,3)
  assert.equal(g.burstIndex,2)
})

test('向空处、同一只铃连投都不封顶，只有两只铃各命中才召唤首领',()=>{
  for (const pair of [false,true]) {
    const g=room(3)
    g.p.y=502
    g.act('time')
    advance(g,1.6,{fire:true,aim:{x:0,y:-1}})
    const misses=g.heldCount
    assert.ok(misses>5)
    assert.deepEqual(g.markedBells,[false,false])
    advance(g,1.6,{fire:true,aim:aim(g,bells[0])})
    assert.ok(g.heldCount>misses+5)
    assert.deepEqual(g.markedBells,[true,false])
    if(pair)advance(g,1.6,{fire:true,aim:aim(g,bells[1])})
    assert.deepEqual(g.markedBells,[true,pair])
    g.act('time')
    const events=advance(g,1)
    assert.equal(!!g.boss,pair)
    assert.equal(events.filter(e=>e.type==='awaken').length,Number(pair))
    assert.equal(events.filter(e=>e.type==='bell').length,pair ? 2 : 1)
  }
})

test('停时投偏五把后仍可补刀，破盾只看本次对准并实际命中的刀',()=>{
  const g=room(3,{awakened:true})
  Object.assign(g.boss,{shield:true,hp:9,y:420})
  g.act('time')
  for(let i=0;i<5;i++){
    g.act('shot',{x:1,y:0})
    advance(g,.25)
  }
  assert.match(guidance(g).goal,/0 *\/ *3/)
  for(let i=0;i<4;i++){
    g.act('shot',aim(g,g.boss))
    advance(g,.25)
  }
  assert.equal(g.heldCount,9)
  assert.equal(g.linedShots,4)
  assert.match(guidance(g).goal,/解除停时/)
  g.act('time')
  const events=advance(g,.48)
  assert.equal(events.filter(e=>e.type==='shatter').length,1)
  assert.equal(g.boss.hp,5)
})

test('MP 会越过普通与轻身的滑铲费用，静止、移动和停时连投都能回满',()=>{
  for(const light of [true,false]){
    const g=room(0,{energy:0})
    if(light)g.perks.push('light')
    advance(g,5)
    near(g.energy,30)
    assert.ok(g.canSlide)
    advance(g,7,{x:-1})
    near(g.energy,72)
    g.act('time')
    advance(g,5,{fire:true,aim:{x:1,y:0}})
    assert.equal(g.energy,100)
    assert.ok(g.heldCount>20)
    g.act('time')
    advance(g,5)
    assert.equal(g.energy,100)
  }
})

test('消耗后等待 0.68 秒再回复，停时内延续等待，满值不溢出',()=>{
  for(const action of ['slide','shot']){
    const g=room(0,{energy:100})
    g.act(action)
    const spent=action==='slide'?24:3
    advance(g,.4)
    g.act('time')
    advance(g,.2,{fire:true})
    assert.equal(g.energy,100-spent)
    advance(g,.4,{fire:true})
    near(g.energy,100-spent+.32*6)
    advance(g,4.5,{fire:true})
    assert.equal(g.energy,100)
    assert.equal(g.refill(8),0)
  }
})
