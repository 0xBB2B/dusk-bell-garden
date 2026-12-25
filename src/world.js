(function (scope) {
  'use strict'

  const point = (x, y) => ({ x, y })
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
  const rooms = [
    {
      name: '竹林别院', bg: 'garden', entrance: point(768, 913), exit: point(768, 255),
      sand: point(462, 388), memory: '竹叶悬在半空，只有怀表还在走。',
      clue: '沿着竹篱向下走。站到松土上，钻过去踩阴阳石。',
      paths: [[429,315,1350,866],[679,237,858,440],[682,836,850,993],[365,782,665,848],[935,477,1236,664]],
    },
    {
      name: '红魔馆书库', bg: 'archive', entrance: point(768, 922), exit: point(768, 252),
      sand: point(350, 546), memory: '旧书中夹着一页鼓谱，最后一拍空着。',
      clue: '先从下方把路口的书柜推到阴阳石上，再从左边推另一座。推错可以撤回。',
      paths: [[326,437,1204,663],[503,271,1036,451],[403,649,1048,807],[679,230,850,303],
        [693,778,839,992],[316,536,400,566]],
    },
    {
      name: '樱花神社', bg: 'river', entrance: point(768, 917), exit: point(768, 123),
      sand: point(322, 342), memory: '听见了，水声里藏着半声雷。',
      clue: '在南岸石板前等三根浮木排齐。刻度亮起时停住时间，再向上跳。',
      paths: [[381,804,985,988],[698,774,842,845],[161,787,398,932],[985,862,1244,977],
        [580,303,968,402],[290,323,1220,365],[690,34,846,387],[514,342,1030,379]],
    },
    {
      name: '朱漆钟楼', bg: 'tower', entrance: point(768, 922), exit: point(768, 313),
      sand: point(1301, 733), memory: '风雷鬼把最后一拍藏在了双铃里。',
      clue: '站到双铃之间的阴阳纹上，停住时间。分别瞄准左铃和右铃，各投一刀。两只铃都亮起时，恢复时间。',
      paths: [[144,362,1392,795],[506,780,1031,870],[619,851,927,994],[680,296,853,380],[248,321,1289,420]],
    }
  ]
  const burrows = [point(800, 646), point(970, 646)]
  const plate = point(1090, 552)
  const bells = [point(386, 449), point(1148, 449)]
  const rails = [
    { axis: 'x', fixed: 570, from: 488, to: 1048, step: 140, start: 628, goal: 1048 },
    { axis: 'y', fixed: 768, from: 362, to: 674, step: 104, start: 570, goal: 362 }
  ]
  const railPoint = (rail, n) => rail.axis === 'x' ? point(n, rail.fixed) : point(rail.fixed, n)
  const bank = point(768, 811)
  const north = point(768, 380)

  // 坐标以脚底为准，身体可以遮住后方的景物。
  function canWalk(g, x, y) {
    if (g.wave) return x>=135 && x<=1401 && y>=313 && y<=865
    if (!rooms[g.stage].paths.some(r => x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3])) return false
    if (g.stage === 0) {
      const hedge = x > 824 && x < 1347 && y > 384 && y < 747
      if (hedge && !(x >= 935 && x <= 1236 && y >= 477 && y <= 664)) return false
    }
    if (g.stage === 1) {
      if (g.crates.some(c => Math.abs(x - c.x) < 77 && Math.abs(y - c.y) < 58)) return false
    }
    if (g.stage === 3 && !g.awakened && !g.solved) {
      if (bells.some(b => Math.abs(x - b.x) < 107 && y > b.y + 12 && y < b.y + 112)) return false
    }
    return true
  }

  // 能直达就沿点击方向走到底，避免网格近似点越过终点导致最后一步掉头。
  function clearLine(g, from, to) {
    if (!canWalk(g, to.x, to.y)) return false
    const n = Math.ceil(dist(from, to) / 4)
    for (let i = 1; i < n; i++) {
      const x = from.x + (to.x - from.x) * i / n
      const y = from.y + (to.y - from.y) * i / n
      if (!canWalk(g, x, y)) return false
    }
    return true
  }

  // 绕过障碍时，斜向移动需要两边的相邻格都能通过。
  function route(g, goal) {
    if (clearLine(g, g.p, goal)) return [{ ...goal }]
    const side = 18
    const cols = 86
    const rows = 58
    const start = Math.round(g.p.y / side) * cols + Math.round(g.p.x / side)
    const ox = g.p.x - (start % cols) * side
    const oy = g.p.y - Math.floor(start / cols) * side
    const position = i => point((i % cols) * side + ox, Math.floor(i / cols) * side + oy)
    const prev = new Int32Array(cols * rows).fill(-1)
    prev[start] = start
    const queue = [start]
    let best = start
    let nearest = dist(g.p, goal)
    for (let j = 0; j < queue.length && nearest > side * 0.7; j++) {
      const from = queue[j]
      const { x, y } = position(from)
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const id = from + dy * cols + dx
        if (prev[id] !== -1) continue
        const nx = x + dx * side
        const ny = y + dy * side
        if (!canWalk(g, nx, ny)) continue
        if (dx && dy && (!canWalk(g, nx, y) || !canWalk(g, x, ny))) continue
        queue.push(id)
        prev[id] = from
        const d = Math.hypot(goal.x - nx, goal.y - ny)
        if (d < nearest) {
          nearest = d
          best = id
        }
      }
    }
    const path = []
    for (let id = best; id !== start; id = prev[id]) path.push(position(id))
    if (nearest <= side * 1.5 && canWalk(g, goal.x, goal.y)) {
      if (path.length > 1 && clearLine(g, path[1], goal)) path.shift()
      path.unshift({ ...goal })
    }
    return path
  }
  const api = { point, dist, clamp, rooms, burrows, plate, bells, bank, north, rails, railPoint, canWalk, route }
  if (typeof module !== 'undefined') module.exports = api
  else scope.GardenWorld = api
})(globalThis)
