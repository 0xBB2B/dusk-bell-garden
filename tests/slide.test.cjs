const test = require('node:test')
const assert = require('node:assert/strict')
const { Game, HEARTS } = require('../src/game.js')
const { command } = require('../src/ui.js')
const { canWalk } = require('../src/world.js')

const room = (stage=0, params={}) => new Game({v:1, stage, ...params})
const range = () => {
  const g = room()
  g.enemies = []
  g.drain()
  return g
}
function run(g, seconds, input={}) {
  for(let i=0;i<Math.round(seconds*100);i++) g.step(.01,input)
  return g.drain()
}
function trap(g, distance, side=0) {
  const shot = {x:g.p.x+side,y:g.p.y-45-distance,dx:0,dy:0,life:5}
  g.orbs.push(shot)
  return shot
}

test('K 触发滑铲，60 点扣至 36 点，起步快、收脚慢，冷却期间不重复扣费',()=>{
  const g=range()
  assert.equal(command('KeyK'),'slide')
  assert.equal(g.slideCost,24)
  assert.ok(g.canSlide)
  const start=g.p.y
  g.act(command('KeyK'))
  assert.equal(g.energy,36)
  assert.equal(g.motion.kind,'slide')
  assert.ok(!g.canSlide)
  g.act('slide')
  g.act('shot')
  assert.equal(g.shots.length,0)
  const events = run(g,.16,{x:1})
  assert.equal(events.filter(e=>e.type==='slide').length,1)
  assert.ok(start-g.p.y>120 && start-g.p.y<240)
  run(g,.17)
  assert.equal(g.p.y,start-240)
  assert.equal(g.motion,null)
  assert.equal(g.p.dir,'up')
  assert.ok(g.p.immune>0 && g.p.immune<.15)
  g.act('slide')
  assert.equal(g.energy,36)
  run(g,.53)
  assert.ok(g.canSlide)
  const recovered=g.energy
  assert.ok(Math.abs(recovered-36-(g.time-.68)*6)<1e-6)
  g.act('slide')
  assert.equal(g.energy,recovered-24)
})

test('斜向滑铲按输入走固定距离，路点取消，移动完毕可以立即投刀',()=>{
  const g=room(3,{awakened:true})
  g.p.y=676
  g.tap(600,645)
  const {x,y}=g.p
  g.act('slide',{x:-1,y:-1})
  assert.equal(g.path.length,0)
  run(g,.33,{x:1,fire:true})
  assert.ok(g.p.x<x-160 && g.p.y<y-160)
  assert.ok(Math.abs(Math.hypot(g.p.x-x,g.p.y-y)-240)<4)
  assert.ok(g.shots.length)
  assert.equal(g.energy,33)
})

test('左右 Shift 与旧冲刺指令都不移动角色、扣费或给予免伤',()=>{
  const g=range()
  const p={...g.p}
  for(const code of ['ShiftLeft','ShiftRight']) assert.equal(command(code),'')
  g.act('dash',{x:1,y:0})
  assert.deepEqual(run(g,.2),[])
  assert.equal(g.motion,null)
  assert.deepEqual(g.p,p)
  assert.ok(Math.abs(g.energy-60-g.time*6)<1e-6)
})

test('滑铲正中敌人、弹心或雷带免伤且保留弹幕，贴着另一颗弹滑过只奖励一次',()=>{
  const g=range()
  const direct=trap(g,106)
  const close=trap(g,176,42)
  const enemy = { ...room().enemies[0], y:g.p.y-215,homeY:g.p.y-215,hp:2 }
  g.enemies.push(enemy)
  g.lightning={left:.19,lanes:[g.p.x]}
  g.act('slide')
  const events=run(g,.25)
  assert.equal(g.motion.kind,'slide')
  assert.equal(g.energy,44)
  assert.equal(g.p.hp,HEARTS)
  assert.equal(g.grazes,1)
  assert.equal(enemy.hp,2)
  assert.deepEqual(g.orbs,[direct,close])
  assert.ok(events.some(e=>e.type==='thunder'))
  assert.ok(!events.some(e=>['hit','hurt','break'].includes(e.type)))
  const rewards=events.filter(e=>e.type==='graze')
  assert.equal(rewards.length,1)
  assert.deepEqual([rewards[0].x,rewards[0].y,rewards[0].gain],[close.x,close.y,8])
  run(g,.09)
  g.enemies=[]
  g.lightning={left:.07,lanes:[g.p.x]}
  run(g,.14)
  assert.equal(g.p.hp,HEARTS)
  trap(g,0)
  run(g,.03)
  assert.equal(g.p.hp,HEARTS-1)
  assert.equal(g.grazes,1)
})

