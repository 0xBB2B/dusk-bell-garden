const { test } = require('node:test')
const assert = require('node:assert/strict')
globalThis.GardenWorld = require('../src/world.js')
const { Game } = require('../src/game.js')
require('../src/pixels.js')
require('../src/view.js')

function stage(index = 0, reduced = false, awakened = false) {
  const game = new Game({ v: 1, stage: index, awakened })
  const sprites = []
  const layers = []
  const opacity = []
  const colors = new Set()
  const noop = () => {}
  const gradient = () => ({ addColorStop: noop })
  const context = new Proxy({
    fillRect() { colors.add(this.fillStyle) },
    drawImage: (name, x, y) => {
      layers.push(name)
      if (['sakuya','motion','action','slide'].includes(name)) {
        sprites.push([name, x / 362, Math.round(y / 362)])
        opacity.push(context.globalAlpha)
      }
    },
    createRadialGradient: gradient,
    createLinearGradient: gradient
  }, { get: (obj, key) => obj[key] ?? noop })
  const images = new Proxy({}, { get: (_, name) => name })
  const view = new GardenView.View({ getContext: () => context }, images, reduced)
  function paint(dt = 0, input) {
    game.step(dt, input)
    for (const event of game.drain()) view.event(event)
    sprites.length = 0
    layers.length = 0
    opacity.length = 0
    colors.clear()
    view.render(game, dt)
    return sprites.at(-1)
  }
  paint()
  return { game, paint, sprites, layers, opacity, view, colors }
}

test('投镖分为蓄力和出手两帧，举怀表有独立动作', () => {
  const { game, paint } = stage()
  game.act('time')
  assert.deepEqual(paint(), ['sakuya', 3, 2])
  game.act('shot')
  assert.deepEqual(paint(), ['action', 0, 2])
  assert.deepEqual(paint(0.08), ['action', 1, 2])
  assert.deepEqual(paint(0.16), ['sakuya', 0, 2])
  game.turn({x:-1,y:0})
  game.act('shot')
  assert.deepEqual(paint(), ['action', 0, 1])
})

test('滑铲中擦弹立刻显示收益，减少动态时也显示', () => {
  for (const reduced of [false, true]) {
    const { game, paint, view } = stage(0, reduced)
    game.orbs.push({x:game.p.x+44,y:game.p.y-136,dx:0,dy:0,life:2})
    game.act('slide', {x:0,y:-1})
    paint(.13)
    assert.equal(game.motion.kind,'slide')
    assert.ok(view.rewards.some(e=>e.type==='graze' && e.gain===8))
  }
})

test('潜入松土时先蹲下，推柜伸手，起跳张臂', () => {
  const garden = stage()
  for (let i=0;i<8;i++) garden.paint(0.1,{y:-1})
  garden.game.act('use')
  assert.deepEqual(garden.paint(0.06), ['motion', 2, 1])
  const library = stage(1)
  for(let i=0;i<16 && !library.game.movingCrate;i++) library.paint(0.1,{y:-1})
  assert.ok(library.game.movingCrate)
  assert.deepEqual(library.paint(), ['motion', 1, 2])
  const river = stage(2)
  for(let i=0;i<5;i++) river.paint(0.1,{y:-1})
  for(let i=0;i<50 && !river.game.aligned();i++) river.paint(0.1)
  river.game.act('time')
  river.game.act('use')
  assert.deepEqual(river.paint(0.14), ['action', 3, 2])
})

test('受击后短暂踉跄，站立时有间歇的眨眼动作', () => {
  const {game,paint} = stage()
  game.turn({ x: 0, y: 1 })
  game.hurt(game.p.x, game.p.y)
  assert.deepEqual(paint(0.05), ['motion', 3, 0])
  const poses = Array.from({length: 60}, () => paint(0.08))
  assert.ok(poses.some(([name,col]) => name === 'motion' && col === 0))
  assert.ok(poses.some(([name,col]) => name === 'sakuya' && col === 0))
})

test('风雷鬼登场时人物和出镖方向保持可见', () => {
  const { game, paint, layers } = stage(3)
  for (let i=0;i<12;i++) paint(0.1,{y:-1})
  game.act('time')
  paint(0.15,{x:-1})
  game.act('shot')
  paint(0.15,{x:1})
  paint(0.15)
  game.act('shot')
  game.act('time')
  for(let i=0;i<20&&!game.boss;i++) paint(0.04)
  assert.ok(game.boss)
  paint(0.13)
  assert.ok(layers.includes('oni'))
  assert.ok(layers.lastIndexOf('sakuya') > layers.lastIndexOf('oni'))
})

