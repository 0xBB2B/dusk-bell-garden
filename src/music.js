(function (scope) {
  'use strict'
  const pitch = note => 440 * Math.pow(2, (note - 69) / 12)
  const chords = [
    [50, 57, 65, 69], [46, 53, 62, 65], [48, 55, 64, 67], [45, 52, 61, 64],
    [43, 50, 58, 65], [41, 48, 57, 64], [46, 53, 62, 69], [45, 52, 61, 67]
  ]
  const tune = [
    [81,0,77,0,76,0,74,72], [74,0,0,69,0,0,0,0], [76,0,72,0,67,0,72,74], [73,0,0,0,69,0,0,0],
    [70,0,74,0,77,0,79,0], [81,0,0,0,72,0,69,0], [70,0,74,0,77,0,88,86], [85,0,0,81,0,0,0,0]
  ]
  class Music {
    constructor(enabled) {
      this.enabled = enabled
      this.ctx = null
      this.next = 0
      this.beat = 0
    }

    unlock() {
      if (!this.enabled) return
      if (!this.ctx) {
        const Audio = scope.AudioContext || scope.webkitAudioContext
        if (!Audio) return
        try {
          this.ctx = new Audio()
          this.master = this.ctx.createGain()
          this.master.gain.value = .5
          this.master.connect(this.ctx.destination)
        } catch {
          this.ctx = null
          return
        }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    }

    toggle() {
      this.enabled = !this.enabled
      this.unlock()
      if (this.ctx) this.master.gain.setTargetAtTime(this.enabled ? .5 : 0, this.ctx.currentTime, .04)
      if (this.enabled) this.play('tick')
    }

    tone(freq, length, volume, type = 'sine', delay = 0, fall = 1, pan = 0) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return
      const c = this.ctx
      const start = c.currentTime + delay
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, start)
      if (fall !== 1) osc.frequency.exponentialRampToValueAtTime(freq * fall, start + length)
      gain.gain.setValueAtTime(.0001, start)
      gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(.014, length * .17))
      gain.gain.exponentialRampToValueAtTime(.0001, start + length)
      osc.connect(gain)
      if (pan && c.createStereoPanner) {
        const stereo = c.createStereoPanner()
        stereo.pan.value = pan
        gain.connect(stereo).connect(this.master)
      } else gain.connect(this.master)
      osc.start(start)
      osc.stop(start + length + .02)
    }

    bell(note, delay = 0, volume = .13, pan = 0) {
      const f = pitch(note)
      this.tone(f, 1.6, volume, 'sine', delay, 1, pan)
      this.tone(f * 2.006, .84, .3 * volume, 'sine', delay, .999, pan)
      this.tone(f * 3.01, .45, .14 * volume, 'sine', delay, 1, pan)
    }

    play(name, index) {
      if (!this.ctx || !this.enabled) return
      const t = (...args) => this.tone(...args)
      const roll = (notes, speed = .082) => notes.forEach((note, i) => this.bell(note, i * speed))
      switch (name) {
        case 'tick': t(780,.16,.1,'triangle',0,.75); break
        case 'start': roll([62,69,74,81],.105); break
        case 'bell': this.bell(index ? 76 : 69,0,.29,index ? .64 : -.64); break
        case 'land': t(118,.19,.17,'triangle',0,.45); break
        case 'sand': roll([81,86,93]); break
        case 'dig': for (let i=0;i<5;i++) t(135+i*16,.14,.13,'triangle',i*.064,.4); break
        case 'jump': t(345,.16,.09,'sine',0,1.78); break
        case 'fall': t(510,.48,.16,'sine',0,.22); break
        case 'throw':
          t(1420,.085,.066,'triangle',0,.25)
          if (index) {
            t(1580,.07,.035,'triangle',.034,.31,-.24)
            t(1210,.09,.04,'triangle',.074,.26,.24)
          }
          break
        case 'slide':
          t(325,.26,.13,'triangle',0,.21)
          t(863,.29,.051,'sine',.02,.13)
          t(147,.15,.08,'triangle',.23,.46)
          break
        case 'graze': t(830+index*94,.13,.086,'sine',0,1.42); break
        case 'absorb': this.bell(81,0,.082); this.bell(88,.05,.078); break
        case 'rank': roll([74,81,86,90,93]); break
        case 'salvo': t(510,.16,.052,'triangle',0,.36); break
        case 'wave': this.bell(57,0,.092); this.bell(69,.085,.072); break
        case 'warning': t(565,.35,.07,'sine',0,1.35); t(782,.35,.07,'sine',.18,1.35); break
        case 'thunder': t(155,.52,.24,'triangle',0,.15); t(765,.19,.073,'triangle',.015,.03); break
        case 'hit': t(115,.11,.19,'triangle',0,.55); t(530,.068,.07); break
        case 'block': t(872,.14,.055,'sine',0,.94); break
        case 'shield': roll([81,76,69],.12); break
        case 'shatter': roll([74,81,86,93],.043); break
        case 'break': roll([74,69,86]); break
        case 'hurt': t(248,.36,.19,'triangle',0,.21); break
        case 'push': t(83,.29,.16,'triangle',0,.58); t(137,.14,.07,'triangle',.16,.7); break
        case 'slot': roll([72,79]); break
        case 'undo': roll([74,69]); break
        case 'door': t(110,.73,.16,'triangle',0,1.5); break
        case 'solve': roll([69,74,77,81,86],.14); break
        case 'stop': t(1187,.59,.18,'sine',0,.24); this.bell(93,.12,.1); break
        case 'release': t(314,.4,.13,'sine',0,3.5); break
        case 'volley': t(410,.29,.15,'triangle',0,.44); break
        case 'awaken': t(153,.97,.18,'triangle',0,.48); roll([62,61,57],.13); break
        case 'defeat': roll([74,69,65,62],.24); break
        case 'won': roll([62,69,74,78,81,86,90],.22); break
      }
    }

    tick(game, end) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || game?.paused || game?.state === 'dead') return
      const now = this.ctx.currentTime
      const mode = end ? 'end' : game?.frost ? 'frozen' : game?.boss ? 'battle' : 'dusk'
      if (mode !== this.mode) {
        this.mode = mode
        this.next = now + .21
        if (mode === 'battle' || mode === 'end') this.beat = 0
      }
      if (now < this.next - .04) return
      const delay = Math.max(0, this.next - now)
      if (mode === 'frozen') {
        this.tone(1560,.1,.035,'sine',delay,.5)
        this.next = now + delay + (game.frost < 1.55 ? .25 : .5)
        return
      }
      const boss = mode === 'battle'
      const bar = (this.beat >> 3) % chords.length
      const tick = this.beat % 8
      const chord = chords[bar]
      const index = [0,1,2,1,3,1,2,1][tick]
      const f = pitch(chord[index] + (boss ? -5 : 0))
      this.tone(f, boss ? .47 : 1.21, tick === 0 ? .08 : .045, 'triangle', delay, 1, index%2 ? -.2 : .2)
      if (tick === 0 || (boss && tick % 2 === 0)) this.tone(pitch(chord[0]-12),1.45,.07,'sine',delay)
      const melody = tune[bar][tick]
      if (melody) this.bell(melody + (boss ? -5 : 0),delay,.054)
      this.next = now + delay + (boss ? .184 : .316)
      this.beat++
    }
  }

  scope.GardenMusic = Music
})(globalThis)
