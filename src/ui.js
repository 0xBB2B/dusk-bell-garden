(function (scope) {
  'use strict'
  const actions = { Space: 'time', KeyJ: 'shot', KeyK: 'slide', KeyE: 'use', KeyZ: 'undo' }
  const command = code => actions[code] || ''
  const duration = seconds => [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => ('' + n).padStart(2, '0')).join(':')
  const count = n => n.toString(2).split('1').length - 1
  const mapPoint = (area, x, y) => {
    const u = (x - area.left) / area.width
    const v = (y - area.top) / area.height
    return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { x: u * 1536, y: v * 1024 } : null
  }

  function guidance(g) {
    let goal, action = g.stage === 3 && !g.solved ? '' : '互动', prompt = ''
    const p = g.p
    const inside = g.stage === 0 && p.x >= 935 && p.x <= 1236 && p.y >= 477 && p.y <= 664
    if (g.wave) {
      goal = '第 '+g.wave+' / 5 轮　剩余 '+g.enemies.length
    } else if (g.solved && !inside) {
      goal = ['前往上方庭院门', '进入北面密门', '穿过鸟居', '推开钟楼大门'][g.stage]
      if (Math.hypot(p.x - 768, p.y - g.room.exit.y) < 127) prompt = action = '进入'
    } else if (g.stage === 0) {
      goal = inside ? (g.solved ? '从松土原路返回' : '踩下阴阳石') : '从松土下穿过竹篱'
      action = '潜行'
      if (g.tunnel >= 0 && (!inside || g.solved)) prompt = inside ? '钻出竹篱' : '钻过竹篱'
    } else if (g.stage === 1) {
      const hits = Number(g.crates[0].x === 1048) + Number(g.crates[1].y === 362)
      goal = '推书柜至阴阳石  ' + hits + ' / 2'
      action = '推柜'
      if (!g.movingCrate && g.crates.some(c => Math.hypot(c.x - p.x, c.y - p.y) < 114)) prompt = '沿轨道推柜'
    } else if (g.stage === 2) {
      action = '跳跃'
      if (g.log) goal = '继续跳到对岸  ' + g.log + ' / 3'
      else if (!g.onBank()) goal = '走到河岸中央'
      else if (g.frost) goal = g.aligned() ? '踏上浮木' : '解除停时，等浮木排齐'
      else goal = g.aligned() ? '浮木排齐了！停时' : '等待浮木排成一列'
      if (g.frost && g.aligned() && (g.onBank() || g.log)) prompt = '向前跳'
    } else if (g.boss) {
      goal = '走位击退风雷鬼'
      if (g.boss.shield) {
        goal = '停时投三刀破盾'
        if (g.frost) {
          const n = g.linedShots
          const action = g.trace(g.ray()).enemy ? '瞄准护盾' : '对准护盾'
          goal = n >= 3 ? '解除停时破盾' : action + '  ' + n + ' / 3'
        }
      } else if (g.frost) {
        goal = g.trace(g.ray()).enemy ? '按住投刀，解冻齐发' : '走位对准风雷鬼'
      }
    } else {
      const aimed = g.trace(g.ray()).bell
      const [left,right] = g.markedBells
      const name = aimed === 0 ? '左铃' : '右铃'
      if (left && right) goal = '解除停时，双铃齐鸣'
      else if (left || right) goal = '再投向' + (left ? '右铃' : '左铃') + '  1 / 2'
      else if (aimed >= 0) goal = '对准' + name + (g.frost ? '，投刀' : '，停时')
      else goal = g.inBellRow ? '瞄准一只铜铃' : '走到双铃之间'
    }
    return { goal, action, prompt: g.motion || g.exitDelay ? '' : prompt }
  }

  function tip(g) {
    if (g.wave) return '击退五轮妖怪。贴近红弹，避开弹心。用滑铲穿过密集弹幕，或停时换位躲雷。前四轮结束能选一张符卡。'
    if (g.solved && g.stage === 0 && g.p.x >= 935 && g.p.y >= 477 && g.p.y <= 664)
      return '走回竹篱内左下角的松土处，按互动钻出去，再向上走。'
    if (g.solved) return '通道已打开。走到上方发光的出口，即可前进。'
    if (g.boss?.shield) return '停时后瞄准风雷鬼投出至少三把飞刀。每对准一把就会亮起一颗星。三颗星都亮了，再恢复时间。'
    if (g.boss) return '边移动边瞄准风雷鬼，按住攻击连发。红色雷带亮起时横向滑铲，或停时走开。'
    return g.room.clue
  }
  const api = { command, duration, count, mapPoint, guidance, tip }
  if (typeof module !== 'undefined') module.exports = api
  else scope.GardenUI = api
})(globalThis)
