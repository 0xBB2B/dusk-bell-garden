(function (scope) {
  'use strict'
  const { dist, clamp } = typeof module !== 'undefined' ? require('./world.js') : scope.GardenWorld
  const MP = 100
  const SLIDE_COST = 24
  // 斜向移动的浮点误差不能把恰好相切的弹推到判定圈外。
  const DISTANCE_EPSILON = 1e-8
  const boons = [
    [{ key:'steel',name:'白银之锋',text:'飞刀伤害升至 2 点' },{ key:'light',name:'轻身',text:'滑铲消耗降至 16 MP' }],
    [{ key:'breeze',name:'风行',text:'滑铲间隔缩短至 0.70 秒' },{ key:'tea',name:'红茶',text:'连续擦弹三次回复一格体力' }],
    [{ key:'wind',name:'快钟',text:'擦弹使上弦缩短 1.4 秒' },{ key:'free',name:'银匙',text:'飞刀消耗降至 0 MP' }],
    [{ key:'mist',name:'雾隐',text:'滑铲免伤延长至 0.64 秒' },{ key:'swift',name:'骤雨',text:'普通攻击每秒投出约五轮飞刀' }]
  ]
  const waves = ['双翼','雁阵','交错','双环','满天星']
  function ranks(wave) {
    return Array.from({length:14+wave*2}, (_,i)=>{
      const kind = (i*3+Math.floor(i/4)+wave)%4
      if (wave===4) {
        const inner = i>=14
        const a = inner ? (i-14)*Math.PI/4 : i*Math.PI/7
        return [768+(inner ? 329 : 584)*Math.cos(a),438+(inner ? 101 : 222)*Math.sin(a),kind]
      }
      const columns = [0,8,6,5,0,8][wave]
      const row = Math.floor(i/columns)
      const column = i%columns
      const step = 1120/(columns-1)
      let x = 208+step*column
      let y = 257+row*([0,236,163,120,0,183][wave])
      if (wave===1) {
        x -= 73
        y += 34*Math.min(column,7-column)
      } else if (wave===2) x += row%2 ? 0 : -94
      else if (wave===3) x += row%2 ? 52 : -52
      else y += (column%2)*43
      return [x,y,kind]
    })
  }
  const types = {
    flame: { hp: 1, radius: 30, speed: 210, spread: [0] },
    lantern: { hp: 2, radius: 34, speed: 200, spread: [-.31, 0, .31] },
    crane: { hp: 1, radius: 32, speed: 305, spread: [-.12, .12] },
    yin: { hp: 2, radius: 34, speed: 159, spread: Array.from({length:8}, (_,i) => (i+.5)*Math.PI/4) }
  }
  // 位置为妖怪中心。每组末尾四只为后援，初始阵形给机关及通道留白。
  const formations = [
    [
      [768,489,0],[566,338,2],[1070,382,1],[575,632,0],[1200,630,3],
      [954,264,0],[436,502,1],[698,285,3],[1085,748,2],[1290,443,0],
      [510,716,2],[632,412,0],[1170,302,2],[936,556,1]
    ], [
      [761,227,1],[455,394,0],[1120,405,2],[549,269,2],[1004,244,3],[331,594,2],
      [590,722,1],[974,691,0],[1190,553,1],[878,376,2],[389,712,0],[638,365,0],
      [872,687,2],[416,477,3],[1148,652,0],[576,286,1]
    ], [
      [762,461,0],[406,451,1],[1120,412,2],[517,623,0],[973,586,1],[299,685,3],[1193,719,0],
      [966,284,0],[581,254,2],[1288,529,3],[388,279,0],[601,781,2],[928,791,2],[808,242,3],
      [836,402,0],[377,518,2],[1050,657,0],[1090,319,1]
    ], [
      [206,480,1],[1320,468,1],[236,674,2],[1277,600,0],
      [503,682,3],[1004,689,2],[551,281,0],[1010,287,3],
      [302,278,2],[1230,291,0],[490,701,1],[1118,713,0]
    ]
  ]
  function deployment(g, reinforce = false) {
    const slots = g.wave ? ranks(g.wave) : formations[g.stage]
    const n = g.wave ? slots.length : slots.length - 4
    const make = (id, delay) => {
      if (g.picked & (1 << id)) return
      const [x,y,k] = slots[id]
      const kind = ['flame','lantern','crane','yin'][k]
      const { hp, radius } = types[kind]
      g.enemies.push({ id, kind, x, y, homeX:x, homeY:y, radius, hp, max:hp, phase:id*2.39,
        flash:0, charge:0, arrival:delay, angle:0 })
    }
    if (!reinforce) {
      g.engaged = false
      g.turnIndex = 0
      g.nextAttack = 1.08
      for (let i=0; i<n; i++) make(i,0)
      if (g.wave) return
      g.reinforced = g.enemies.length <= n/2 || (g.picked >> n) > 0
      if (!g.reinforced) return
    } else {
      if (g.reinforced || g.enemies.length > n/2) return
      g.reinforced = true
      g.emit('wave')
    }
    for (let i=n; i<slots.length; i++) make(i,reinforce ? .93 + (i-n)*.13 : 0)
  }

  function shot(g, source, angle, speed, kind) {
    g.orbs.push({ x:source.x, y:source.y, dx:speed*Math.cos(angle), dy:speed*Math.sin(angle), life:6, kind })
  }

  function advanceEnemies(g,dt,player) {
    if (!g.enemies.length) return
    if (g.engaged) g.nextAttack -= dt
    if (g.nextAttack <= 0) {
      const selection = g.enemies.filter(e=> !e.arrival && !e.charge && dist(e,player)>184)
      if (selection.length) {
        const casters = 1 + Number(g.wave >= 3)
        for (let i=0;i<Math.min(casters,selection.length);i++) {
          const e = selection[g.turnIndex++ % selection.length]
          e.charge = .68+i*.23
          e.angle = Math.atan2(player.y-e.y,player.x-e.x)
        }
      }
      g.nextAttack = g.wave ? 1.15-g.wave*.09 : [1.39,1.22,1.1,1.08][g.stage]
    }
    for (const e of g.enemies) {
      const t = g.clock + e.phase
      if (e.arrival > 0) {
        e.arrival = Math.max(0,e.arrival-dt)
        if (!e.arrival && dist(e,player) < 125) e.arrival = .18
        continue
      }
      e.flash = Math.max(0,e.flash-dt)
      if (e.charge > 0) {
        e.charge = Math.max(0,e.charge-dt)
        if (e.charge === 0) {
          const { spread,speed } = types[e.kind]
          for (const offset of spread) shot(g,e,e.angle+offset,speed,e.kind)
          g.emit('salvo',{x:e.x,y:e.y})
        }
      } else {
        const sway = e.kind === 'crane' ? 56 : e.kind === 'yin' ? 44 : 23
        const bob = e.kind === 'flame' ? 40 : 21
        // 蓄力结束后平滑返回巡逻线。
        e.x += clamp(e.homeX+Math.sin(t*1.5)*sway-e.x,-dt*110,dt*110)
        e.y += clamp(e.homeY+Math.sin(t*2.14)*bob-e.y,-dt*94,dt*94)
      }
    }
  }

  // 滑铲从起步到收脚后的保护结束都可以擦弹。其余特殊动作与受击保护期间不计。
  function canGraze(g) {
    return g.motion ? g.motion.kind === 'slide' : !g.p.immune || g.slideGuard
  }

  // 滑铲速度快，记录这一步开始时的相对位置，敌弹和角色都可能移动。
  function slideOffsets(g) {
    const offsets = new Map()
    const remember = obj => offsets.set(obj,{x:g.p.x-obj.x,y:g.p.y-45-obj.y})
    g.orbs.forEach(remember)
    g.enemies.forEach(remember)
    if (g.boss) remember(g.boss)
    return offsets
  }

  function closestPass(start,player,obj) {
    const dx = player.x-obj.x-start.x
    const dy = player.y-obj.y-start.y
    const t = clamp(-(start.x*dx+start.y*dy)/(dx*dx+dy*dy || 1),0,1)
    return Math.hypot(start.x+t*dx,start.y+t*dy)
  }

  // 先判断是否撞到弹心，安全错身后只结算一次。
  function pass(g,obj,player,hit,outer,body) {
    const d = dist(obj,player)
    const start = player.slideStart?.get(obj)
    const nearest = start ? closestPass(start,player,obj) : d
    if (nearest <= hit + DISTANCE_EPSILON) {
      obj.spent = true
      if (!g.frost) g.hurt(obj.x,obj.y)
      return !body && !g.frost && !g.slideGuard
    }
    if (obj.spent) return false
    if (nearest <= outer + DISTANCE_EPSILON) {
      if (!canGraze(g)) {
        obj.spent = true
        return false
      }
      obj.near = Math.min(obj.near || Infinity,nearest)
    }
    if (obj.near && d > obj.near + .05) {
      obj.spent = true
      if (canGraze(g)) g.graze(obj)
    }
    return false
  }

  function warn(g) {
    const x = Math.round(g.p.x)
    const lanes = [x,x-255,x+255].filter(n=>n>=125 && n<=1411)
    g.lightning = { left:1.3, lanes }
    g.emit('warning')
  }

  function lightning(g,dt) {
    if (g.wave>=3 && g.engaged && g.enemies.length) {
      g.nextThunder -= dt
      if (g.nextThunder<=0) {
        warn(g)
        g.nextThunder = 5.5-(g.wave-3)*.6
      }
    }
    const storm = g.lightning
    if (!storm) return
    const previous = storm.left
    storm.left -= dt
    if (storm.left<=0 && previous>0) {
      g.emit('thunder')
      for (const x of storm.lanes) {
        const edge = Math.abs(x-g.p.x)
        if (edge<=42) g.hurt(x,g.p.y-45)
        else if (edge<=84 && canGraze(g)) g.graze({x,y:g.p.y-45})
      }
    }
    if (storm.left<-.26) g.lightning = null
  }

  function hazards(g,dt,slideStart) {
    const player = {x:g.p.x,y:g.p.y-45,slideStart}
    if (!g.frost) {
      advanceEnemies(g,dt,player)
      lightning(g,dt)
    }
    for (const e of g.enemies) {
      if (!e.arrival) pass(g,e,player,e.radius+10,e.radius+43,true)
    }
    if (g.boss?.age>1 && !g.boss.shield) pass(g,g.boss,player,105,147,true)
    g.orbs = g.orbs.filter(o => {
      if (!g.frost) {
        o.x += o.dx*dt
        o.y += o.dy*dt
        o.life -= dt
        if (g.stage === 1 && g.crates.some(c=> Math.abs(o.x-c.x)<64 && o.y>=c.y-105 && o.y<c.y+12)) {
          g.emit('block',{x:o.x,y:o.y})
          return false
        }
      }
      if (pass(g,o,player,26,68,false)) return false
      return o.life>0 && o.x>0 && o.x<1536 && o.y>0 && o.y<1060
    })
  }

  // 金符在移动、停时和滑铲中都跟随咲夜。
  function recall(g,dt) {
    g.runes = g.runes.filter(r => {
      r.t = Math.min(1,r.t+dt/r.duration)
      const u = r.t * r.t
      const curl = Math.sin(Math.PI*r.t)
      r.toX = g.p.x
      r.toY = g.p.y-53
      r.x = (1-u)*r.fromX + u*r.toX + curl*r.bend
      r.y = (1-u)*r.fromY + u*r.toY - curl*86
      if (r.t < 1) return true
      g.absorb(r)
      return false
    })
  }

  const api = { MP, SLIDE_COST, types, boons, waves, deployment, slideOffsets, hazards, recall, shot, warn }
  if (typeof module !== 'undefined') module.exports = api
  else scope.GardenCombat = api
})(globalThis)
