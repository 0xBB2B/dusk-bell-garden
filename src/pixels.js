(function (scope) {
  'use strict'
  const { bells } = scope.GardenWorld
  const TAU = Math.PI * 2
  const ink = '#30172d'
  const cream = '#fffada'
  const gold = '#ffca63'
  const mint = '#91ffe2'
  const pink = '#ff788b'
  const chevron = ['.11....','.121...','.1231..','..1231.','...1231','..1231.','.1231..','.121...','.11....']
  const star = ['...1...', '...2...', '..121..', '1222221', '..121..', '...2...', '...1...']
  const leaves = [
    ['..........1','........123','......1223.','....12213..','...1213....','.1213......','11.........'],
    ['......1','.....13','....123','...123.','..123..','..13...','.13....','.3.....'],
    ['....','..13','..13','..23','.123','.23.','.13.','.3..'],
    ['.........11','....122233.','.122333....','33.........']
  ]
  const yin = [
    '.....11111.....', '...113333311...', '..13333322331..', '.1333332222331.',
    '.1333322222231.', '133332223322231', '133332223322231', '133333222222221',
    '133333333222221', '133323333322221', '.1332233332221.', '.1333333322221.',
    '..13333322221..', '...113222211...', '.....11111.....'
  ]
  const petals = [['..12','1232','232.','.2..'],['.12.','.23.','.22.','....'],['....','....','1221','....'],['....','..21','.232','.32.']]
  const flames = [
    ['..2..','..3..','.232.','.232.','..3..'],
    ['...2.','..2..','..32.','.232.','..3..'],
    ['.....','.2...','.32..','.232.','..3..']
  ]

  function sprite(c, rows, colors, x, y, grid) {
    const ox = Math.round(x - rows[0].length * grid / 2)
    const oy = Math.round(y - rows.length * grid / 2)
    for (let j=0; j<rows.length; j++) {
      for (let i=0; i<rows[j].length; i++) {
        const id = rows[j][i]
        if (id === '.') continue
        c.fillStyle = colors[id-1]
        c.fillRect(ox+i*grid, oy+j*grid, grid, grid)
      }
    }
  }

  function dot(c,x,y,r,color) {
    c.fillStyle = color
    c.fillRect(Math.round(x-r/2),Math.round(y-r/2),r,r)
  }

  function arrow(c, x, y, angle, color, size) {
    c.save()
    c.translate(Math.round(x), Math.round(y))
    c.rotate(angle)
    sprite(c, chevron, [ink,color,cream],0,0,size)
    c.restore()
  }

  function blossoms(c,time,count,w,h,portrait = false) {
    const t = Math.floor(time*20)/20
    const colors = ['#ffe8d7','#f8c3cd','#d57f98']
    for (let i=0;i<count;i++) {
      const a = i*13.77
      const x = (w + 347*i + t*(portrait ? 40 : 16) + 46*Math.sin(a+t*.97) + 14*Math.cos(t*2+a)) % w
      const y = (191*i + (i%3+2)*17*t) % h
      if (portrait && x > 1020 && x < 1410 && y > 100 && y < 440) continue
      const frame = (Math.floor(t*6)+i)%4
      sprite(c,petals[frame],colors,x,y,(portrait ? 4 : 3)+(i%3===0 ? 1 : 0))
    }
  }

  function paperLight(c,x,y,t,w,h) {
    const a = 13+Math.floor(6*Math.sin(5*t+x)+5*Math.sin(2*t+y))
    c.fillStyle = 'rgba(255,201,138,'+a/80+')'
    c.fillRect(x-w/2,y-h/2,w,h)
    c.fillRect(x-4,y-h/2-2,8,h+4)
  }
  function candle(c,x,y,t) {
    const n = (Math.floor(t*10+x*.8)+Math.floor(t*2))%3
    sprite(c,flames[n],[ink,'#ffbd47',cream],x,y-2,2)
    if (n === 1) dot(c,x+1,y-11,2,gold)
  }

  function ambient(c, stage, time) {
    const t = Math.floor(time*16)/16
    if (stage === 0) {
      for (let i=0; i<17; i++) {
        const x = (i*191+85+t*52+31*Math.sin(i*2+t*1.4)) % 1536
        const y = (113*i+t*(i%3+1)*23+11*Math.sin(t*2+i)) % 1024
        sprite(c,leaves[Math.floor(t*5+i*3)%4],['#677627','#b6b86d','#283a20'],x,y,i%4 ? 2 : 3)
      }
      paperLight(c,586,154,t,26,17)
      paperLight(c,947,154,t,26,17)
      paperLight(c,378,496,t,24,15)
      const drop = t*1.6%1
      dot(c,316,576+drop*21,4,'#ccd6bd')
      const r = Math.round(4+14*drop)
      c.fillStyle = '#befbd565'
      c.fillRect(321-r,599+Math.round(drop*5),r*2,2)
    } else if (stage === 1) {
      for (const x of [626,915]) {
        candle(c,x-21,108,t)
        candle(c,x,91,t)
        candle(c,x+21,108,t)
      }
      paperLight(c,1307,186,t,26,44)
      paperLight(c,206,844,t,36,57)
      for (let i=0;i<14;i++) {
        const x = 58+(i*37 + t*10)%207
        const y = x*.53 + 133+39*Math.sin(i+t*.4)
        dot(c,x,y,2+i%2,'#dfdef18c')
      }
    } else if (stage === 2) {
      blossoms(c,t,23,1536,1024)
      for(let i=0;i<3;i++) {
        const r = (t*1.1 + i/3)%1
        c.fillStyle = r < .65 ? '#bafbecab' : '#c2e8d34a'
        const width = Math.round(3+r*19)
        c.fillRect(1207-width,283+Math.round(r*13),width*2,2)
      }
      dot(c,1212,272+Math.round((t*4%1)*14),3,'#bbd4ed')
    } else {
      for(const x of [433,598,938,1105]) paperLight(c,x,175,t,26,38)
      // 两侧钟轮的铁齿交替反光。
      for(const [x,y,dir] of [[90,169,1],[1443,169,-1]]) {
        const segment = Math.floor(t*6)
        for(let i=0;i<3;i++){
          const a = dir*(segment-i)*Math.PI/8
          dot(c,x+Math.cos(a)*97,y+Math.sin(a)*97,6-i*2,i ? '#d6c4bd7a' : '#f8efec')
        }
      }
    }
  }
  function bellPath(c, g, reduced) {
    const y = bells[0].y + 53
    const time = reduced ? 0 : g.clock
    const color = g.inBellRow ? mint : gold
    // 阴阳纹在脚底，投射高度与两侧铃心对齐。
    for(const sign of [-1,1]){
      for (let i=0;i<10;i++) {
        const x = 768 + sign*(i*16+58)
        const lit = (i-Math.floor(time*9))%10 === 0
        dot(c,x,y,lit ? 7 : 4,lit ? cream : '#e4ad6794')
      }
      arrow(c,768+sign*125,y,sign>0 ? 0 : Math.PI,color,4)
      arrow(c,768+sign*145,y,sign>0 ? 0 : Math.PI,color,3)
    }
    c.save()
    c.translate(768, y)
    c.scale(1,.7)
    sprite(c,yin,[ink,g.inBellRow ? '#478ba0' : '#b34a58',cream],0,0,6)
    c.restore()
  }
  function sight(c,g,reduced) {
    if (g.solved || g.motion || !(g.boss || g.ringing || g.enemies.length)) return
    const ray = g.ray()
    const hit = g.trace(ray)
    const target = hit.enemy || bells[hit.bell]
    const t = reduced ? 0 : g.age
    const color = target ? mint : gold
    const ahead = (ray.dy < 0 ? 97 : 72) + 3*Math.round(Math.sin(t*7))
    if (g.frost) {
      const limit = Math.min(550,hit.distance)
      for(let i=ahead+23; i<limit; i+=19) {
        const x = ray.x+i*ray.dx, y = ray.y+i*ray.dy
        dot(c,x,y,6,'#18233a8f')
        dot(c,x,y,3,target ? '#c4fff6ef' : '#ffdc9ca6')
      }
    }
    if (!g.frost || !g.shots.some(s => s.held && Math.hypot(s.x - ray.x - ahead*ray.dx,s.y - ray.y - ahead*ray.dy) < 32)) {
      arrow(c,ray.x+ray.dx*ahead,ray.y+ray.dy*ahead,Math.atan2(ray.dy,ray.dx),color,4)
    }
    if (!g.frost) {
      for (const sign of [-1,1]) {
        const dx=ray.dx*ahead-ray.dy*22*sign, dy=ray.dy*ahead+ray.dx*22*sign
        dot(c,ray.x+dx,ray.y+dy,5,'#bdbfff')
      }
    }
    if (!target) return
    const radius = (target === g.boss ? 66 : 44) + Math.round(3*Math.sin(t*6))
    c.save()
    c.translate(Math.round(target.x),Math.round(target.y))
    for(let i=0;i<4;i++) {
      c.fillStyle = ink
      c.fillRect(radius-19,radius-5,21,7)
      c.fillRect(radius-5,radius-19,7,21)
      c.fillStyle = mint
      c.fillRect(radius-17,radius-3,17,4)
      c.fillRect(radius-3,radius-17,4,17)
      c.rotate(Math.PI/2)
    }
    c.restore()
  }

  function blade(c,s,t,missed,reduced) {
    c.save()
    c.translate(Math.round(s.x),Math.round(s.y))
    c.rotate(Math.atan2(s.dy,s.dx))
    if (s.held || s.delay > 0) {
      const d = reduced ? 11 : 11 + Math.floor(3*Math.cos(t*9+s.x+s.y))
      sprite(c,star,[missed ? pink : mint,cream],-7,-d,2)
      dot(c,5,d+1,4,missed ? pink : mint)
    } else {
      // 尾迹从刀柄向后展开，实际飞过的距离限制其长度。
      const length = Math.min(reduced ? 26 : 106,Math.round(s.flown || 0))
      const band = (size, y, h, color) => {
        const w = Math.min(size,length)
        c.fillStyle = color
        c.fillRect(-17-w,y,w,h)
      }
      if (!reduced) {
        band(106,-4,8,'#5251b85c')
        band(88,-5,10,'#7371df65')
        band(72,-4,8,'#7070de9c')
      }
      band(48,-4,8,'#8586ea')
      band(28,-3,6,s.struck ? '#b5bcff' : '#9dffe6e0')
      c.fillStyle = '#323960'
      c.fillRect(-20,-5,45,11)
      c.fillStyle = '#9192bd'
      c.fillRect(-22,-4,43,8)
      c.fillStyle = '#e0e4ff'
      c.fillRect(-14,-4,42,6)
      c.fillStyle = '#f7faff'
      c.fillRect(-5,-4,39,3)
      c.fillRect(5,-1,23,3)
      c.fillRect(1,2,19,2)
      for(let i=0;i<3;i++) {
        c.fillStyle = '#626389'
        c.fillRect(-17+7*i,0,3,4)
        c.fillStyle = '#f7faff'
        c.fillRect(-15+7*i,-4,3,4)
      }
    }
    c.restore()
  }

  function impact(c,e) {
    const t = Math.floor(e.age*26)/7
    const color = e.type === 'block' ? mint : e.type === 'hurt' ? pink : gold
    const rays = e.type === 'shatter' ? 16 : 8
    const size = e.type === 'shatter' ? 180 : 74
    for(let i=0;i<rays;i++) {
      const a = i*TAU/rays+.18
      const d = (i%2 ? .72 : 1)*size
      for(let n=0;n<4;n++) {
        const radius = (t*.88 + n*.07)*d
        dot(c,e.x+Math.cos(a)*radius,e.y+Math.sin(a)*radius,Math.ceil(8*(1-t)),n < 2 ? cream : color)
      }
    }
    if (t < .7) sprite(c,star,[color,cream],e.x,e.y,Math.ceil((1-t)*9))
  }

  function orb(c,o,t) {
    const a = Math.atan2(o.dy,o.dx)
    for(let i=0;i<3;i++) {
      const r = 17 + 8*i
      dot(c,o.x-r*Math.cos(a),o.y-r*Math.sin(a),9-i*2,i===0 ? '#ff5f8ccc' : '#ff689476')
    }
    for(let i=0;i<2;i++) {
      const v = Math.floor(t*16)*Math.PI/8+Math.PI*i
      dot(c,o.x+Math.cos(v)*21,o.y+Math.sin(v)*21,5,'#ffe6c9')
    }
  }

  const charm = [
    '...111...', '..14241..', '.1222221.', '.1233321.', '.1242421.',
    '.1233321.', '.1223221.', '.1333331.', '.1232321.', '.1223221.',
    '.1233321.', '.1223221.', '.1422241.', '..11111..'
  ]
  function rune(c,r,t,reduced) {
    c.save()
    const gold = '#ffda62'
    if (!reduced) {
      for(let i=1;i<13;i++) {
        const phase = Math.max(0,r.t-i*.014)
        const u = phase*phase
        const p = Math.sin(phase*Math.PI)
        const x = r.fromX + u*(r.toX-r.fromX) + p*r.bend
        const y = r.fromY + u*(r.toY-r.fromY) - p*86
        dot(c,x,y,12-i,i<4 ? '#fff6aa' : i<8 ? '#ffce62dd' : '#ff9b5aa8')
      }
    }
    c.translate(Math.round(r.x),Math.round(r.y))
    if (!reduced) {
      c.rotate(Math.sin(r.t*9)*.42)
      for(let i=0;i<4;i++){
        const a = t*8+i*TAU/4
        sprite(c,star,[gold,cream],29*Math.cos(a),32*Math.sin(a),i%2+1)
      }
    }
    sprite(c,charm,['#592338',gold,'#bf3531','#fffcea'],0,0,3)
    c.restore()
  }

  function skid(c,m,p) {
    const angle = Math.atan2(m.to.y-m.from.y,m.to.x-m.from.x)
    c.save()
    c.translate(Math.round(p.x),Math.round(p.y-5))
    c.rotate(angle)
    const distance = Math.hypot(p.x-m.from.x,p.y-m.from.y)
    for (let i=-1;i<=1;i++) {
      const w = Math.round(Math.min(distance,125-42*i*i)*(1-m.t*.45))
      c.fillStyle = i ? '#9873ec95' : '#bcdcffab'
      c.fillRect(5-w,12*i,w,3)
    }
    for(let i=0;i<16;i++) {
      const phase = (m.t*2.2+i*.307)%1
      const d = Math.min(distance,phase*153)
      const y = (5+17*Math.sin(phase*Math.PI))*(i%2 ? -1 : 1)
      dot(c,-d,y,Math.round((1-phase)*6),i%3 ? '#c0d8ff' : '#ffafd7')
    }
    c.restore()
  }

  function slidePath(c,from,to) {
    const dx=to.x-from.x, dy=to.y-from.y
    const n=Math.ceil(Math.hypot(dx,dy)/17)
    for(let i=2;i<n;i++) {
      dot(c,from.x+dx*i/n,from.y+dy*i/n,5,'#cfb5ff')
    }
    arrow(c,to.x,to.y,Math.atan2(dy,dx),n<1 ? pink : '#f0e3ff',4)
  }

  // 圆的边缘按像素行取整，画在场景与人物之间。
  function stopWave(c,origin,elapsed) {
    if (elapsed<0 || elapsed>=.74) return
    const {x,y} = origin
    const far = Math.hypot(Math.max(x,1536-x),Math.max(y,1024-y))
    const radius = 25+far*Math.min(1,elapsed/.46)
    c.save()
    c.beginPath()
    for(let row=0;row<1024;row+=5) {
      const span = radius*radius-(row-y)*(row-y)
      if (span<0) continue
      const half = Math.round(Math.sqrt(span)/5)*5
      c.rect(Math.round(x)-half,row,half*2,5)
    }
    c.clip()
    const strength = Math.min(1,(.74-elapsed)/.32)
    c.globalCompositeOperation = 'multiply'
    c.globalAlpha = .95*strength
    c.fillStyle = '#ff1013'
    c.fillRect(0,0,1536,1024)
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = .68*strength
    c.fillStyle = '#f62721'
    c.fillRect(0,0,1536,1024)
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = .84*strength
    c.lineWidth=6
    c.strokeStyle='#ff5240'
    c.beginPath()
    c.arc(x,y,radius-6,0,TAU)
    c.stroke()
    c.restore()
    // 按波前距离渐变，只降低圆内敌人的亮度。
    return (px,py) => {
      const depth = radius - Math.hypot(px-x,py-y)
      return .16 + .84*(1-strength*Math.max(0,Math.min(1,depth/75)))
    }
  }

  const digits = [
    [], [4,12,4,4,4,4,14], [14,17,1,6,8,16,31], [30,1,1,14,1,1,30],
    [2,6,10,18,31,2,2], [31,16,16,30,1,1,30], [7,8,16,30,17,17,14]
  ]
  function secondsLeft(c,g) {
    const rows=digits[Math.ceil(g.frost)]
    const x=Math.round(g.p.x-49)
    const y=Math.max(12,Math.round(g.p.y-166))
    for(const edge of [4,2,0]) {
      for(let j=0;j<7;j++) {
        c.fillStyle=edge===4 ? '#201932' : edge===2 ? '#f9e7ff' : j<3 ? '#7782ec' : '#d34992'
        for(let i=0;i<5;i++) {
          if(rows[j] & (16>>i)) c.fillRect(x+i*4-edge,y+j*4-edge,5+edge*2,5+edge*2)
        }
      }
    }
  }

  function thunder(c,storm,reduced) {
    const countdown = storm.left
    const phase = Math.floor(Math.max(0,1.3-countdown)*18)
    c.save()
    for(const x of storm.lanes) {
      if (countdown>0) {
        c.fillStyle = 'rgba(248,52,37,'+(.26-.13*countdown)+')'
        c.fillRect(x-42,182,84,815)
        for(let j=-1;j<=1;j+=2) {
          c.fillStyle = '#ff9270'
          c.fillRect(x+40*j-2,182,4,815)
          for(let i=0;i<8;i++) {
            const y = 190+i*100+(reduced ? 0 : phase%12*5)
            arrow(c,x+25*j,y,Math.PI/2,'#ffb769',2)
          }
        }
        sprite(c,charm,['#492133','#ff9270','#89212d','#fff9da'],x,195,4)
        continue
      }
      c.globalAlpha = Math.max(0,1+countdown*3.6)
      c.fillStyle = '#fd763667'
      c.fillRect(x-42,182,84,815)
      for(let i=0;i<104;i++) {
        const off = reduced ? 0 : Math.round(Math.sin(i*.86+phase*.62)+Math.cos(i*.29+phase)*2.6)*5
        const y = 178+i*8
        dot(c,x+off,y,42,'#ff7c30bd')
        dot(c,x+off,y,25,'#ffce4a')
        dot(c,x+off,y,15,'#ffffde')
        if (!reduced && i%9===0) sprite(c,star,[gold,cream],x+off+(i%2 ? 26 : -26),y,4)
      }
      c.globalAlpha = 1
    }
    c.restore()
  }

  scope.GardenPixels = { ambient, blossoms, bellPath, sight, blade, impact, orb, dot, rune, skid, slidePath, stopWave, secondsLeft, thunder }
})(globalThis)