test('滑铲与移动的弹错身时才回能，退出后从原路擦回来不重算',()=>{
  for(const fps of [30,60,120]) {
    const g=range()
    const o=trap(g,145,49)
    o.dy=210
    g.cooldown=2
    g.act('slide')
    for(let i=0;i<fps/10;i++)g.step(1/fps)
    assert.equal(g.energy,36)
    for(let i=0;i<fps/6;i++)g.step(1/fps)
    assert.equal(g.motion.kind,'slide')
    assert.equal(g.grazes,1)
    assert.equal(g.energy,44)
    assert.ok(Math.abs(g.cooldown-(2-g.time-.45))<1e-6)
    o.dy=-210
    run(g,.6,{y:1})
    assert.equal(g.grazes,1)
    assert.ok(Math.abs(g.energy-44-(g.time-.68)*6)<1e-6)
  }
})

test('高速滑铲按整段轨迹区分弹心与擦弹边缘，帧率不改变结果',()=>{
  for(const fps of [30,60,90,100,120,144]) {
    const g=range()
    const direct=trap(g,52,25.9)
    const edge=trap(g,52,67.95)
    const start=trap(g,0,-26)
    const inner=trap(g,52,-26)
    const outer=trap(g,52,-68)
    const miss=trap(g,52,68.1)
    inner.dy=outer.dy=210
    g.act('slide')
    for(let i=0;i<fps/4;i++)g.step(1/fps)
    const hits=g.drain().filter(e=>e.type==='graze').map(e=>e.x).sort((a,b)=>a-b)
    assert.deepEqual(hits,[outer.x,edge.x],fps+' fps')
    assert.equal(g.p.hp,HEARTS)
    assert.equal(g.energy,52)
    assert.deepEqual(g.orbs,[direct,edge,start,inner,outer,miss])
  }
})

test('斜向滑铲恰好贴着内圈算正中，恰好贴着外圈算擦过',()=>{
  for(const angle of [-2.48,-1.91,-1.23,-.66]) {
    const g=range()
    const x=Math.cos(angle), y=Math.sin(angle)
    for(const side of [26,68]) {
      g.orbs.push({x:g.p.x+x*52-y*side,y:g.p.y-45+y*52+x*side,dx:-x*210,dy:-y*210,life:5})
    }
    g.act('slide',{x,y})
    const rewards=run(g,.2).filter(e=>e.type==='graze')
    assert.equal(rewards.length,1)
    const offset=(rewards[0].y-g.p.y+45)*x-(rewards[0].x-g.p.x)*y
    assert.ok(Math.abs(offset-68)<1e-6)
    assert.equal(g.p.hp,HEARTS)
  }
})

test('滑铲连擦沿用回血、上弦和灵力上限，穿过弹心、擦圈以外都不算',()=>{
  const g=range()
  g.p.hp=2
  g.energy=100
  g.cooldown=4
  g.perks.push('tea','wind')
  for(const [d,side] of [[70,0],[75,42],[112,-52],[165,35],[181,-51],[120,69]])trap(g,d,side)
  g.act('slide')
  const rewards=run(g,.28).filter(e=>e.type==='graze')
  assert.equal(g.p.hp,3)
  assert.equal(g.cooldown,0)
  assert.equal(g.streak,1)
  assert.deepEqual(rewards.map(e=>e.gain),[8,8,8,0])
  assert.equal(rewards.filter(e=>e.heal).length,1)
  assert.equal(g.grazes,4)
  assert.equal(g.energy,100)
  assert.equal(g.orbs.length,6)
})

test('滑铲收脚时经过的弹在余下的免伤时间内错身，照常结算一次',()=>{
  const g=range()
  trap(g,314,42).dy=200
  g.act('slide')
  run(g,.33)
  assert.equal(g.motion,null)
  assert.equal(g.grazes,0)
  run(g,.09)
  assert.ok(g.slideGuard)
  assert.equal(g.grazes,1)
  run(g,.6)
  assert.equal(g.grazes,1)
})

