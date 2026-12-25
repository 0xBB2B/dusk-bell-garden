const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../src/game.js')

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' 和 '+b+' 应相同')
const advance=(g,seconds,input={})=>{
  for(let i=0;i<Math.round(seconds*100);i++)g.step(.01,input)
  return g.drain()
}
function arena(){
  const g=new Game()
  g.enemies=[]
  g.p.x=680
  g.p.y=553
  g.drain()
  return g
}

test('一次只扣三点，中心刀即刻出手，两侧错开出现，连发的前后位置有变化',()=>{
  const g=arena()
  const offsets=new Set()
  const order=new Set()
  const heights=new Set()
  for(let i=0;i<7;i++){
    g.act('shot',{x:1,y:0})
    const batch=g.shots.slice(-3)
    assert.equal(batch.length,3)
    const [s,a,b]=batch
    assert.equal(s.delay,0)
    assert.equal(s.y,500)
    assert.equal(s.dx,1)
    assert.equal(s.dy,0)
    assert.ok(a.delay>0 && b.delay>a.delay+.015 && b.delay<.12)
    assert.ok((a.y-500)*(b.y-500)<0)
    order.add(Math.sign(a.y-500))
    heights.add(Math.abs(a.y-500))
    assert.equal(g.energy,60-3*(i+1))
    advance(g,.15)
    assert.ok(s.x>a.x+20 && a.x>b.x+15)
    offsets.add(Math.round(s.x-a.x))
    advance(g,.15)
  }
  assert.equal(order.size,2)
  assert.ok(offsets.size>2 && heights.size>1)
})

test('任意角度出刀与走位独立，每把刀沿初始向量直飞，暂停和停时均不会改变轨迹',()=>{
  for (const [x,y] of [[0,1],[-1,0],[0,-1],[1,0],[3,-4],[-4,3],[-7,-2]]) {
    const g=arena()
    g.step(.01,{x:1,aim:{x,y},fire:true})
    const d=Math.hypot(x,y)
    assert.equal(g.shots.length,3)
    const [s,a,b]=g.shots
    near(s.dx,x/d)
    near(s.dy,y/d)
    assert.ok(g.p.x>680)
    const cross=o=>s.dx*o.dy-s.dy*o.dx
    assert.ok(cross(a)*cross(b)<0)
    for(const o of [a,b]){
      near(Math.hypot(o.dx,o.dy),1)
      assert.ok((s.dx*o.dx+s.dy*o.dy)>.987 && Math.abs(cross(o))>.03)
    }
    const before=g.shots.map(o=>({...o}))
    advance(g,.03,{x:-1,aim:{x:-x,y:-y}})
    g.act('time')
    const stopped=structuredClone(g.shots)
    advance(g,.15,{x:-1,aim:{x:-x,y:-y}})
    assert.deepEqual(g.shots,stopped)
    g.act('time')
    advance(g,.15,{x:-1,aim:{x:-x,y:-y}})
    assert.equal(g.shots.length,3)
    g.shots.forEach((o,i)=>{
      const old=before[i]
      near(o.dx,old.dx)
      near(o.dy,old.dy)
      near((o.x-old.x)*o.dy-(o.y-old.y)*o.dx,0)
    })
  }
})

test('三把刀可以分别击中三只小妖，身后和扇形外的目标不会中刀',()=>{
  const g=arena()
  const targets=[0,-61,61,166,0]
  g.enemies=targets.map((v,i)=>({
    ...new Game().enemies[0],id:i,x:i===4 ? 320 : 1180,homeX:i===4 ? 320 : 1180,
    y:500+v,homeY:500+v,phase:-1.01,charge:2,hp:1
  }))
  g.reinforced=true
  g.act('shot',{x:1,y:0})
  const events=advance(g,.65)
  assert.equal(events.filter(e=>e.type==='break').length,3)
  assert.deepEqual(g.enemies.map(e=>e.id),[3,4])
  assert.equal(g.runes.length,3)
  advance(g,.86)
  assert.equal(g.seals,3)
})

test('同一轮三刀不会对同一个首领叠加伤害，下一轮可继续伤害，普通连射不能破盾',()=>{
  const g=new Game({v:1,stage:3,awakened:true})
  g.boss.x=g.p.x+135
  g.boss.y=g.p.y-53
  g.boss.recover=5
  g.act('shot',{x:1,y:0})
  advance(g,.31)
  assert.equal(g.boss.hp,17)
  g.act('shot',{x:1,y:0})
  advance(g,.31)
  assert.equal(g.boss.hp,16)
  g.boss.hp=10
  advance(g,1,{fire:true})
  assert.equal(g.boss.hp,9)
  assert.equal(g.boss.shield,true)
})

test('任意角度停时每次只悬一枚，斜向指准左右铜铃仍可让两铃同步',()=>{
  const g=new Game({v:1,stage:3})
  const { bells } = require('../src/world.js')
  g.p.x=755
  g.p.y=654
  g.act('time')
  for (const b of bells) {
    g.act('shot',{x:b.x-g.p.x,y:b.y-g.p.y+53})
    advance(g,.27)
  }
  assert.equal(g.heldCount,2)
  near(g.energy,60+g.time*6)
  assert.deepEqual(g.markedBells,[true,true])
  g.act('time')
  const ticks=[]
  for(let i=0;i<50;i++){
    for(const e of advance(g,.01))if(e.type==='bell')ticks.push(i)
  }
  assert.ok(g.boss)
  assert.equal(ticks.length,2)
  assert.equal(ticks[0],ticks[1])
})

test('空灵力可低速投出三刀，归身累计升级后连发间隔缩短',()=>{
  let last=1
  for(const seals of [0,4,10,20]){
    const g=new Game({v:1,stage:0,seals})
    g.enemies=[]
    g.act('shot')
    assert.equal(g.shots.length,3)
    assert.ok(g.shotDelay<last && g.shotDelay>=.19)
    last=g.shotDelay
    advance(g,.3)
    g.energy=0
    g.act('shot')
    assert.ok(g.shotDelay>.3)
    assert.equal(g.energy,0)
    assert.equal(g.shots.length,6)
  }
})
