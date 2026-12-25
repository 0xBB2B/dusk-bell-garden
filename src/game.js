(function (scope) {
  'use strict'
  const W = typeof module !== 'undefined' ? require('./world.js') : scope.GardenWorld
  const combat = typeof module !== 'undefined' ? require('./combat.js') : scope.GardenCombat
  const { point, dist, rooms, burrows, plate, bells, bank, north, rails, railPoint, canWalk, route } = W
  const HEARTS = 4
  const FREEZE = 6
  const SPEED = 340
  const BOSS_HEALTH = 18
  const DART_SPEED = 1230
  const SLIDE_COOLDOWN = .85
  const SLIDE_DISTANCE = 240
  // 侧刀的横向偏移和出手延时。交替从两侧起刀，保持中线和总夹角稳定。
  const spreads = [
    [[-18,.035],[20,.083]], [[16,.047],[-21,.072]], [[-22,.026],[14,.091]],
    [[-15,.042],[21,.070]], [[21,.030],[-16,.087]], [[17,.038],[-20,.095]]
  ]
  const GATE_Y = 202
  const directions = { up: point(0, -1), down: point(0, 1), left: point(-1, 0), right: point(1, 0) }

  // 正前方直线到圆形命中区的第一处交点。只计算距离，不改变飞行方向。
  function contact(ray, target, radius) {
    const x = target.x - ray.x
    const y = target.y - ray.y
    const forward = x * ray.dx + y * ray.dy
    const side = x * ray.dy - y * ray.dx
    if (forward <= 0 || Math.abs(side) > radius) return Infinity
    return Math.max(0, forward - Math.sqrt(radius * radius - side * side))
  }
  const unit = (x, y) => {
    const size = Math.hypot(x, y) || 1
    return point(x / size, y / size)
  }
  const choose = (items, origin) => items.reduce((a, b) => !a || dist(origin, b) < dist(origin, a) ? b : a, null)
  const face = d => Math.abs(d.x) > Math.abs(d.y) ? (d.x < 0 ? 'left' : 'right') : (d.y < 0 ? 'up' : 'down')
  const valid = data => data?.v === 1 && Number.isInteger(data.stage) && data.stage >= 0 && data.stage < rooms.length
  const count = n => Number.isFinite(n) && n >= 0 ? Math.min(9999999, n) : 0

  class Game {
    constructor(save, trial = false) {
      const s = trial ? {stage:3} : valid(save) ? save : {}
      this.wave = trial ? 1 : 0
      this.perks = []
      this.stage = s.stage || 0
      this.sand = Number.isInteger(s.sand) ? s.sand & ((2 << this.stage) - 1) : 0
      this.time = count(s.time)
      this.deaths = Math.floor(count(s.deaths))
      this.energy = Number.isFinite(s.energy) ? W.clamp(s.energy,0,combat.MP) : 60
      this.seals = Math.floor(count(s.seals))
      this.grazes = Math.floor(count(s.grazes))
      this.picked = Math.floor(count(s.picked)) & 0x7ffff
      this.events = []
      this.init(s.cleared === true, s.awakened === true)
    }

    init(cleared = false, awakened = false) {
      this.state = 'play'
      this.paused = false
      this.solved = cleared
      this.awakened = this.stage === 3 && (cleared || awakened)
      this.age = 0
      this.clock = 0
      this.frost = 0
      this.cooldown = 0
      this.windTime = 0.4
      this.aim = null
      this.burstIndex = 0
      this.shotDelay = 0
      this.slideDelay = 0
      this.lift = 0
      this.pushHold = 0
      this.exitDelay = 0
      this.log = 0
      this.movingCrate = null
      this.motion = null
      this.history = []
      this.clearRoute()
      this.shots = []
      this.orbs = []
      this.enemies = []
      this.runes = []
      this.lightning = null
      this.nextThunder = 3
      this.streak = 0
      this.rest = 0
      this.bellGlow = [0, 0]
      this.boss = null
      this.crates = rails.map(r => railPoint(r, cleared ? r.goal : r.start))
      const start = cleared && this.stage === 2 ? north : this.room.entrance
      this.p = { ...start, dir: 'up', walk: 0, moving: false, hp: HEARTS, immune: 0 }
      if (this.wave) {
        this.p.y = 858
        this.picked = 0
        this.checkpoint = {seals:this.seals,grazes:this.grazes,energy:this.energy}
      }
      if (!cleared && !this.awakened) combat.deployment(this)
      if (this.awakened && !cleared) this.spawnBoss()
      this.emit('room')
    }

    get room() { return rooms[this.stage] }
    get level() { return this.seals >= 20 ? 4 : this.seals >= 10 ? 3 : this.seals >= 4 ? 2 : 1 }
    get choices() { return combat.boons[this.wave-1] }
    get slideCost() { return this.perks.includes('light') ? 16 : combat.SLIDE_COST }
    get slideProtection() { return this.perks.includes('mist') ? .64 : .46 }
    get slideCooldown() { return this.perks.includes('breeze') ? .7 : SLIDE_COOLDOWN }
    get slideGuard() { return this.slideDelay > this.slideCooldown - this.slideProtection }
    get canSlide() {
      return !this.busy && !this.motion && !this.log && !this.frost && !this.movingCrate &&
        !this.slideDelay && this.energy >= this.slideCost
    }
    get busy() { return this.state !== 'play' || this.paused || this.exitDelay > 0 }
    get hasSand() { return this.wave > 0 || !!(this.sand & (1 << this.stage)) }
    get heldCount() { return this.shots.filter(s => s.held).length }
    get ringing() { return this.stage === 3 && !this.awakened && !this.wave }
    get inBellRow() {
      return this.p.x > bells[0].x && this.p.x < bells[1].x && Math.abs(this.p.y - 53 - bells[0].y) <= 63
    }
    get linedShots() { return this.boss ? this.shots.filter(s => s.held && contact(s, this.boss, 95) < Infinity).length : 0 }
    get markedBells() { return bells.map((_, i) => this.shots.some(s => s.held && s.bell === i)) }

    turn(vector) {
      if (this.busy || this.motion || !(vector.x || vector.y)) return
      this.aim = null
      this.p.dir = face(vector)
    }
    aimAt(vector) {
      if (this.busy || this.motion || !(vector.x || vector.y)) return
      this.aim = unit(vector.x,vector.y)
      this.p.dir = face(this.aim)
    }
    ray() {
      const direction = this.aim || directions[this.p.dir]
      return { x: this.p.x, y: this.p.y - 53, dx: direction.x, dy: direction.y }
    }
    trace(s) {
      let distance = Infinity
      let bell = -1
      let enemy = null
      if (this.ringing) {
        for (let i = 0; i < bells.length; i++) {
          const d = contact(s, bells[i], 63)
          if (d < distance) { distance = d; bell = i }
        }
      } else if (this.boss) {
        distance = contact(s, this.boss, 95)
        if (distance < Infinity) enemy = this.boss
      }
      for (const e of this.enemies) {
        if (e.arrival) continue
        const d = contact(s, e, e.radius+6)
        if (d < distance) { distance = d; enemy = e; bell = -1 }
      }
      return { distance, bell, enemy }
    }

    save() {
      if (this.wave) return null
      return {
        v: 1, stage: this.stage, sand: this.sand, time: Math.round(this.time),
        deaths: this.deaths, cleared: this.solved, awakened: this.awakened,
        energy: this.energy, seals: this.seals, picked: this.picked, grazes: this.grazes
      }
    }
    retry() {
      this.events = []
      if (this.wave) Object.assign(this,this.checkpoint)
      this.init(false, this.awakened)
    }
    choose(index) {
      if (this.state !== 'choose' || !this.choices[index]) return
      this.perks.push(this.choices[index].key)
      this.wave++
      this.energy = Math.max(this.energy,this.slideCost)
      this.init()
    }
    emit(type, data = {}) { this.events.push({ type, ...data }) }
    drain() { return this.events.splice(0) }
    message(text) { this.emit('message', { text }) }
    clearRoute() { this.path = []; this.onArrival = null }
    go(to, after) {
      this.path = route(this, to)
      this.onArrival = after || null
    }
    get tunnel() { return burrows.findIndex(hole => dist(this.p, hole) <= 83) }

    logs() {
      const wave = Math.sin(this.clock * 0.96 + 1.1)
      const drift = 0.37 * wave + 0.63 * wave ** 3
      return [262, -236, 294].map((dx, index) => point(768 + drift * dx, 678 - 88 * index))
    }
    aligned() { return this.logs().every(pos => Math.abs(pos.x - 768) <= 74) }
    onBank() { return this.stage === 2 && !this.solved && !this.log && dist(this.p, bank) <= 119 }

    solve() {
      if (this.solved) return
      this.solved = true
      this.enemies = []
      this.frost = 0
      this.cooldown = 0
      this.shots = []
      this.orbs = []
      this.emit('solve', { x: this.p.x, y: this.p.y - 75 })
      this.emit('save')
    }

    next() {
      if (!this.solved || this.exitDelay) return
      this.exitDelay = 0.65
      this.clearRoute()
      this.p.moving = false
      this.emit('door')
    }

    act(name, movement) {
      if (this.busy || this.motion) return
      if (name === 'time') this.toggle()
      if (name === 'shot') {
        if (movement) this.aimAt(movement)
        this.shoot()
      }
      if (name === 'slide') this.slide(movement)
      if (name === 'undo') this.undo()
      if (name === 'use') {
        if (this.stage === 3 && !this.solved) {
          if (this.ringing && this.frost && this.trace(this.ray()).bell >= 0) this.shoot()
          return
        }
        this.clearRoute()
        if (this.solved && dist(this.p, this.room.exit) < 127) return this.next()
        if (this.stage === 0 && this.tunnel >= 0) return this.burrow()
        if (this.stage === 1 && !this.solved) {
          const choice = choose(this.crates, this.p)
          if (dist(choice, this.p) < 153) return this.push(this.crates.indexOf(choice))
        }
        if (this.stage === 2 && !this.solved) return this.jump()
        if (this.stage === 0 && !this.solved && dist(this.p, plate) < 120 && this.p.x > 930) return this.go(plate)
        if (this.solved) return this.message('沿亮起的通路，走向上方出口。')
        this.message(this.room.clue)
      }
    }

    tap(x, y) {
      if (this.busy || this.motion || !Number.isFinite(x + y)) return
      const to = point(x, y)
      if (this.boss && dist(this.boss,to)<170) return this.shoot()
      if (!this.hasSand && dist(to, point(this.room.sand.x, this.room.sand.y - 35)) < 63) return this.go(this.room.sand)
      if (this.stage === 0) {
        const inside = this.p.x >= 935 && this.p.x <= 1236 && this.p.y >= 477 && this.p.y <= 664
        if (burrows.some(h => dist(h, to) < 70)) {
          const from = burrows[inside ? 1 : 0]
          return this.go(from, () => this.act('use'))
        }
        if (!inside && dist(to, plate) < 92) return this.go(burrows[0], () => this.burrow(true))
        if (inside && this.solved && y < 323) return this.go(burrows[1], () => this.burrow(true))
      }
      if (this.stage === 1 && !this.solved) {
        const index = this.crates.findIndex(c => Math.abs(x - c.x) < 62 && y >= c.y - 104 && y < c.y + 21)
        if (index >= 0) {
          const r = rails[index]
          const pos = this.crates[index]
          const offset = Math.sign(r.goal - pos[r.axis])
          if (!offset) return this.message('这座书柜已经归位。')
          return this.go(railPoint(r, pos[r.axis] - offset * 93), () => this.push(index))
        }
      }
      if (this.ringing && bells.some(b => dist(b, to) < 116)) return this.shoot()
      if (this.enemies.some(e => !e.arrival && dist(e,to) < e.radius+9)) return this.shoot()
      if (this.stage === 2 && !this.solved && (this.log || y < 780)) {
        if (this.log || this.onBank()) return this.jump()
        return this.go(bank, () => this.jump())
      }
      if (!this.wave && y < this.room.exit.y + 70 && Math.abs(x - 768) < 150) {
        if (!this.solved) this.message(this.room.clue)
        return this.go(this.room.exit)
      }
      this.go(to)
    }

    burrow(continueToGoal = false) {
      const i = this.tunnel
      if (i < 0) return
      this.p.dir = i ? 'left' : 'right'
      this.travel('dig', burrows[1 - i], 0.46, { continueToGoal })
    }
    travel(kind, to, duration, more = {}) {
      this.clearRoute()
      this.aim = null
      this.motion = { kind, from: point(this.p.x, this.p.y), to, duration, t: 0, ...more }
      this.p.moving = false
      this.emit(kind, { x: this.p.x, y: this.p.y })
    }
    travelEnd(v,reach) {
      let finish = point(this.p.x, this.p.y)
      for (let n = 4; n <= reach; n += 4) {
        const next = point(this.p.x + v.x * n, this.p.y + v.y * n)
        if (!canWalk(this, next.x, next.y)) break
        finish = next
      }
      return finish
    }
    slide(movement) {
      if (!this.canSlide) return
      const facing = this.aim || directions[this.p.dir]
      const v = movement && (movement.x || movement.y) ? unit(movement.x, movement.y) : facing
      const finish = this.travelEnd(v,SLIDE_DISTANCE)
      if (dist(this.p,finish) < 12) return this.message('前方太窄，换个方向滑铲。')
      this.energy -= this.slideCost
      this.rest = .68
      this.slideDelay = this.slideCooldown
      this.p.dir = face(v)
      this.p.immune = Math.max(this.p.immune, this.slideProtection)
      this.travel('slide', finish, .32)
    }
    push(index) {
      if (this.movingCrate || this.solved) return
      const c = this.crates[index]
      const r = rails[index]
      const side = r.axis === 'x' ? 'y' : 'x'
      const offset = this.p[r.axis] - c[r.axis]
      if (Math.abs(offset) < 40 || Math.abs(offset) > 118 || Math.abs(this.p[side] - c[side]) > 59)
        return this.message('站在书柜后，沿轨道向前推。')
      const next = c[r.axis] - Math.sign(offset) * r.step
      if (next < r.from || next > r.to) return this.message('到了轨道尽头。')
      const end = railPoint(r, next)
      if (dist(end, this.crates[1 - index]) < 100) return this.message('交叉口被挡住了，先推开另一座书柜。')
      this.turn(point(c.x - this.p.x, c.y - this.p.y))
      this.history.push({ crates: this.crates.map(s => ({ ...s })), position: point(this.p.x, this.p.y) })
      this.movingCrate = { start: { ...c }, end, index, t: 0 }
      this.clearRoute()
      this.emit('push')
    }
    undo() {
      if (this.stage !== 1 || this.solved) return
      const last = this.history.pop()
      if (!last) return this.message('还没有推动书柜。')
      this.crates = last.crates
      this.movingCrate = null
      Object.assign(this.p, last.position)
      this.clearRoute()
      this.pushHold = 0
      this.emit('undo')
    }
    moveCrate(dt) {
      const m = this.movingCrate
      m.t = Math.min(1, m.t + dt / 0.23)
      const ratio = m.t * m.t * (3 - 2 * m.t)
      const prop = this.crates[m.index]
      prop.x = m.start.x + (m.end.x - m.start.x) * ratio
      prop.y = m.start.y + (m.end.y - m.start.y) * ratio
      if (m.t === 1) {
        this.movingCrate = null
        const r = rails[m.index]
        if (prop[r.axis] === r.goal) this.emit('slot', { ...prop })
        if (this.crates.every((c, i) => c[rails[i].axis] === rails[i].goal)) this.solve()
      }
    }
    jump() {
      if (!this.log && !this.onBank()) return this.message('先到南岸正中的石板前。')
      if (!this.frost) return this.message('等三根木头排成一列，按下怀表停时。')
      if (!this.aligned()) return this.message('木头还没排齐。解除停时，等刻度亮起。')
      const dest = this.log === 3 ? north : this.logs()[this.log]
      this.p.dir = 'up'
      this.travel('jump', dest, 0.31)
    }
    fall() {
      this.log = 0
      this.travel('fall', bank, 0.55)
      this.message('水流冲开了浮木，回岸边再试一次。')
    }
    moveSpecial(dt) {
      const m = this.motion
      m.t = Math.min(1, m.t + dt / m.duration)
      let ratio = m.t
      if (m.kind === 'fall') ratio = m.t < .52 ? 0 : 1
      if (m.kind === 'slide') ratio = 1 - (1 - m.t) ** 1.6
      this.p.x = m.from.x + (m.to.x - m.from.x) * ratio
      this.p.y = m.from.y + (m.to.y - m.from.y) * ratio
      if (m.t !== 1) return
      this.motion = null
      if (m.kind === 'jump') {
        this.log++
        this.emit('land', point(this.p.x, this.p.y))
        if (this.log > 3) { this.log = 0; this.solve() }
      }
      if (m.kind === 'dig') {
        this.emit('land', point(this.p.x, this.p.y))
        if (m.continueToGoal) this.go(this.solved ? this.room.exit : plate)
      }
    }

    toggle() {
      if (this.frost > 0) return this.thaw()
      if (this.cooldown > 0) return this.message('怀表正在上弦。')
      if (this.onBank()) this.turn(directions.up)
      this.frost = FREEZE
      this.lift = 0.48
      this.emit('stop', { x: this.p.x, y: this.p.y - 48, duration: FREEZE })
    }
    thaw() {
      this.frost = 0
      const held = this.shots.filter(s => s.held)
      const shatter = this.boss?.shield && this.linedShots >= 3
      this.windTime = this.wave || (this.boss && (!this.boss.shield || shatter)) ? 5 : 0.4
      this.cooldown = this.windTime
      if (this.boss?.shield && !shatter) this.message('至少三把飞刀要对准护盾。调整站位再试。')
      if (this.boss && held.length) this.boss.recover = 0.43
      this.lift = 0
      this.emit('release', point(this.p.x, this.p.y - 44))

      // 对准双铃时让近处的刀稍晚放行，同一轮每只铃只响一次。
      const pair = this.ringing && this.markedBells.every(Boolean)
      const longest = pair ? Math.max(...held.filter(s => s.bell >= 0).map(s => this.trace(s).distance)) : 0
      const volley = { hits: 0 }
      for (const s of held) {
        s.held = false
        if (s.bell >= 0) {
          if (pair) s.delay = (longest - this.trace(s).distance) / DART_SPEED
          s.chord = volley
        }
        if (shatter) s.volley = volley
      }
      if (this.ringing && !pair && held.length) this.message('在同一次停时里，让左右两只铃都亮起。')
      if (this.log || this.motion?.kind === 'jump') this.fall()
    }

    suspend(ray,damage) {
      // 神社出口可走到画面顶端，给悬刀留出上边距。
      ray.y = Math.max(ray.y,86)
      const hit = this.trace(ray)
      const {x,y,dx,dy} = ray
      const stack = this.shots.filter(s => s.held && s.dx*dx+s.dy*dy > .998 &&
        Math.abs((s.x-x)*dy-(s.y-y)*dx) < 20).length
      // 同向悬刀从中心向两翼展开。横向偏移只用于显示，命中沿出手瞄准线计算。
      const edge = (vx,vy) => Math.min(
        vx ? ((vx>0 ? 1506 : 30)-x)/vx : Infinity,
        vy ? ((vy>0 ? 994 : 30)-y)/vy : Infinity)
      const reach = Math.max(0,Math.min(hit.distance-2,edge(dx,dy)))
      const first = dy<-.5 ? 104 : 78
      const columns = W.clamp(1+Math.floor((reach-first)/56),1,4)
      const row = Math.floor(stack/columns)
      const lane = row%2 ? -(row+1)/2 : row/2
      const column = stack%columns
      const ahead = Math.min(reach,first+column*56-Math.min(42,Math.abs(lane)*14))
      const side = lane*(columns===1 ? 20 : 28+column*4)
      // 墙角处把整把刀收回画面内，保留刀尖的空间。
      const fit = Math.min(1,edge(dx*ahead-dy*side,dy*ahead+dx*side))
      const lead = ahead*fit
      this.shots.push({ ...ray, x:x+dx*lead, y:y+dy*lead, offset:side*fit,
        held:true, bell:hit.bell, delay:0, damage })
    }

    shoot() {
      if (this.shotDelay > 0) return
      const ray = this.ray()
      const damage = this.perks.includes('steel') ? 2 : 1
      if (this.frost) {
        this.suspend(ray,damage)
        // 长按时保留这一步跨过出刀时刻的余量。
        this.shotDelay += .23
      } else {
        const pair = spreads[this.burstIndex++ % spreads.length]
        const struck = new Set()
        this.shots.push({ ...ray, held:false, delay:0, damage, struck })
        for (const [side,delay] of pair) {
          const angle = Math.sign(side)*.06
          const cos = Math.cos(angle), sin = Math.sin(angle)
          this.shots.push({
            x:ray.x-ray.dy*side, y:ray.y+ray.dx*side,
            dx:ray.dx*cos-ray.dy*sin, dy:ray.dy*cos+ray.dx*sin,
            held:false, delay, damage, struck
          })
        }
        const free = this.perks.includes('free')
        const speed = this.perks.includes('swift') ? .19 : [0,.3,.275,.25,.225][this.level]
        this.shotDelay = this.energy >= 3 || free ? speed : .52
        if (!free) {
          this.energy = Math.max(0,this.energy-3)
          this.rest = .68
        }
      }
      this.lift = 0
      this.engaged = true
      this.emit('throw',{ ...ray, fan: !this.frost })
    }

    refill(value) {
      const gain = Math.min(combat.MP-this.energy,value)
      this.energy += gain
      return gain
    }
    graze(obj) {
      this.grazes++
      this.streak++
      const hp = this.p.hp
      if (this.streak === (this.perks.includes('tea') ? 3 : 6)) {
        this.streak = 0
        this.p.hp = Math.min(HEARTS,hp+1)
      }
      this.cooldown = Math.max(0,this.cooldown-(this.perks.includes('wind') ? 1.4 : .45))
      this.emit('graze',{ x:obj.x, y:obj.y, gain:this.refill(8), heal:hp<this.p.hp, index:this.streak })
    }
    absorb(r) {
      const before = this.level
      this.rest = Math.max(this.rest,.4)
      if (r.id >= 0 && !this.wave) this.picked |= 1 << r.id
      this.seals++
      this.cooldown = Math.max(0,this.cooldown-.8)
      this.emit('absorb',{x:r.x,y:r.y,gain:this.refill(r.id<0 ? 40 : 16)})
      if (this.level > before) {
        this.p.hp = Math.min(HEARTS,this.p.hp+1)
        this.emit('rank',{x:r.x,y:r.y,level:this.level})
      }
      this.emit('save')
    }

    projectiles(dt) {
      const live = []
      for (const s of this.shots) {
        const travel = Math.max(0, dt - s.delay) * DART_SPEED
        s.delay = Math.max(0, s.delay - dt)
        if (s.delay > 0) {
          live.push(s)
          continue
        }
        const hit = this.trace(s)
        const step = Math.min(travel, hit.distance)
        s.x += step * s.dx
        s.y += step * s.dy
        s.flown = (s.flown || 0) + step
        if (travel < hit.distance) {
          if (s.x > -42 && s.x < 1578 && s.y > -42 && s.y < 1066) live.push(s)
          continue
        }
        // 同组飞刀可以击中不同目标，每个目标只结算一次。
        if (s.struck) {
          const target = hit.enemy || bells[hit.bell]
          if (s.struck.has(target)) continue
          s.struck.add(target)
        }
        if (hit.bell >= 0) {
          if (s.chord && (s.chord.hits & (1 << hit.bell))) continue
          this.bellGlow[hit.bell] = 0.86
          this.emit('bell', { ...bells[hit.bell], index: hit.bell })
          if (s.chord) {
            s.chord.hits |= 1 << hit.bell
            if (s.chord.hits === 3) return this.spawnBoss()
          } else this.message('只响了一声。停时，分别对准两只铃投刀。')
          continue
        }
        this.strike(hit.enemy, s)
        if (this.solved) return
      }
      this.shots = live
    }

    strike(target, s) {
      let damage = s.damage || 1
      if (target === this.boss && target.hp > BOSS_HEALTH/2) damage = Math.min(damage,target.hp-BOSS_HEALTH/2)
      if (target.shield) {
        if (!s.volley || ++s.volley.hits < 3) {
          this.emit('block', point(s.x, s.y))
          return
        }
        damage = 3
        target.shield = false
        this.emit('shatter', point(target.x, target.y))
      }
      target.hp -= damage
      target.flash = 0.15
      this.emit('hit', point(s.x, s.y))
      if (target === this.boss && target.hp === BOSS_HEALTH / 2) {
        target.shield = true
        target.attack = 1.8
        this.orbs = []
        this.lightning = null
        this.cooldown = 0
        this.emit('shield', point(target.x, target.y))
      }
      if (target.hp > 0) return
      this.emit('break', { ...target, large: target === this.boss })
      const {x,y} = target
      this.runes.push({x,y,fromX:x,fromY:y,toX:this.p.x,toY:this.p.y-53,id:target.id ?? -1,t:0,
        bend:x<this.p.x ? -58 : 58, duration:.45+Math.min(.32,dist(target,this.p)/2500)})
      if (target === this.boss) {
        this.boss = null
        this.lightning = null
        this.solve()
      } else {
        this.enemies = this.enemies.filter(e => e !== target)
        if (!this.wave) combat.deployment(this,true)
        else if (!this.enemies.length) {
          this.orbs = []
          this.lightning = null
          this.shots = []
        }
      }
    }
    spawnBoss() {
      this.awakened = true
      this.shots = []
      this.enemies = []
      this.orbs = []
      this.boss = { x: 768, y: GATE_Y, hp: BOSS_HEALTH, shield: false, phase: 0, age: 0, flash: 0, recover: 0, attack: 2.4, volley: 0, angle: 0 }
      this.emit('awaken')
      this.emit('save')
    }
    hurt(x, y) {
      if (this.p.immune > 0 || this.motion || this.solved || this.state !== 'play') return
      this.streak = 0
      this.p.hp--
      this.p.immune = 1.35
      this.emit('hurt', { x, y })
      if (this.p.hp <= 0) {
        this.state = 'dead'
        this.deaths++
        this.paused = false
        this.emit('defeat')
        this.emit('save')
      }
    }
    bossAttack(dt) {
      const chest = point(this.p.x, this.p.y - 45)
      const b = this.boss
      if (!b) return
      b.age += dt
      const enraged = b.hp <= BOSS_HEALTH / 2
      b.flash = Math.max(0, b.flash - dt)
      if (b.shield) return
      b.recover = Math.max(0, b.recover - dt)
      if (!b.recover) b.attack -= dt
      if (!b.recover && b.attack > 0.78) {
        b.phase += dt
        b.x = 768 + Math.sin(b.phase * 0.96) * 332
        const flight = 476 + Math.sin(b.phase * 1.83 - 0.47) * 147
        // 从门前腾云入场，绕开双铃中央。命中与绘制共用位置。
        const descent = Math.min(1,b.phase/1.12)
        b.y = GATE_Y + (flight - GATE_Y)*descent**3
        b.angle = Math.atan2(chest.y - b.y, chest.x - b.x)
      } else if (b.attack <= 0) {
        const n = enraged ? 2 : 1
        for (let i = -n; i <= n; i++) combat.shot(this,b,b.angle+i*.29,enraged ? 327 : 278,'storm')
        if (++b.volley % 2 === 0 || enraged) {
          if (b.volley % 2 === 0) combat.warn(this)
          const count = enraged ? 20 : 12
          for (let i=0; i<count; i++) {
            combat.shot(this,b,b.angle+(i+.5)*Math.PI*2/count, i%2 && enraged ? 215 : 174,'yin')
          }
        }
        b.attack = enraged ? 1.82 : 2.12
        this.emit('volley', point(b.x, b.y))
      }
    }

    walk(dt, input) {
      const p = this.p
      let dx = input.x || 0
      let dy = input.y || 0
      const keyboard = !!(dx || dy)
      if (keyboard) this.clearRoute()
      const distance = SPEED * dt
      if (this.path.length) {
        const target = this.path[this.path.length - 1]
        dx = target.x - p.x
        dy = target.y - p.y
      } else if (this.onArrival) {
        const callback = this.onArrival
        this.onArrival = null
        callback()
        return
      }
      p.moving = false
      if (!(dx || dy)) {
        if (this.path.length) this.path.pop()
        this.pushHold = 0
        return
      }
      if (this.log || (this.onBank() && dy < -0.5 && p.y <= 806)) {
        if (this.frost && this.aligned() && dy < -0.5 && Math.abs(dx) <= -dy) {
          this.jump()
          return
        }
        if (this.log) return
      }
      const dir = unit(dx, dy)
      const stride = keyboard ? distance : Math.min(distance, Math.hypot(dx, dy))
      const x = p.x + dir.x * stride
      const y = p.y + dir.y * stride
      const before = point(p.x, p.y)
      if (canWalk(this, x, p.y)) p.x = x
      if (canWalk(this, p.x, y)) p.y = y
      const moved = dist(before, p)
      p.moving = moved > 0.001
      p.walk += moved
      this.turn(dir)
      if (!keyboard && this.path.length) {
        if (dist(p, this.path[this.path.length - 1]) <= 0.05) this.path.pop()
        else if (!p.moving) this.clearRoute()
      }
      if (this.stage === 1 && !this.solved && !this.movingCrate && keyboard && moved < distance * 0.94) {
        const i = this.crates.findIndex((c, index) => {
          const r = rails[index]
          const across = index ? 'x' : 'y'
          const diff = c[r.axis] - p[r.axis]
          return Math.abs(c[across] - p[across]) < 58 && Math.abs(diff) < (index ? 68 : 89) && dir[r.axis] * Math.sign(diff) > 0.65
        })
        if (i >= 0) {
          this.pushHold += dt
          if (this.pushHold > 0.12) {
            this.pushHold = -0.24
            this.push(i)
          }
          return
        }
      }
      this.pushHold = 0
    }

    check() {
      if (!this.hasSand && dist(this.p, this.room.sand) <= 62) {
        this.sand |= 1 << this.stage
        this.p.hp = Math.min(HEARTS, this.p.hp + 1)
        this.emit('sand', { ...this.room.sand, text: this.room.memory })
        this.emit('save')
      }
      if (!this.solved && this.stage === 0 && dist(this.p, plate) < 62) this.solve()
      if (this.solved && dist(this.p, this.room.exit) < 64) this.next()
    }

    update(dt, input) {
      if (this.runes.length) combat.recall(this,dt)
      if (this.wave && !this.enemies.length && !this.runes.length) {
        this.state = this.wave === combat.waves.length ? 'won' : 'choose'
        this.emit(this.state)
        return
      }
      if (this.exitDelay > 0) {
        this.exitDelay = Math.max(0, this.exitDelay - dt)
        if (!this.exitDelay) {
          if (this.stage === rooms.length - 1) {
            this.state = 'won'
            this.emit('won')
          } else {
            this.stage++
            this.picked = 0
            this.init()
            this.emit('save')
          }
        }
        return
      }
      this.time += dt
      this.age += dt
      this.lift = Math.max(0, this.lift - dt)
      this.cooldown = Math.max(0, this.cooldown - dt)
      this.p.immune = Math.max(0, this.p.immune - dt)
      this.slideDelay = Math.max(0, this.slideDelay - dt)
      if (this.movingCrate) this.moveCrate(dt)
      const slideStart = this.motion?.kind === 'slide' ? combat.slideOffsets(this) : null
      if (this.motion) this.moveSpecial(dt)
      else this.walk(dt, input)
      if (input.aim) this.aimAt(input.aim)
      this.shotDelay -= dt
      if (!this.motion && input.fire) this.shoot()
      this.shotDelay = Math.max(0,this.shotDelay)
      if (this.p.moving || this.motion) this.engaged = true
      const recharge = Math.max(0,dt-this.rest)
      this.rest = Math.max(0,this.rest-dt)
      if (recharge && !this.runes.length && this.energy < combat.MP) {
        this.refill(recharge*6)
        const whole = Math.round(this.energy)
        if (Math.abs(this.energy-whole)<1e-8) this.energy = whole
      }
      if (this.frost) {
        this.frost -= dt
        if (this.frost < 1e-8) this.thaw()
      } else {
        this.clock += dt
        this.bellGlow = this.bellGlow.map(t => Math.max(0, t - dt))
        this.projectiles(dt)
        if (this.boss) this.bossAttack(dt)
      }
      if (!this.solved) combat.hazards(this,dt,slideStart)
      if (!this.motion && this.state === 'play') this.check()
    }

    step(seconds, input = {}) {
      if (this.state !== 'play' || this.paused || !Number.isFinite(seconds)) return
      let remaining = Math.min(seconds, 0.2)
      while (remaining > 1e-8 && this.state === 'play') {
        const dt = Math.min(remaining, 1 / 90)
        this.update(dt, input)
        remaining -= dt
      }
    }
  }
  const api = { Game, HEARTS, FREEZE, BOSS_HEALTH, SLIDE_COOLDOWN, SLIDE_DISTANCE, valid }
  if (typeof module !== 'undefined') module.exports = api
  else scope.Garden = api
})(globalThis)
