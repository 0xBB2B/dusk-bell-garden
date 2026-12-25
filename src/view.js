(function (scope) {
  'use strict'
  const { rooms, bells, plate, burrows, rails, railPoint, clamp, dist } = scope.GardenWorld
  const pixels = scope.GardenPixels
  const combat = typeof module !== 'undefined' ? require('./combat.js') : scope.GardenCombat
  const TAU = Math.PI * 2
  const names = ['dusk', 'sakuya', 'action', 'motion', 'slide', 'objects', 'garden', 'archive', 'river', 'tower', 'oni', 'dawn', 'yokai']
  const props = {
    book: [57,56,282,342], bell: [381,41,314,354], log: [731,130,345,190], tile: [1120,77,288,287],
    knife: [30,523,325,110], watch: [422,400,242,323], sand: [809,448,198,258], heart: [1133,472,255,227],
    orb: [67,780,232,240], orbTurn: [416,780,237,240], koi: [724,791,354,209], seal: [1141,733,248,322]
  }
  // 轴心落在脚底，所有朝向和动作都以此对齐。
  const frames = {
    sakuya: {
      down: [[177,337], [540,337], [900,337], [1253,337]],
      right: [[182,689], [540,689], [904,684], [1257,689]],
      up: [[183,1058], [545,1060], [909,1055], [1255,1058]]
    },
    action: {
      down: [[183,340], [532,340], [897,339], [1256,309]],
      right: [[183,690], [518,688], [891,686], [1251,672]],
      up: [[185,1053], [531,1058], [885,1058], [1250,1037]]
    },
    slide: {
      down: [[182,328], [530,341], [895,341], [1250,325]],
      right: [[174,680], [522,674], [900,675], [1250,679]],
      up: [[180,1049], [516,1044], [880,1044], [1256,1049]]
    },
    motion: {
      down: [[177,338], [536,338], [897,338], [1246,338]],
      right: [[181,691], [523,691], [875,690], [1262,690]],
      up: [[181,1061], [536,1061], [899,1056], [1252,1059]]
    }
  }
  const cloth = { down: [0, 353], right: [353, 354], up: [707, 379] }
  const sprites = [[0,0,627,627],[627,0,627,627],[0,627,627,627],[627,627,627,627]]
  const aqua = '#9ee9ff'
  const sakura = '#ffd1e5'
  const random = i => (Math.sin(i * 238.129 + 51) + 1) * 0.5

  async function load() {
    const images = {}
    await Promise.all(names.map(async key => {
      const image = new Image()
      image.src = scope.GARDEN_ART?.[key] || 'assets/' + key + '.png'
      await image.decode()
      images[key] = image
    }))
    return images
  }

  // 先按小尺寸像素网格缓存动作帧，画面放大时保留清晰方块。
  function sheet(image, width, height) {
    if (!scope.OffscreenCanvas) return image
    const atlas = new scope.OffscreenCanvas(width,height)
    const c = atlas.getContext('2d')
    c.imageSmoothingEnabled = false
    c.drawImage(image,0,0,width,height)
    return atlas
  }

  function tint(image,color) {
    if (!scope.OffscreenCanvas) return image
    const copy=new scope.OffscreenCanvas(image.width,image.height)
    const c=copy.getContext('2d')
    c.drawImage(image,0,0)
    c.globalCompositeOperation='source-atop'
    c.fillStyle=color
    c.fillRect(0,0,image.width,image.height)
    return copy
  }

  function stamp(c, source, region, x, y, w, h, angle = 0, mirror = false) {
    c.save()
    c.translate(Math.round(x), Math.round(y))
    if (angle) c.rotate(angle)
    if (mirror) c.scale(-1, 1)
    c.drawImage(source, ...region, -w / 2, -h / 2, w, h)
    c.restore()
  }
  function disc(c, x, y, r, color, height = r) {
    c.beginPath()
    c.ellipse(x, y, r, height, 0, 0, TAU)
    c.fillStyle = color
    c.fill()
  }
  function ring(c, x, y, w, h, color, width = 2) {
    c.lineWidth = width
    c.strokeStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, TAU)
    c.stroke()
  }
  function glow(c, x, y, r, color, a = 1) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha *= a
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.restore()
  }
  function shine(c, x, y, r, color) {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const s = (i % 2 ? 0.28 : 1) * r
      c.lineTo(x + Math.cos(i * TAU / 8) * s, y + Math.sin(i * TAU / 8) * s)
    }
    c.fill()
  }
  function line(c, x1, y1, x2, y2, color, width) {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.stroke()
  }
  function dial(c, x, y, size, seconds, opacity, flat) {
    c.save()
    c.translate(x, y)
    c.scale(1, flat)
    c.globalAlpha *= opacity
    ring(c, 0, 0, size, size, aqua, 2)
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0
      const len = big ? 16 : 6
      line(c, 0, size - len, 0, size, big ? '#cbffd9' : '#7efcdb', big ? 4 : 1.4)
      c.rotate(TAU / 60)
    }
    c.rotate(-seconds * TAU / 6)
    line(c, 0, 11, 0, -size * 0.83, aqua, 3.5)
    disc(c, 0, 0, 7, '#dcffe2')
    c.restore()
  }
  function prop(c, image, name, x, y, w, h, angle, mirror) {
    stamp(c, image, props[name], x, y, w, h, angle, mirror)
  }
  function icon(canvas, image) {
    const id = canvas.dataset.icon
    const rect = props[id]
    const c = canvas.getContext('2d')
    const w = canvas.width, h = canvas.height
    if (id === 'knife') {
      prop(c,image,id,w*.43,h*.21,64,20,-.08)
      prop(c,image,id,w*.57,h*.5,74,22)
      return prop(c,image,id,w*.38,h*.79,60,19,.08)
    }
    const ratio = Math.min(w / rect[2], h / rect[3])
    prop(c, image, id, w/2, h/2, rect[2] * ratio, rect[3] * ratio)
  }

  class View {
    constructor(canvas, images, reduced = false) {
      this.canvas = canvas
      this.c = canvas.getContext('2d', { alpha: false })
      this.images = images
      this.figures = {}
      for (const key of Object.keys(frames)) this.figures[key] = sheet(images[key],304,228)
      this.tints = { stop:{}, slide:{} }
      if (!reduced) {
        for (const [name,image] of Object.entries(this.figures)) {
          if (name === 'slide') this.tints.slide[name]=tint(image,'#937bffa6')
          else this.tints.stop[name]=tint(image,'#719ffab8')
        }
      }
      this.echoes=[]
      this.stopPoint=null
      this.lastPose=null
      this.slidePreview=null
      this.oni = sheet(images.oni,300,300)
      this.yokai = sheet(images.yokai,160,120)
      this.props = images.objects
      this.reduced = reduced
      this.particles = []
      this.impacts = []
      this.rewards = []
      this.stepIndex = 0
      this.cast = 0
      this.shock = 0
      this.flash = 0
    }

    size(w, h) {
      if (this.canvas.width === w && this.canvas.height === h) return
      this.canvas.width = w
      this.canvas.height = h
    }

    cover(end, seconds) {
      const c = this.c
      const { width: w, height: h } = this.canvas
      const image = end ? this.images.dawn : this.images.dusk
      const ar = image.width / image.height
      const portrait = w <= h
      const H = portrait ? Math.max(w/ar, Math.min(h * 0.75, w * 1.43)) : Math.max(w/ar, h)
      const W = H * ar
      const x = portrait ? clamp(w * 0.55 - W * 0.758, w - W, 0) : (w - W) * 0.78
      const y = portrait ? 0 : (h - H) * 0.35
      c.fillStyle = '#100e20'
      c.fillRect(0, 0, w, h)
      c.drawImage(image, x, y, W, H)
      if (!this.reduced) {
        c.save()
        c.translate(x, y)
        c.scale(W / 1672, H / 941)
        pixels.blossoms(c, seconds, 19, 1672, 941, true)
        if (!end) {
          const glint = Math.max(0,Math.sin(seconds*2.2))**16
          if (glint > .05) shine(c,1008,443,glint*11,'#deefff')
        }
        c.restore()
      }
      const shade = portrait ? c.createLinearGradient(0, H*0.55, 0, H) : c.createLinearGradient(0, 0, w*0.63, 0)
      shade.addColorStop(0, portrait ? '#100e2000' : '#0c0b1d3d')
      shade.addColorStop(0.52, portrait ? '#100e2070' : (end ? '#171327a3' : '#150c2b54'))
      shade.addColorStop(1, portrait ? '#100e20' : '#140f1f00')
      c.fillStyle = shade
      c.fillRect(0, 0, w, h)
    }

    event(e) {
      if (e.type === 'room') {
        this.particles.length = 0
        this.impacts.length = 0
        this.rewards.length = 0
        this.echoes.length = 0
        this.lastPose = this.stopPoint = this.slidePreview = null
        this.stepIndex = 0
        this.shock = this.flash = this.cast = 0
      }
      if (e.type === 'throw') this.cast = .194
      if (e.type === 'absorb' || e.type === 'graze') {
        const last = this.rewards.find(r=>r.type===e.type && r.age<.26)
        if (last) {
          last.gain += e.gain
          last.heal ||= e.heal
          last.age = 0
        } else this.rewards.push({...e,age:0})
      }
      if (e.type === 'stop') {
        this.cast = 0
        this.stopPoint = e
      }
      if (e.type === 'hurt') this.shock = 0.33
      if (e.type === 'solve' || e.type === 'awaken') this.flash = 0.33
      if (this.reduced) return
      if (['hit','hurt','block','bell','shatter','slot'].includes(e.type)) {
        this.impacts.push({ ...e, age: 0 })
      }
      const burst = {
        hit: [11, '#ffae8d'], break: [39, sakura], bell: [24, aqua], slot: [19, aqua], land: [13, sakura],
        dig: [16, '#e6a06c'], sand: [36, sakura], solve: [39, aqua], stop: [22, aqua], hurt: [16, '#ff616c'],
        release: [22, '#b8fffc'], volley: [14, '#ff9dbc'], step: [4, '#edbe85'],
        shield: [23, aqua], shatter: [42, sakura], block: [8, '#aaf7ff'],
        graze:[12,'#8cf7ff'], absorb:[16,'#ffda62'], rank:[30,'#fffdaa'], slide:[10,'#baa8ff'],
        salvo:[5,'#ffa181']
      }[e.type]
      if (!burst) return
      for (let i = 0; i < burst[0]; i++) {
        const dir = Math.random() * TAU
        const foot = e.type === 'step'
        const v = foot ? 44 : 65 + Math.random() * (e.large ? 484 : 196)
        const life = foot ? .19 : 0.23 + Math.random() * (e.large ? 1.1 : 0.58)
        this.particles.push({ x: e.x, y: e.y, vx: Math.cos(dir)*v, vy: Math.sin(dir)*v - 55, life, max: life, color: burst[1], square: foot || i%2 })
      }
    }

    particlesAt(g,dt) {
      const c = this.c
      const step = Math.floor(g.p.walk/66)
      if (g.p.moving && step !== this.stepIndex) {
        this.stepIndex = step
        this.event({ type: 'step', x: g.p.x+(step%2 ? 11 : -11), y:g.p.y-4 })
      }
      this.impacts = this.impacts.filter(e => {
        e.age += dt
        if (e.age >= .26) return false
        pixels.impact(c,e)
        return true
      })
      this.particles = this.particles.filter(p => {
        p.life -= dt
        if (p.life <= 0) return false
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += 145 * dt
        const a = p.life/p.max
        c.globalAlpha = a
        if (p.square) pixels.dot(c,p.x,p.y,Math.ceil(6*a),p.color)
        else shine(c,p.x,p.y,3 + 7 * a,p.color)
        return true
      })
      c.globalAlpha = 1
    }

    platform(g) {
      const c = this.c, time = g.clock
      if (!this.reduced) pixels.ambient(c,g.stage,time)
      if (g.ringing) pixels.bellPath(c,g,this.reduced)
      if (g.stage === 0) {
        glow(c, plate.x, plate.y, 100, aqua, (g.solved ? .37 : .13) + .05 * Math.sin(time * 4))
        if (!g.solved) ring(c,plate.x-6,plate.y+3,39,38,'#b2e6f1a0',3)
        const hole = g.p.x >= 935 && g.p.x <= 1236 && g.p.y >= 477 && g.p.y <= 664 ? burrows[1] : burrows[0]
        if (!g.solved || hole === burrows[1]) {
          for (let i = 0; i < 6; i++) {
            const r = (time * .6 + i/6) % 1
            pixels.dot(c,hole.x+Math.sin(i*3.7)*29,hole.y-5-r*48,Math.round(6*Math.sin(r*Math.PI)),'#ffdbaf')
          }
          const a = .32 + .2 * Math.cos(time * 4)
          ring(c, hole.x, hole.y, 40, 14, 'rgba(255,224,157,' + a + ')')
        }
        for (let i = 0; i < 22; i++) {
          const x = random(i + 123) * 154
          const y = 430 + random(i + 124) * 252
          line(c,x,y,x + 9 + 9*Math.cos(time + i),y,'rgba(226,237,175,' + (.22+.2*Math.sin(time * 4 + i)) + ')',2)
        }
      }
      if (g.stage === 1) {
        for (const r of rails) {
          c.save()
          c.translate(r.axis === 'x' ? r.from : r.fixed, r.axis === 'x' ? r.fixed : r.from)
          if (r.axis === 'y') c.rotate(Math.PI/2)
          const len = r.to - r.from
          for (let i = 0; i <= len; i += r.step/2) {
            c.fillStyle = '#100d19'
            c.fillRect(i-8, -25, 16, 50)
            c.fillStyle = '#6a4540'
            c.fillRect(i-6,-23,12,45)
            c.fillStyle = '#c2babc'
            c.fillRect(i-3,-21,6,6)
            c.fillRect(i-3,16,6,5)
          }
          for (const offset of [-15,15]) {
            line(c,0,offset,len,offset,'#100e1b',11)
            line(c,0,offset-1,len,offset-1,'#706b78',7)
            line(c,0,offset-3,len,offset-3,'#ddd4d0',3)
          }
          c.restore()
          const slot = railPoint(r, r.goal)
          prop(c,this.props,'tile',slot.x,slot.y,104,86)
          glow(c,slot.x,slot.y,57,aqua,.25+.14*Math.sin(time*3))
        }
      }
      if (g.stage === 2) this.river(g)
    }
    river(g) {
      const c = this.c
      for (let i = 0; i < 2; i++) {
        const t = g.clock * .44 + i*3
        const x = (i ? 1220 : 302) + 191*Math.sin(t)
        const y = 566 + 58*Math.sin(t*1.91)
        c.globalAlpha = .62
        prop(c,this.props,'koi',x,y,102,46,Math.atan2(.45*Math.cos(t*1.91),Math.cos(t)))
      }
      c.globalAlpha = 1
      for (let i = 0; i < 77; i++) {
        const x = (i % 2 ? 1010 : 0) + random(i+40)*486 + Math.sin(i + g.clock * 2) * 17
        const y = 476 + random(i+103)*139
        line(c,x,y,x+random(i)*22,y,'rgba(158,208,234,' + (.2+.195*Math.cos(7*i+g.clock*2.1)) + ')',3)
      }
      if (!g.solved) {
        const ready = g.aligned()
        dial(c,768,584,171,g.frost ? g.frost : g.clock, g.frost ? .92 : ready ? .72 : .17, .94)
        if (ready) glow(c,768,584,218,aqua,.14)
        for (const q of g.logs()) {
          ring(c,q.x,q.y,80 + Math.sin(g.clock*5)*6,27,'#d3fcf67a')
          disc(c,q.x,q.y,78, '#0b1528bc',25)
          prop(c, this.props,'log',q.x,q.y - 11 + Math.sin(g.clock*5)*3,144,60)
          if (ready) shine(c,q.x + 58,q.y - 20,7, '#dcffe5')
        }
      }
    }
    door(g) {
      const c = this.c
      const p = g.room.exit
      if (!g.solved) return
      if (g.stage !== 2) {
        const base = [224, 238, 0, 293][g.stage]
        const width = [214, 188, 0, 174][g.stage]
        const height = [131, 166, 0, 136][g.stage]
        const x = 768-width/2
        const y = base-height
        const shade = c.createLinearGradient(0, y, 0, base)
        shade.addColorStop(0,'#0b0a16')
        shade.addColorStop(.62,'#222238')
        shade.addColorStop(1,'#596387')
        c.fillStyle = '#14101c'
        c.fillRect(x-4,y-4,width+8,height+8)
        c.fillStyle = shade
        c.fillRect(x,y,width,height)
        for (let i=0;i<4;i++) {
          c.fillStyle = ['#94abcb','#76819f','#556078','#42465e'][i]
          c.fillRect(x+2+i*6,base-i*11-5,width-4-i*12,4)
        }
        for(let n=0;n<8;n++) {
          const t = (g.clock*.56+n*.13)%1
          pixels.dot(c,x+12+random(n+4)*(width-24),base-t*height,4,aqua)
        }
        glow(c,768,base-37,82,aqua,.22)
        prop(c,this.props,'seal',768,base-height*.54+Math.sin(g.clock*2.5)*6,43,56)
      }
      const markY = p.y + (g.stage === 2 ? 181 : 58)
      for (let i=0;i<2;i++) {
        const y = markY + i*18 + 7*Math.sin(g.clock*4)
        line(c,748,y+13,768,y,'#bdffdc',6)
        line(c,768,y,788,y+13,'#bdffdc',6)
      }
    }

    actor(dir, atlas, col, x, y, alpha = 1, ghost = '') {
      const c = this.c
      const row = dir === 'left' ? 'right' : dir
      const [heel,bottom] = frames[atlas][row][col]
      const [sy,sh] = cloth[row]
      const sx = col * 362
      const image = ghost ? this.tints[ghost][atlas] : this.figures[atlas]
      const ratio = image === this.images[atlas] ? 1 : image.width/1448
      const scale = 124 / (row === 'right' ? 296 : 305)
      c.save()
      c.imageSmoothingEnabled = ratio === 1
      c.translate(Math.round(x), Math.round(y))
      if (dir === 'left') c.scale(-1, 1)
      c.globalAlpha = alpha
      c.drawImage(image,sx*ratio,sy*ratio,362*ratio,sh*ratio,Math.round((sx-heel)*scale),Math.round((sy-bottom)*scale),Math.round(362*scale),Math.round(sh*scale))
      c.restore()
    }

    // 记录已经画过的姿态，转弯后残影仍沿原路衰减。
    pose(g, dir, atlas, col, x, y, alpha=1) {
      if (!this.reduced) {
        const type = atlas === 'slide' ? 'slide' : g.frost ? 'stop' : ''
        const previous = this.lastPose
        const last = this.echoes.at(-1)
        if (type && previous?.type === type && g.age-previous.time < .18 &&
            Math.hypot(x-previous.x,y-previous.y)>1 &&
            (!last || last.type !== type || dist(last,previous) >= (type === 'slide' ? 30 : 35))) {
          this.echoes.push(previous)
        }
        this.lastPose = type ? { dir,atlas,col,x,y,type,time:g.age,life:type === 'slide' ? .24 : .58 } : null
        this.echoes = this.echoes.filter(e=>g.age-e.time < e.life)
        for (const e of this.echoes) {
          const strength = 1 - (g.age-e.time)/e.life
          this.actor(e.dir,e.atlas,e.col,e.x,e.y,.59*strength,e.type)
        }
      }
      this.actor(dir,atlas,col,x,y,alpha)
    }

    hero(g) {
      const c = this.c
      const { p, motion: m } = g
      const t = m?.t || 0
      const lift = m?.kind === 'jump' ? Math.round(73 * Math.sin(t * Math.PI)) : 0
      const x = p.x, y = p.y
      if (m?.kind === 'dig') {
        const depth = clamp(Math.min(t, 1-t)*3.8, 0, 1)
        disc(c,x,y,31,'#441b2a',11)
        if (depth < 1) {
          c.save()
          c.beginPath()
          c.rect(x-95,y-146,190,150)
          c.clip()
          this.pose(g,p.dir,'motion',2,x,y+112*depth)
          c.restore()
        }
        for (let i=0;i<12;i++) {
          const f = (i/12 + t*2) % 1
          c.fillStyle = ['#783331','#ca6b38','#ffbc70'][i%3]
          c.fillRect(Math.round(x+29*Math.sin(4*i)),Math.round(y-38*Math.sin(Math.PI*f)),9-f*6,7-f*5)
        }
        return
      }
      if (m?.kind === 'fall' && t < .52) {
        ring(c,x,y,14+t*160,10+t*64,'#cafafa',4)
        return
      }
      disc(c,x,y,38-lift*.15,'#1a102774',11-lift*.05)
      if (m?.kind === 'slide') {
        if (!this.reduced) pixels.skid(c,m,p)
        const frame = t<.15 ? 0 : t<.44 ? 1 : t<.81 ? 2 : 3
        return this.pose(g,p.dir,'slide',frame,x,y)
      }
      if (g.slideGuard) ring(c,x,y,47,14,'#c9bdffac',3)
      if (m?.kind === 'jump') return this.pose(g,p.dir,'action',3,x,y-lift)
      if (m?.kind === 'fall') return this.pose(g,p.dir,'motion',2,x,y)
      if (this.shock > .13) return this.pose(g,p.dir,'motion',3,x,y-3)
      const alpha = !this.reduced && p.immune > 0 ? .8 + .2*Math.cos(p.immune*18) : 1
      if (g.movingCrate) return this.pose(g,p.dir,'motion',1,x,y,alpha)
      if (this.cast) return this.pose(g,p.dir,'action',this.cast > .14 ? 0 : 1,x,y,alpha)
      if (g.lift > 0) return this.pose(g,p.dir,'sakuya',3,x,y,alpha)
      const stride = Math.floor(p.walk/33) % 4
      if (p.moving) return this.pose(g,p.dir,'sakuya',[0,1,0,2][stride],x,y-(stride%2)*2,alpha)
      const blink = !this.reduced && g.age % 3.72 > 3.56
      const breath = this.reduced ? 0 : Math.round(1.1+1.1*Math.sin(g.age*3))
      this.pose(g,p.dir,blink ? 'motion' : 'sakuya',0,x,y-breath,alpha)
    }
    propsAt(g) {
      const c = this.c
      const items = []
      if (g.stage === 1) {
        g.crates.forEach((pos, i) => {
          items.push([pos.y+12, () => {
            const inPlace = pos[rails[i].axis] === rails[i].goal
            disc(c,pos.x,pos.y+5,68,'#1c122e70',21)
            prop(c,this.props,'book',pos.x,pos.y-45,114,134)
            if (!this.reduced && g.movingCrate?.index === i) {
              for (let n=0;n<8;n++) {
                const phase = (g.movingCrate.t*2 + n/8) % 1
                const x = pos.x + (n%2 ? 1 : -1)*(36+36*phase)
                pixels.dot(c,x,pos.y+12-19*Math.sin(phase*Math.PI),5-Math.floor(4*phase),sakura)
              }
            }
            if (inPlace) {
              glow(c,pos.x,pos.y-86,82,aqua,.34)
              shine(c,pos.x,pos.y-87,17,'#caffde')
            } else if (dist(g.p,pos)<178) {
              const above = pos.y - 142 + 4 * Math.sin(g.age*4)
              c.save()
              c.translate(pos.x,above)
              c.rotate(i ? 0 : Math.PI/2)
              line(c,-13,6,0,-7,sakura,5)
              line(c,0,-7,13,6,sakura,5)
              c.restore()
            }
          }])
        })
      }
      if (g.ringing || (g.boss && g.bellGlow.some(t => t > 0))) {
        bells.forEach((b,i) => items.push([b.y+89, () => {
          const lit = g.bellGlow[i]
          c.save()
          if (g.boss) c.globalAlpha = lit
          disc(c,b.x,b.y+83,108,'#2410298c',20)
          if (lit && !this.reduced) {
            // 钟架固定，只让横梁下的铜铃摆动。
            c.save()
            c.beginPath()
            c.rect(b.x-106,b.y-152,212,250)
            c.rect(b.x-51,b.y-90,103,183)
            c.clip('evenodd')
            prop(c,this.props,'bell',b.x,b.y-27,201,239)
            c.restore()
            c.save()
            c.translate(b.x,b.y-90)
            c.rotate(Math.sin((.86-lit)*26)*lit*(i ? -.17 : .17))
            c.drawImage(this.props,458,124,161,270,-51,0,103,183)
            c.restore()
          } else prop(c,this.props,'bell',b.x,b.y-27,201,239)
          if (lit || g.markedBells[i]) {
            glow(c,b.x,b.y-12,141,aqua,.42)
            ring(c,b.x,b.y,70+(1-lit)*48,67+(1-lit)*48,'#ffeda8ad',3)
          }
          c.restore()
        }]))
      }
      if (!g.hasSand) {
        const a = g.room.sand
        items.push([a.y, () => {
          const y = a.y - 41 + Math.sin(g.clock * 3.3) * 7
          disc(c,a.x,a.y,24,'#200c2369',8)
          glow(c,a.x,y,63,'#ff7fa4',.39)
          prop(c,this.props,'sand',a.x,y,50,66)
          for (let i=0;i<4;i++) pixels.dot(c,a.x+Math.sin(g.clock+i*1.57)*34,y+Math.cos(g.clock+i*1.57)*32,5,sakura)
        }])
      }
      if (!g.boss && !g.frost) items.push([g.p.y,()=>this.hero(g)])
      items.sort((a,b)=>a[0]-b[0]).forEach(pair=>pair[1]())
    }

    spirits(g,shade) {
      const c = this.c
      for (const e of g.enemies) {
        const {x,y,kind,charge} = e
        const t = g.clock*6+e.phase
        if (e.arrival) {
          const r = 23+e.arrival*21
          ring(c,x,y,r,r,'#ff9bc8',4)
          prop(c,this.props,'seal',x,y,25,33)
          continue
        }
        if (charge) {
          const f = Math.max(0,1-charge/.68)
          const length = kind==='yin' ? 156 : 625
          c.save()
          c.setLineDash([10,13])
          for(const offset of combat.types[kind].spread){
            const a = e.angle+offset
            line(c,x,y,x+Math.cos(a)*length,y+Math.sin(a)*length,'rgba(255,153,125,'+(.4+.44*f)+')',3)
          }
          c.restore()
          glow(c,x,y,95,'#ff5340',.35+f*.3)
          ring(c,x,y,67-f*24,67-f*24,'#ffb071',3)
        }
        const frame = charge ? 3 : [0,1,2,1][Math.floor(t)%4]
        disc(c,x,y+50,30,'#160f296d',9)
        c.save()
        if (Math.hypot(g.p.x-x,g.p.y-57-y)<75) c.globalAlpha = .55
        if (shade) c.filter = 'brightness('+shade(x,y)+')'
        if (kind==='yin') {
          prop(c,this.props,Math.floor(t)%2 ? 'orbTurn' : 'orb',x,y,76,76,Math.floor(t*2)%3*Math.PI/6)
        } else {
          const row = kind==='flame' ? 0 : kind==='lantern' ? 1 : 2
          const w = this.yokai === this.images.yokai ? 362 : 40
          const size = [94,100,96][row]
          c.imageSmoothingEnabled = w===362
          stamp(c,this.yokai,[frame*w,row*w,w,w],x,y-(row===0 ? 9 : 0),size,size)
        }
        c.restore()
        if (e.flash) glow(c,x,y,65,sakura,.68)
        if (e.hp<e.max) {
          c.fillStyle = '#210e28'
          c.fillRect(Math.round(x)-24,Math.round(y)-56,48,8)
          c.fillStyle = '#ffd582'
          c.fillRect(Math.round(x)-22,Math.round(y)-54,44*e.hp/e.max,4)
        }
      }
    }

    rewardsAt(g,dt) {
      const c = this.c
      for (const r of g.runes) {
        glow(c,r.x,r.y,52,'#ffaf39',.5)
        pixels.rune(c,r,g.age,this.reduced)
      }
      c.save()
      c.font = 'bold 25px "PingFang SC","Microsoft YaHei",sans-serif'
      c.textAlign = 'center'
      c.lineWidth = 6
      c.lineJoin = 'round'
      c.strokeStyle = '#16142c'
      let n = 0
      this.rewards = this.rewards.filter(e=>{
        e.age += dt
        if (e.age>.76) return false
        const graze = e.type==='graze'
        const x = clamp(g.p.x+(graze ? -83 : 92),120,1416)
        const y = clamp(g.p.y-138-(this.reduced ? 0 : 38*e.age)-n++*31,120,950)
        const amount = e.gain ? '+'+Math.ceil(e.gain) : '满'
        const text = (graze ? '擦弹 ' : '灵力 ')+amount+(e.heal ? '  ♥+1' : '')
        c.fillStyle = graze ? '#80fbff' : '#ffdf6f'
        c.globalAlpha = clamp((.76-e.age)*5,0,1)
        c.strokeText(text,x,y)
        c.fillText(text,x,y)
        if (!this.reduced && e.age<.26) {
          const r = 30+e.age*180
          ring(c,g.p.x,g.p.y-45,r,r,c.fillStyle,4)
        }
        return true
      })
      c.restore()
    }

    creatures(g) {
      const c = this.c
      const shade = g.frost && this.stopPoint && !this.reduced &&
        pixels.stopWave(c,this.stopPoint,this.stopPoint.duration-g.frost)
      this.spirits(g,shade)
      const b = g.boss
      if (b) {
        const charge = b.attack <= .78
        const frame = charge ? 3 : [0,1,0,2][Math.floor(b.age*4.5) % 4]
        const size = 299*clamp(0.15 + b.age*2.6, 0, 1)
        disc(c,b.x,b.y+114,147,'#2511295b',36)
        if (charge) {
          const level = clamp(1 - b.attack/.78, 0, 1)
          const n = b.hp <= 9 ? 2 : 1
          for (let i=-n;i<=n;i++) {
            const a = b.angle + i * .29
            c.setLineDash([17,13])
            line(c,b.x,b.y,b.x+Math.cos(a)*1040,b.y+Math.sin(a)*1040,'rgba(255,178,151,' + (.22+.5*level) + ')',3)
            c.setLineDash([])
          }
          glow(c,b.x,b.y,244,'#f3527d',.34*level)
        }
        const part = this.oni === this.images.oni ? sprites[frame] : sprites[frame].map(n=>n*150/627)
        c.save()
        if (shade) c.filter = 'brightness('+shade(b.x,b.y)+')'
        c.imageSmoothingEnabled = this.oni === this.images.oni
        stamp(c,this.oni,part,b.x,b.y+[-2,-5,3,4][frame],size,size)
        c.restore()
        if (b.shield) {
          const aligned = g.linedShots
          const full = aligned >= 3 || g.shots.some(s => s.volley)
          const color = full ? sakura : aqua
          const radius = 174 + 3 * Math.sin(g.clock * 4)
          disc(c,b.x,b.y,radius,full ? '#92383735' : '#05597346')
          dial(c,b.x,b.y,radius-9,g.clock,.62,1)
          ring(c,b.x,b.y,radius,radius,'#172043',8)
          ring(c,b.x,b.y,radius,radius,color,3)
          for (let i=0;i<3;i++) {
            const lit = full || i < aligned
            const x = b.x+(i-1)*57
            const y = b.y-radius + (i===1 ? 0 : 10)
            disc(c,x,y,23,'#161933')
            ring(c,x,y,21,21,lit ? sakura : aqua,3)
            if (lit) glow(c,x,y,43,'#ffb83e',.64)
            shine(c,x,y,lit ? 19 : 12,lit ? '#fff9bd' : '#4e847e')
          }
        }
        if (b.flash > 0) glow(c,b.x,b.y,127,'#ffcd84',b.flash*4)
        if (!g.frost) this.hero(g)
      }
      if (g.frost) {
        if (g.lightning) pixels.thunder(c,g.lightning,this.reduced)
        this.blades(g)
        this.hero(g)
        pixels.secondsLeft(c,g)
      }
      for (const o of g.orbs) {
        if (!this.reduced) pixels.orb(c,o,g.clock)
        const hot = o.kind==='yin' || o.kind==='lantern'
        const color = hot ? '#ff892b' : '#ff4284'
        glow(c,o.x,o.y,41,color,.62)
        disc(c,o.x,o.y,17,'#52132f')
        disc(c,o.x,o.y,14,color)
        disc(c,o.x,o.y,9,'#ffefd9')
        disc(c,o.x-3,o.y-3,5,'#fff')
      }
      if (g.orbs.some(o=>Math.hypot(o.x-g.p.x,o.y-g.p.y+45)<160)) {
        const y = g.p.y-45
        ring(c,g.p.x,y,10,10,'#27142a',4)
        disc(c,g.p.x,y,8,'#fff')
        disc(c,g.p.x,y,5,'#ea385c')
        for (let i=0; i<12; i++){
          const a = i*TAU/12
          pixels.dot(c,g.p.x+Math.cos(a)*68,y+Math.sin(a)*68,4,'#97f9ffdc')
        }
      }
      if (this.slidePreview) pixels.slidePath(c,g.p,this.slidePreview)
      else pixels.sight(c,g,this.reduced)
      if (!g.frost) this.blades(g)
    }
    blades(g) {
      const c = this.c
      for (const s of g.shots) {
        if (s.delay > 0 && !s.chord) continue
        const missed = s.held && (g.ringing || g.boss || g.enemies.length) && g.trace(s).distance === Infinity
        const offset = s.offset && s.offset*Math.max(0,1-(s.flown || 0)/145)
        if (offset) {
          c.save()
          c.translate(Math.round(-s.dy*offset),Math.round(s.dx*offset))
        }
        pixels.blade(c,s,g.age,missed,this.reduced)
        if (s.held) glow(c,s.x,s.y,46,missed ? '#ff7686' : aqua,.4)
        if (s.held || s.delay > 0) prop(c,this.props,'knife',s.x,s.y,50,17,Math.atan2(s.dy,s.dx))
        if (offset) c.restore()
      }
    }
    render(g, dt) {
      const c = this.c
      this.cast = Math.max(0,this.cast-dt)
      this.flash = Math.max(0,this.flash-dt)
      this.shock = Math.max(0,this.shock-dt)
      c.save()
      if (this.shock && !this.reduced) {
        const offset = 12*this.shock
        c.translate(Math.sin(g.age*98)*offset,Math.cos(g.age*121)*offset)
      }
      c.drawImage(this.images[rooms[g.stage].bg],0,0,1536,1024)
      if (g.frost) {
        c.save()
        c.globalCompositeOperation = 'saturation'
        c.fillStyle = '#666666'
        c.fillRect(0,0,1536,1024)
        c.restore()
        c.fillStyle = '#120d1b35'
        c.fillRect(0,0,1536,1024)
        const v = c.createRadialGradient(768,512,190,768,512,900)
        v.addColorStop(0,'#1a192000')
        v.addColorStop(1,'#131224aa')
        c.fillStyle = v
        c.fillRect(0,0,1536,1024)
        if (g.stage !== 2) {
          dial(c,g.p.x,g.p.y-6,145,g.frost,.84,.58)
          glow(c,g.p.x,g.p.y,153,'#3ccfce',.18)
        }
      }
      this.platform(g)
      this.door(g)
      if (g.lightning && !g.frost) pixels.thunder(c,g.lightning,this.reduced)

      if (g.path.length) {
        const end = g.path[0]
        ring(c,end.x,end.y,18+3*Math.cos(g.age*5),11,'#e4ffe8ca',3)
        shine(c,end.x,end.y,10,aqua)
      }
      this.propsAt(g)
      this.creatures(g)
      this.particlesAt(g,dt)
      this.rewardsAt(g,dt)
      if (this.shock || this.flash) {
        c.fillStyle = this.shock ? 'rgba(209,33,60,' + this.shock*.79 + ')' : 'rgba(255,240,189,' + this.flash*.88 + ')'
        c.fillRect(0,0,1536,1024)
      }
      if (g.exitDelay || g.age < .42) {
        c.fillStyle = 'rgba(20,12,32,' + clamp(g.exitDelay ? 1 - g.exitDelay/.65 : 1 - g.age/.42,0,1) + ')'
        c.fillRect(0,0,1536,1024)
      }
      c.restore()
    }
  }
  scope.GardenView = { View, load, icon }
})(globalThis)