test('滑铲经过妖怪侧面、落雷边缘各计一次，跳跃、钻土和受击保护不送擦弹',()=>{
  const g=range()
  const enemy={...room().enemies[0],charge:1,x:g.p.x+54,y:g.p.y-165}
  g.enemies.push(enemy)
  g.lightning={left:.12,lanes:[g.p.x-84,g.p.x+85]}
  g.act('slide')
  run(g,.27)
  assert.equal(g.grazes,2)
  assert.equal(g.energy,52)
  assert.equal(g.p.hp,HEARTS)
  assert.equal(enemy.hp,1)
  for(const action of ['jump','dig','hurt']){
    const a=range()
    if(action==='hurt')a.hurt(a.p.x,a.p.y)
    else a.travel(action,{x:a.p.x,y:a.p.y-110},.3)
    a.lightning={left:.05,lanes:[a.p.x+62]}
    trap(a,60,43).dy=290
    run(a,.25)
    assert.equal(a.grazes,0)
  }
})

test('MP 不足或恰够、自然恢复、符文归身、暂停重试和面向障碍的扣费边界',()=>{
  const g=range()
  g.energy=23
  g.act('slide')
  assert.equal(g.energy,23)
  assert.equal(g.motion,null)
  assert.equal(g.p.immune,0)
  assert.ok(!g.canSlide)
  g.step(1/6)
  assert.equal(g.energy,24)
  g.act('slide')
  assert.equal(g.energy,0)
  run(g,.11)
  g.paused=true
  const snap=structuredClone([g.p,g.motion,g.energy,g.slideDelay])
  run(g,3)
  assert.deepEqual([g.p,g.motion,g.energy,g.slideDelay],snap)
  g.paused=false
  run(g,.3)
  assert.equal(g.p.immune>0,true)
  g.retry()
  assert.ok(!g.motion && !g.p.immune && !g.slideDelay)
  g.energy=24
  g.p.y=237
  g.act('slide')
  assert.equal(g.energy,24)
  assert.ok(!g.motion && !g.p.immune)
  g.turn({x:0,y:1})
  g.act('slide')
  assert.equal(g.p.dir,'down')
  assert.equal(g.motion.kind,'slide')
  assert.equal(g.energy,0)
})

test('滑铲不能穿竹篱、书柜、河岸与钟架，停时和浮木上不扣费',()=>{
  for (const [stage,x,y,vx,vy] of [[0,733,645,1,0],[1,768,745,0,-1],[2,768,917,0,-1],[3,603,502,-1,0]]) {
    const g=room(stage)
    Object.assign(g.p,{x,y})
    g.act('slide',{x:vx,y:vy})
    assert.equal(g.energy,36)
    for(let i=0;i<40;i++){
      run(g,.01)
      assert.ok(canWalk(g,g.p.x,g.p.y))
    }
    const distance=Math.hypot(g.p.x-x,g.p.y-y)
    assert.ok(distance>55 && distance<155)
    assert.ok(!g.solved && !g.log && !g.boss)
    assert.deepEqual(g.bellGlow,[0,0])
  }
  const g=room(2)
  run(g,.31,{y:-1})
  for(let n=0;n<50 && !g.aligned();n++)run(g,.1)
  g.act('time')
  g.act('slide')
  assert.equal(g.motion,null)
  g.act('use')
  run(g,.34)
  assert.equal(g.log,1)
  g.act('slide')
  assert.equal(g.motion,null)
  assert.ok(Math.abs(g.energy-60-g.time*6)<1e-6)
})

test('推柜时滑铲不会干扰移动中的书柜，已推的柜子仍可撤回',()=>{
  const g=room(1)
  g.p.y=666
  g.act('use')
  assert.ok(g.movingCrate)
  g.act('slide',{x:1,y:0})
  assert.equal(g.motion,null)
  assert.equal(g.energy,60)
  run(g,.25)
  assert.equal(g.crates[1].y,466)
  g.act('undo')
  assert.equal(g.crates[1].y,570)
})

test('滑铲无法改变护盾和生命，停时的定向单刀仍可以破盾',()=>{
  const g=room(3,{awakened:true})
  g.boss.hp=9
  g.boss.shield=true
  g.boss.y=540
  g.p.y=593
  g.p.x=645
  g.act('slide',{x:1,y:0})
  run(g,.5)
  assert.ok(g.boss.shield)
  assert.equal(g.boss.hp,9)
  assert.equal(g.p.hp,HEARTS)
  g.act('time')
  g.turn({x:-1,y:0})
  run(g,.62,{fire:true})
  assert.equal(g.linedShots,3)
  g.act('time')
  run(g,.24)
  assert.equal(g.boss.shield,false)
  assert.equal(g.boss.hp,6)
})
