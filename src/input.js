(function (scope) {
  'use strict'

  function vector(x,y,dead) {
    const n = Math.hypot(x,y)
    return n > dead ? { x:x/n, y:y/n } : null
  }

  // 画布上的指针和飞刀使用同一个出手点。
  function toPointer(player, target) {
    return target && vector(target.x-player.x,target.y-player.y+53,4)
  }

  class TouchSticks {
    constructor() { this.clear() }
    clear() { this.left = this.right = null }
    begin(kind,id,x,y) {
      const hand = kind === 'move' ? 'left' : 'right'
      if (this[hand]) return null
      const stick = { kind,id,x,y,vector:null,moved:false }
      this[hand] = stick
      return stick
    }
    drag(id,x,y) {
      const stick = this.left?.id === id ? this.left : this.right
      if (stick?.id !== id) return null
      let dx=x-stick.x, dy=y-stick.y
      if (stick.kind === 'move') {
        if (Math.abs(dx)<Math.abs(dy)*.23) dx=0
        if (Math.abs(dy)<Math.abs(dx)*.23) dy=0
      }
      stick.vector = vector(dx,dy,6)
      if (stick.vector) stick.moved = true
      return stick
    }
    end(id,cancel=false) {
      const hand = this.left?.id === id ? 'left' : 'right'
      const stick=this[hand]
      if (stick?.id !== id) return null
      this[hand]=null
      if (cancel || (stick.moved && !stick.vector)) return null
      return stick
    }
  }

  const keys = ['use','back','time','undo','slide','shot','slide','shot','guide','pause','','','prev','next','prev','next']

  class Pad {
    constructor() {
      this.index=null
      this.down=new Set()
      this.muteFire=false
    }
    clear() {
      // 按住肩键打开菜单时，返回游戏后要先松手才能继续射击。
      this.muteFire=this.down.has('shot')
    }
    read(devices) {
      const pads = Array.from(devices || []).filter(p=>p && p.connected!==false && p.axes.length>=4)
      const pad = pads.find(p=>p.index===this.index) || pads[0]
      const disconnected = this.index!==null && this.index!==pad?.index
      const output = {move:null,aim:null,fire:false,press:new Set(),disconnected}
      this.index=pad?.index ?? null
      if (disconnected) this.muteFire=true
      if (!pad) return output
      output.move=vector(pad.axes[0],pad.axes[1],.21)
      output.aim=vector(pad.axes[2],pad.axes[3],.22)
      const down=new Set()
      keys.forEach((name,i)=>{
        const b=pad.buttons[i]
        if (name && b && (b.pressed || b.value > (this.down.has(name) ? .15 : .3))) down.add(name)
      })
      const axis = Math.abs(pad.axes[1]) >= Math.abs(pad.axes[0]) ? pad.axes[1] : pad.axes[0]
      if (Math.abs(axis)>.58) down.add(axis<0 ? 'prev' : 'next')
      for (const name of down) if (!this.down.has(name)) output.press.add(name)
      this.down=down
      if (!down.has('shot')) this.muteFire=false
      output.fire=down.has('shot') && !this.muteFire && !disconnected
      return output
    }
  }

  const api={toPointer,TouchSticks,Pad}
  if (typeof module !== 'undefined') module.exports=api
  else scope.GardenInput=api
})(globalThis)