test('受击后的保护时间有明暗提示，减少动态效果时保持实色', () => {
  for (const reduced of [false, true]) {
    const { game, paint, opacity, view } = stage(0,reduced)
    game.hurt(game.p.x, game.p.y)
    paint(.04)
    assert.equal(view.impacts.length, reduced ? 0 : 1)
    const values = Array.from({length: 12}, () => {
      paint(.1)
      return opacity.at(-1)
    })
    assert.equal(values.some(alpha => alpha < .8), !reduced)
    assert.equal(view.impacts.length, 0)
    paint(.18)
    assert.equal(opacity.at(-1), 1)
  }
})

test('四处房间的像素动画随场景时间推进，停时保持在原帧', () => {
  for(let i=0;i<4;i++){
    const g = new Game({v:1,stage:i})
    const draw = () => {
      const pixels = []
      const c = { fillRect(...args) { pixels.push([this.fillStyle, ...args]) } }
      GardenPixels.ambient(c,g.stage,g.clock)
      return pixels
    }
    const start = draw()
    g.step(0.16)
    const moved = draw()
    assert.notDeepEqual(start,moved)
    g.act('time')
    g.step(0.16)
    assert.deepEqual(draw(),moved)
  }
})

test('偏离的悬镖闪粉星，转身对准后出现青色虚线，放行后能看到直线尾迹', () => {
  const {game, paint, colors} = stage(3)
  game.act('time')
  game.act('shot')
  paint(.1)
  assert.ok(colors.has('#ff788b'))
  assert.ok(!colors.has('#c4fff6ef'))
  for (let i=0; i<12; i++) paint(.1, {y:-1})
  paint(.1, {x:1})
  assert.ok(colors.has('#c4fff6ef'))
  game.act('shot')
  game.act('time')
  paint(.04)
  assert.ok(colors.has('#9dffe6e0'))
})

test('整排悬刀在普通和减少动态效果下都逐把绘制，解冻后显示飞行尾迹',()=>{
  for(const reduced of [true,false]){
    const {game,view,layers,colors}=stage(0,reduced)
    game.enemies=[]
    game.act('time')
    for(let i=0;i<29;i++)game.step(.2,{fire:true})
    assert.ok(game.heldCount>20 && game.shots.some(s=>s.offset))
    layers.length=0
    view.blades(game)
    assert.equal(layers.filter(name=>name==='objects').length,game.heldCount)
    game.act('time')
    game.step(.04)
    colors.clear()
    layers.length=0
    view.blades(game)
    assert.equal(layers.length,0)
    assert.ok(colors.has('#9dffe6e0'))
  }
})

test('弹幕带像素星点，停时保持弹幕在原位，暂停不再推进动作', () => {
  const {game, paint, colors} = stage(3, false, true)
  for (let i=0; i<26; i++) paint(.1)
  assert.equal(game.orbs.length, 3)
  assert.ok(colors.has('#ffe6c9'))
  const x = game.orbs[0].x, y = game.orbs[0].y
  game.act('time')
  paint(.1,{x:-1})
  assert.deepEqual([game.orbs[0].x,game.orbs[0].y], [x,y])
  game.paused = true
  const before = [game.age, game.clock, game.frost, game.p.x]
  game.step(.2,{x:1})
  assert.deepEqual([game.age, game.clock, game.frost, game.p.x], before)
})

test('小妖有独立图集，擦弹、符文和飞刀在减少动态效果下也能分辨', () => {
  for(const reduced of [true,false]){
    const { game, view, paint, layers, colors } = stage(0,reduced)
    assert.ok(layers.filter(name=>name==='yokai').length >= 6)
    game.act('shot')
    paint(.13)
    assert.ok(colors.has('#f7faff'))
    for(let i=0;i<8 && !game.runes.length;i++) paint(.065)
    assert.ok(game.runes.length)
    assert.ok(colors.has('#ffda62'))
    game.orbs.push({x:game.p.x+47,y:game.p.y-65,dy:222,dx:0,life:2})
    paint(.15)
    assert.ok(view.rewards.some(e=>e.type==='graze'))
    if (reduced) assert.equal(view.particles.length,0)
    view.event({type:'room'})
    assert.equal(view.rewards.length,0)
  }
})

test('雷带先画警戒线，停时冻结位置，实际落雷的亮色不同', () => {
  const {game,paint,colors} = stage(3,false,true)
  for(let i=0;i<46;i++) paint(.1)
  assert.ok(colors.has('#ff9270'))
  const remaining = game.lightning.left
  game.act('time')
  paint(.2,{x:1})
  assert.equal(game.lightning.left,remaining)
  assert.ok(colors.has('#ff9270'))
  game.act('time')
  for(let i=0;i<14;i++)paint(.1)
  assert.ok(colors.has('#ffffde'))
})

test('四向滑铲有独立的压身、伸腿、滑行和起身四帧，蓝紫残影沿途渐隐',()=>{
  for(const reduced of [false,true]) for(const [x,y,row] of [[1,0,1],[-1,0,1],[0,-1,2],[0,1,0]]) {
    const {game,paint,sprites,opacity,view}=stage(3,reduced,true)
    Object.assign(game.p,{x:720,y:602})
    game.act('slide',{x,y})
    assert.deepEqual(paint(.02),['slide',0,row])
    assert.deepEqual(paint(.06),['slide',1,row])
    paint(.05)
    assert.deepEqual(paint(.06),['slide',2,row])
    assert.equal(sprites.length>1,!reduced)
    if (!reduced) {
      assert.ok(view.echoes.length>=2)
      assert.ok(opacity[0]<opacity.at(-2) && opacity.at(-2)<opacity.at(-1))
    }
    assert.deepEqual(paint(.085),['slide',3,row])
    paint(.08)
    assert.equal(sprites.some(f=>f[0]==='slide'),!reduced)
    paint(.16)
    paint(.18)
    assert.equal(sprites.length,1)
    assert.equal(view.echoes.length,0)
  }
})

test('红波经过才压暗敌人轮廓，消退时逐渐恢复，圈外保持原亮度',()=>{
  const c = new Proxy({}, {get:()=>()=>{}})
  const shade = t => GardenPixels.stopWave(c,{x:768,y:512},t)
  assert.equal(shade(.1)(768,512),.16)
  assert.equal(shade(.1)(1220,512),1)
  assert.equal(shade(.3)(1220,512),.16)
  assert.ok(shade(.65)(1220,512)>.5)
  assert.equal(shade(.75),undefined)
})

test('停时红波从起点扩张，移动和转身保留不同方位的残影，解除后消散',()=>{
  const {game,view,paint,sprites,colors}=stage(3)
  game.p.y=700
  game.act('time')
  paint(.08,{x:-1})
  assert.ok(colors.has('#f62721'))
  assert.ok(colors.has('#f9e7ff'))
  const center={...view.stopPoint}
  for (let i=0;i<15;i++) paint(.04,i<8 ? {x:-1} : {y:-1})
  assert.deepEqual(view.stopPoint,center)
  assert.ok(view.echoes.some(e=>e.dir==='left'))
  assert.ok(view.echoes.some(e=>e.dir==='up'))
  assert.ok(sprites.length>2)
  game.paused=true
  const still=structuredClone(view.echoes)
  paint(.2)
  assert.deepEqual(view.echoes,still)
  game.paused=false
  game.act('time')
  for(let i=0;i<10;i++)paint(.08)
  assert.equal(view.echoes.length,0)
  assert.equal(sprites.length,1)
  assert.ok(!colors.has('#f62721'))
})

test('停时原地不叠残影，房间重置会清掉旧轮廓，减少动态关闭扩散、保留倒数和飞刀',()=>{
  for(const reduced of [true,false]){
    const {game,view,paint,colors}=stage(3,reduced)
    game.act('time')
    for (let i=0;i<4;i++) paint(.04)
    assert.equal(view.echoes.length,0)
    assert.equal(colors.has('#f62721'),!reduced)
    assert.ok(colors.has('#f9e7ff'))
    for (let i=0;i<6;i++) paint(.05,{y:-1})
    assert.equal(view.echoes.length>0,!reduced)
    game.retry()
    paint(.01)
    assert.equal(view.echoes.length,0)
    assert.ok(!colors.has('#f9e7ff'))
  }
})

test('常态三刀为白色像素刃和蓝紫尾迹，减少动态时只缩短尾迹',()=>{
  const colors=new Set()
  const c={save(){},restore(){},translate(){},rotate(){},fillRect(){colors.add(this.fillStyle)}}
  const s={x:666,y:555,dx:1,dy:0,flown:300,delay:0,struck:new Set()}
  for(const reduced of [false,true]){
    colors.clear()
    GardenPixels.blade(c,s,.25,false,reduced)
    assert.ok(colors.has('#f7faff'))
    assert.ok(colors.has('#8586ea'))
    assert.equal(colors.has('#5251b85c'),!reduced)
  }
})
