(function () {
  'use strict'
  const $ = id => document.getElementById(id)
  const { Game, HEARTS, FREEZE, BOSS_HEALTH, valid } = Garden
  const { MP, SLIDE_COST, waves, boons } = GardenCombat
  const { toPointer, TouchSticks, Pad } = GardenInput
  const { duration, count, command, guidance, mapPoint, tip } = GardenUI
  const app = $('app')
  const canvas = $('scene')
  const touch = matchMedia('(pointer: coarse)')
  const held = new Set()
  const buttons = Object.fromEntries([...document.querySelectorAll('[data-action]')].map(button => [button.dataset.action, button]))
  const sticks = new TouchSticks()
  const pad = new Pad()
  let padState = pad.read([])
  let cursor = null
  let device = touch.matches ? 'touch' : 'mouse'
  const aimPad = $('aimPad')
  const thumb = $('stick').querySelector('i')
  const progressKey = 'mzh.tan.save.v1'
  const musicKey = 'mzh.tan.sound'
  let saved = null
  let muted = false
  let memoryOnly = false
  try {
    const data = JSON.parse(localStorage.getItem(progressKey))
    if (valid(data)) saved = data
    muted = localStorage.getItem(musicKey) === 'off'
  } catch { memoryOnly = true }
  const music = new GardenMusic(!muted)

  let game, images, view
  let page = 'loading'
  let modal = ''
  let previous = ''
  let lastFocus = null
  let messageTime = 0
  let messageValue = ''
  let lastTick = 0
  let wasAligned = false
  let pointerFire = false
  let lastDraw = 0
  const text = (el, content) => {
    if (el.textContent !== content) el.textContent = content
  }

  function save() {
    if (page !== 'game' || !game || game.wave || game.state === 'won') return
    saved = game.save()
    try { localStorage.setItem(progressKey, JSON.stringify(saved)) } catch { memoryOnly = true }
  }

  function toast(value, seconds = 3.1) {
    if (value === messageValue && messageTime > 0.5) return
    messageValue = value
    $('toast').textContent = value
    $('toast').classList.add('on')
    messageTime = seconds
  }

  function silence() {
    const enabled = music.enabled
    $('sound').querySelector('use').setAttribute('href', enabled ? '#sound-on' : '#sound-off')
    $('sound').title = (enabled ? '静音' : '开启声音') + ' (M)'
    $('sound').setAttribute('aria-label', enabled ? '静音' : '开启声音')
    $('sound').setAttribute('aria-pressed', String(!enabled))
  }

  function layout() {
    if (!view) return
    if (page === 'game') {
      view.size(1536, 1024)
    } else {
      const unit = Math.min(devicePixelRatio || 1, 2, 2560 / Math.max(innerWidth, innerHeight))
      view.size(Math.round(innerWidth * unit), Math.round(innerHeight * unit))
    }
  }
  function changePage(name) {
    clearInput()
    closePanel()
    page = name
    app.className = name === 'game' ? 'playing' : name
    $('toolbar').hidden = false
    $('title').hidden = name !== 'title'
    $('ending').hidden = name !== 'ending'
    $('hud').hidden = $('pauseGame').hidden = $('hint').hidden = name !== 'game'
    if (name !== 'game') $('backdrop').style.backgroundImage = ''
    layout()
  }
  function title() {
    if (page === 'game') save()
    changePage('title')
    game = null
    $('start').textContent = saved ? '继续旅程' : '开始冒险'
    $('fresh').hidden = !saved
  }
  function start(fromSave, trial = false) {
    music.unlock()
    changePage('game')
    game = new Game(fromSave ? saved : null,trial)
    for (const canvas of document.querySelectorAll('.gems canvas')) canvas.hidden = canvas.dataset.icon !== (trial ? 'seal' : 'sand')
    music.play('start')
    events()
    refresh(0)
    save()
  }
  function finish() {
    changePage('ending')
    $('outcome').textContent = game.wave ? '百鬼退散' : '晨钟初响'
    if (game.wave) {
      $('epilogue').textContent = '第一百枚符文落入掌心。\n「到泡红茶的时间了。」'
      $('stats').textContent = '五轮全破　·　'+duration(game.time)+'　·　重试 '+game.deaths+' 次\n擦弹 '+game.grazes+'　·　符文 '+game.seals+' / 100'
      return
    }
    const collected = count(game.sand)
    const line = collected === 4 ? '咲夜把四枚时砂倒进了怀表。\n钟声落下，风雷鬼轻轻补上了最后一拍。' : '钟楼又走了。咲夜收起怀表。\n「还好，大小姐的红茶还没凉。」'
    $('epilogue').textContent = line
    $('stats').textContent = '时砂 ' + collected + ' / 4　·　' + duration(game.time) + '　·　倒下 ' + game.deaths + ' 次' +
      '\n擦弹 ' + game.grazes + '　·　符文 ' + game.seals + '　·　飞刀 Lv.' + game.level
    saved = null
    try { localStorage.removeItem(progressKey) } catch { memoryOnly = true }
  }

  function clearInput() {
    held.clear()
    pointerFire = false
    cursor = null
    sticks.clear()
    pad.clear()
    resetSticks()
    if (view) view.slidePreview = null
  }
  function closePanel() {
    if (!modal) return
    modal = ''
    $('veil').hidden = true
    if (game) game.paused = false
    clearInput()
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true })
    lastFocus = null
  }
  function dismiss() {
    if (modal === 'dead' || modal === 'choose') return
    if (modal === 'guide' && previous === 'pause') return panel('pause')
    closePanel()
  }
  function retry() {
    closePanel()
    game.retry()
    events()
    save()
  }
  function panel(name) {
    clearInput()
    previous = modal
    if (!modal) lastFocus = document.activeElement
    modal = name
    if (game) game.paused = true
    const info = $('panelBody')
    const list = $('panelActions')
    const heading = $('panelTitle')
    list.replaceChildren()
    $('veil').hidden = false
    $('dismiss').hidden = name === 'dead' || name === 'choose'
    list.classList.toggle('boons',name==='choose')
    const choice = (label, cb) => {
      const button = document.createElement('button')
      button.textContent = label
      button.className = list.childElementCount ? 'bare' : 'primary'
      button.addEventListener('click', cb)
      list.append(button)
    }
    if (name === 'guide') {
      heading.textContent = game?.wave ? '百鬼夜行' : game ? game.room.name : '操作说明'
      const cost = game?.slideCost || SLIDE_COST
      const heal = game?.perks.includes('tea') ? '三' : '六'
      const controls = device === 'pad' ? [
        ['左 / 右摇杆','移动 / 瞄准'], ['R1 / R2','按住投出三把飞刀'], ['L1 / L2','沿瞄准方向滑铲'],
        ['A / X','互动 / 停时或恢复'], ['B / Y','菜单返回 / 撤回推柜'], ['菜单 / 选择','暂停 / 操作提示']
      ] : device === 'touch' ? [
        ['左侧拖动','移动。轻点地面也能走过去'], ['右侧拖动','按住瞄准连发，也可拖动飞刀键'],
        ['滑铲','拖动选方向，松手发动，拖回中心取消'], ['停时','停住六秒，再点一次恢复'],
        ['互动','钻土、推柜、跳浮木'], ['撤回','撤回上一次推柜']
      ] : [
        ['WASD','移动，鼠标瞄准'], ['左键','按住投出三把飞刀'], ['右键','朝光标滑铲'],
        ['E / 空格','互动 / 停时六秒或恢复'], ['Z','撤回推柜'], ['Esc / H','暂停 / 操作提示']
      ]
      const note = '停时按住攻击可连续悬刀，不限数量，不耗 MP。灵力可自动回满。滑铲消耗 '+cost+' MP，短暂无敌。滑铲擦弹也能回 8 MP，穿过弹心不回能。连续擦弹'+heal+'次回一格体力，金符归身 +16 MP。'
      const extra = device === 'mouse' ? ' 也可按 J 投刀、K 滑铲。手柄用 R1/R2 攻击，L1/L2 滑铲。' : ''
      info.innerHTML = '<strong>' + (game ? tip(game) : '幻想乡的钟停在了暮色里。跟随十六夜咲夜，找到藏起钟声的妖怪。') + '</strong>' +
        '<dl>' + controls.map(([key,action])=>'<dt>'+key+'</dt><dd>'+action+'</dd>').join('') + '</dl><div class="note">' + note + extra + '</div>'
      choice(game ? '知道了' : '返回标题', dismiss)
    } else if (name === 'choose') {
      heading.textContent = '选择符卡'
      info.innerHTML = '<strong>第 '+game.wave+' 轮退治完成</strong>　·　符文 '+game.seals+' / 100<br>下一轮「'+waves[game.wave]+'」　·　体力回满'
      game.choices.forEach(({name,text},i)=>{
        choice('',()=>{
          closePanel()
          game.choose(i)
          music.play('slot')
          events()
          refresh(0)
        })
        const button = list.lastElementChild
        button.className = 'card'
        button.innerHTML = '<b>'+name+'</b><span>'+text+'</span>'
      })
      choice('回到标题',title)
    } else if (name === 'pause') {
      heading.textContent = '旅程暂停'
      const current = game.wave ? game.wave-1 : game.stage
      const rooms = game.wave ? waves : GardenWorld.rooms.map(room=>room.name)
      const route = rooms.map((name,i) => '<span class="' + (current===i ? 'here' : current>i ? 'past' : '') +
        '">' + name + (game.sand & 1<<i ? ' ◆' : '') + '</span>').join('')
      const memo = game.wave ? '挑战进度只在本局保留' : memoryOnly ? '当前环境只保留本次进度' : '已记住关卡和收集进度'
      const cards = boons.flat().filter(b=>game.perks.includes(b.key)).map(b=>b.name)
      info.innerHTML = '<div class="route">' + route + '</div>' +
        '擦弹 ' + game.grazes + '　·　符文 ' + game.seals + '　·　飞刀 Lv.' + game.level +
        (cards.length ? '<br><strong>'+cards.join(' · ')+'</strong>' : '') +
        '<br><small>' + duration(game.time) + '　' + memo + '</small>'
      choice('继续冒险', closePanel)
      choice('操作与提示', () => panel('guide'))
      choice(game.wave ? '重试本轮' : '重试本关', retry)
      choice('回到标题', title)
    } else if (name === 'dead') {
      heading.textContent = '怀表停下了'
      info.textContent = game.boss ? '双铃已经响过。停时后走到风雷鬼侧面，瞄准它再投刀。' : '横向滑铲避开落雷。擦过敌弹能回灵力，攒够 '+game.slideCost+' MP 就能再次滑铲。'
      choice(game.wave ? '重试第 '+game.wave+' 轮' : '再试一次', retry)
      choice('回到标题', title)
    } else {
      heading.textContent = '重新开始？'
      info.textContent = '新旅程会替换当前关卡与时砂记录。'
      choice('保留进度', closePanel)
      choice('从头开始', () => start(false))
    }
    $('panel').scrollTop = 0
    list.firstElementChild.focus({ preventScroll: true })
  }

  const roomIntro = [
    '滑铲擦过弹幕边缘，回 8 MP。穿过弹心只免伤。',
    '书柜能挡弹。先从下方向上推。',
    '木头排齐的一瞬间，按下怀表。',
    '停时后瞄准两只铜铃，各投一刀。'
  ]
  function events() {
    for (const e of game.drain()) {
      view.event(e)
      music.play(e.type, e.type === 'throw' ? e.fan : e.index)
      switch(e.type) {
        case 'room':
          wasAligned = false
          $('backdrop').style.backgroundImage = 'url("' + images[game.room.bg].src + '")'
          $('place').textContent = game.wave ? '百鬼夜行 · '+waves[game.wave-1] : game.room.name
          $('chapter').textContent = ['壹','贰','叁','肆','伍'][game.wave ? game.wave-1 : game.stage]
          const label = '滑铲回避，消耗 '+game.slideCost+' MP'
          buttons.slide.title = label
          buttons.slide.setAttribute('aria-label',label)
          text($('slideCost'),String(game.slideCost))
          if (game.wave) {
            toast(game.wave===1 ? '击退五轮妖怪。擦弹回能，滑铲避险。' : '第 '+game.wave+' 轮　·　'+waves[game.wave-1],2.3)
            break
          }
          toast(game.solved ? '通路已开启。' : game.boss ? '击退风雷鬼，夺回清晨。' : roomIntro[game.stage], 3.4)
          break
        case 'message': toast(e.text); break
        case 'save': save(); break
        case 'sand': toast('拾到时砂　·　' + e.text, 3.3); break
        case 'rank': toast('飞刀升至 Lv.' + e.level + '，连发更快。',1.8); break
        case 'wave': toast('新的妖怪正在现身。',1.25); break
        case 'stop':
          if (game.stage === 3) messageTime = 0
          break
        case 'awaken': toast('风雷鬼现身！走位对准它，按住飞刀连发。', 3); break
        case 'shield': toast('停时后正对护盾投三刀，点亮三颗星。', 4); break
        case 'shatter': toast('护盾碎了！', 1.3); break
        case 'solve': toast(['门锁亮了，从松土钻回去。','书柜归位，密门已开。','已抵达对岸，穿过鸟居。','朱门已开，去敲响晨钟。'][game.stage], 2.6); break
        case 'defeat': panel('dead'); break
        case 'choose': panel('choose'); break
        case 'won': finish(); break
      }
    }
  }
  function refresh(dt) {
    const guide = guidance(game)
    text($('goal'), guide.goal)
    text($('sand'), game.wave ? game.seals+'/100' : count(game.sand) + ' / 4')
    const timeLeft = game.frost
    const energy = $('energy')
    energy.classList.toggle('cool', !!game.cooldown)
    energy.classList.toggle('active', !!timeLeft)
    const fraction = timeLeft ? timeLeft / FREEZE : 1 - game.cooldown / game.windTime
    energy.firstElementChild.style.transform = 'scaleX(' + Math.max(0, fraction) + ')'
    text(energy.lastElementChild, timeLeft ? '停时 '+Math.ceil(timeLeft)+'秒 · '+game.heldCount+'刀' : '上弦 '+Math.ceil(game.cooldown)+' 秒')
    const life = $('health')
    const mana = $('mana')
    const value = Math.floor(game.energy)
    text($('level'),'Lv.'+game.level)
    if (mana.getAttribute('aria-valuenow') !== String(value)) {
      mana.setAttribute('aria-valuenow',String(value))
      mana.firstElementChild.style.transform = 'scaleX(' + value/MP + ')'
      text(mana.lastElementChild,value+' / '+MP)
    }
    buttons.slide.disabled = !game.canSlide
    buttons.slide.classList.toggle('hot',game.canSlide)
    buttons.slide.style.setProperty('--cooldown',game.slideDelay / game.slideCooldown)
    text(buttons.slide.querySelector('span'), game.energy < game.slideCost ? '差'+Math.ceil(game.slideCost-game.energy) : '滑铲')
    Array.from(life.children).forEach((icon, i) => icon.classList.toggle('lost', i >= game.p.hp))
    life.setAttribute('aria-label', '体力 ' + game.p.hp + ' / ' + HEARTS)
    buttons.undo.hidden = game.stage !== 1 || game.solved
    buttons.undo.disabled = !game.history.length
    buttons.time.disabled = !!game.cooldown
    buttons.time.classList.toggle('hot', !!timeLeft || (game.onBank() && game.aligned()) || !!game.boss?.shield)
    text(buttons.time.querySelector('span'), timeLeft ? '恢复' : '停时')
    buttons.use.hidden = !guide.action
    text(buttons.use.querySelector('span'), guide.action)
    buttons.use.classList.toggle('hot', !!guide.prompt)
    const sight = game.trace(game.ray())
    buttons.shot.classList.toggle('hot', !!sight.enemy || sight.bell >= 0)
    const tag = $('context')
    tag.hidden = !guide.prompt
    if (guide.prompt) {
      text(tag, (device === 'touch' ? '' : device === 'pad' ? 'A　' : 'E　') + guide.prompt)
      tag.style.left = Math.max(13, Math.min(87, game.p.x / 15.36)) + '%'
      tag.style.top = Math.max(12, (game.p.y - 146) / 10.24) + '%'
    }
    if (game.boss) $('boss').querySelector('i').style.transform = 'scaleX(' + game.boss.hp/BOSS_HEALTH + ')'
    $('boss').hidden = !game.boss
    $('hud').classList.toggle('fight', !!game.boss && game.p.y < 760)
    if (messageTime > 0) messageTime -= dt
    if (messageTime <= 0) $('toast').classList.remove('on')
    const ready = game.stage === 2 && !game.solved && game.aligned()
    if (ready && !wasAligned && game.onBank()) music.play('slot')
    wasAligned = ready
  }

  function useDevice(name) {
    if (app.dataset.device === name) return
    device = name
    app.dataset.device = $('hud').dataset.device = name
    const shortcuts = name === 'pad' ?
      { shot:'R1/R2',slide:'L1/L2',use:'A',undo:'Y',time:'X' } :
      { shot:'左键',slide:'右键',use:'E',undo:'Z',time:'空格' }
    for (const [id,key] of Object.entries(shortcuts)) text(buttons[id].querySelector('kbd'),key)
    if (name !== 'mouse') {
      cursor = null
      pointerFire = false
    }
  }

  function direction() {
    const active = (a, b) => Number(held.has(a) || held.has(b))
    const x = active('KeyD','ArrowRight') - active('KeyA','ArrowLeft')
    const y = active('KeyS','ArrowDown') - active('KeyW','ArrowUp')
    return sticks.left?.vector || padState.move || {x,y}
  }
  function aim() {
    return sticks.right?.vector || padState.aim || toPointer(game.p,cursor)
  }
  function act(id, vector) {
    if (page !== 'game' || modal || !game || !id) return
    if (id === 'slide' && !vector) vector = aim() || direction()
    if (id === 'slide' && game.energy < game.slideCost) {
      toast('滑铲还差 '+Math.ceil(game.slideCost-game.energy)+' MP',.85)
      return
    }
    game.act(id,vector)
  }
  function menuButtons() {
    const group = modal ? $('panelActions') : page === 'title' ? $('title') : $('ending')
    return Array.from(group.querySelectorAll('button:not([hidden])'))
  }
  function navigate(delta) {
    const list = menuButtons()
    const pos = list.indexOf(document.activeElement)
    list[pos < 0 ? 0 : (pos + delta + list.length) % list.length]?.focus()
  }
  function confirmMenu() {
    const list = menuButtons()
    const current = document.activeElement
    if (list.includes(current)) current.click()
    else list[0]?.click()
  }
  function pollPad() {
    let devices
    try { devices = navigator.getGamepads?.() } catch { devices = [] }
    if (!devices && pad.index === null) return
    padState=pad.read(devices)
    const { move,aim,fire,press,disconnected } = padState
    if (disconnected && device === 'pad') {
      useDevice(touch.matches ? 'touch' : 'mouse')
      pause()
      return
    }
    if (!move && !aim && !fire && !press.size) return
    useDevice('pad')
    if (modal || page !== 'game') {
      if (press.has('back') || (modal && (press.has('pause') || press.has('guide')))) dismiss()
      else if (press.has('use') || press.has('pause')) confirmMenu()
      else if (press.has('guide')) panel('guide')
      else if (press.has('prev') || press.has('next')) navigate(press.has('prev') ? -1 : 1)
      return
    }
    if (press.has('pause')) return pause()
    if (press.has('guide')) return panel('guide')
    if (aim) game.aimAt(aim)
    for (const id of ['time','slide','use','undo']) {
      if (press.has(id)) act(id,aim || move)
    }
  }
  function pause() {
    if (page !== 'game' || modal || game.state !== 'play') return
    save()
    panel('pause')
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen()?.catch(() => {})
    else if (document.fullscreenEnabled) app.requestFullscreen().catch(() => {
      if (page === 'game') toast('当前窗口无法切换全屏')
    })
  }
  function keyDown(event) {
    const k = event.code
    if (page === 'loading' || event.ctrlKey || event.metaKey || event.altKey) return
    useDevice('mouse')
    if (k === 'KeyM' || k === 'KeyF') {
      if (!event.repeat) (k === 'KeyM' ? $('sound') : $('fullscreen')).click()
      return
    }
    if (modal || page !== 'game') {
      if (k === 'Escape' || (modal && (k === 'KeyH' || k === 'KeyP'))) {
        if (modal && !event.repeat) dismiss()
      } else if (['ArrowDown','ArrowUp','KeyW','KeyS'].includes(k) || (modal && k === 'Tab') ||
        (modal==='choose' && ['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(k))) {
        const delta = ['ArrowUp','KeyW','ArrowLeft','KeyA'].includes(k) || (k === 'Tab' && event.shiftKey) ? -1 : 1
        navigate(delta)
      } else if (k === 'Space' || k === 'Enter') {
        if (!event.repeat) confirmMenu()
      } else if (k === 'KeyH' && page === 'title') panel('guide')
      else return
      event.preventDefault()
      return
    }
    if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(k) ||
        command(k) || ['Escape','KeyP','KeyH','Enter'].includes(k)) {
      event.preventDefault()
      if (event.repeat) return
      if (k === 'KeyJ' || k === 'KeyK') cursor = null
      held.add(k)
      game.turn(direction())
      if (k === 'Escape' || k === 'KeyP') pause()
      else if (k === 'KeyH') panel('guide')
      else act(k === 'Enter' ? 'use' : command(k))
    }
  }
  function resetSticks() {
    if (!sticks.left) {
      thumb.style.transform = ''
      $('stick').style.transform = ''
    }
    if (!sticks.right) {
      aimPad.hidden = true
      buttons.shot.classList.remove('dragging')
      buttons.slide.classList.remove('dragging')
    }
  }
  function playfield(target) {
    return target === canvas || target === $('backdrop') || target === $('frame') || target === app
  }
  function touchStart(e) {
    if (page !== 'game' || modal || e.pointerType === 'mouse') return
    const target = e.target
    const button = target.closest('[data-action]')
    const left = target.closest('#stick')
    if (!left && !button && !playfield(target)) return
    const kind = button ? button.dataset.action : left || e.clientX < innerWidth/2 ? 'move' : 'shot'
    if (button && (button.disabled || !['shot','slide'].includes(kind))) return
    e.preventDefault()
    useDevice('touch')
    const origin = left?.getBoundingClientRect()
    const x = origin ? origin.left+origin.width/2 : e.clientX
    const y = origin ? origin.top+origin.height/2 : e.clientY
    const s = sticks.begin(kind,e.pointerId,x,y)
    if (!s) return
    s.field = !button && !left
    s.start = performance.now()
    app.setPointerCapture(e.pointerId)
    if (kind === 'move') {
      const b = $('stick').getBoundingClientRect()
      $('stick').style.transform = 'translate('+(x-b.left-b.width/2)+'px,'+(y-b.top-b.height/2)+'px)'
    } else {
      aimPad.style.left = x+'px'
      aimPad.style.top = y+'px'
      aimPad.classList.toggle('slide',kind==='slide')
      buttons[kind].classList.add('dragging')
    }
    touchMove(e)
  }
  function touchMove(e) {
    const s = sticks.drag(e.pointerId,e.clientX,e.clientY)
    if (!s) return
    const v = s.vector
    const left = s.kind === 'move'
    const tip = left ? thumb : aimPad.firstElementChild
    const size = left ? 70 : 94
    tip.style.transform = v ? 'translate('+v.x*size+'%,'+v.y*size+'%)' : ''
    if (left) {
      if (v && !sticks.right?.vector) game.turn(v)
    } else {
      aimPad.hidden = !s.moved
      if (v) game.aimAt(v)
      if (v && s.kind === 'shot' && !s.fired) {
        act('shot',v)
        s.fired = true
      }
    }
  }
  function touchEnd(e) {
    const s = sticks.end(e.pointerId,e.type !== 'pointerup')
    resetSticks()
    if (!s || modal || page !== 'game') return
    if (s.kind === 'slide') act('slide',s.vector)
    else if (s.field && !s.moved && !s.fired) {
      const pos = mapPoint(canvas.getBoundingClientRect(),s.x,s.y)
      if (pos) game.tap(pos.x,pos.y)
    } else if (s.kind === 'shot' && !s.fired) act('shot',s.vector)
  }
  function mouseAim(e) {
    if (page !== 'game' || modal || (!playfield(e.target) && !pointerFire)) return
    const area = canvas.getBoundingClientRect()
    useDevice('mouse')
    cursor = {x:(e.clientX-area.left)*1536/area.width,y:(e.clientY-area.top)*1024/area.height}
  }
  function mouseDown(e) {
    if (page !== 'game' || modal || !playfield(e.target) || (e.button !== 0 && e.button !== 2)) return
    e.preventDefault()
    mouseAim(e)
    if (e.button === 2) act('slide',aim())
    else {
      pointerFire = true
      act('shot',aim())
    }
  }
  function combatInput(t) {
    const right = sticks.right
    const vector = aim()
    if (right?.kind === 'shot' && !right.field && !right.fired && t-right.start >= 100) right.fired = true
    const dragFire = right?.kind === 'shot' && right.fired && (!right.moved || right.vector)
    view.slidePreview = right?.kind === 'slide' && right.vector && game.canSlide ? game.travelEnd(right.vector,Garden.SLIDE_DISTANCE) : null
    return { ...direction(), aim:vector, fire:pointerFire || held.has('KeyJ') || padState.fire || dragFire }
  }
  function connect() {
    $('sound').onclick = () => {
      music.toggle()
      silence()
      try { localStorage.setItem(musicKey, music.enabled ? 'on' : 'off') } catch { memoryOnly = true }
    }
    $('start').onclick = () => start(!!saved)
    $('trial').onclick = () => start(false,true)
    $('fresh').onclick = () => panel('new')
    $('endTitle').onclick = title
    $('again').onclick = () => start(false,!!game.wave)
    $('hint').onclick = $('guide').onclick = $('objective').onclick = () => panel('guide')
    $('pauseGame').onclick = pause
    $('dismiss').onclick = dismiss
    $('context').onclick = () => act('use')
    $('fullscreen').onclick = full
    $('fullscreen').hidden = !document.fullscreenEnabled
    $('veil').onclick = e => { if (e.target === $('veil')) dismiss() }
    useDevice(device)
    Object.entries(buttons).forEach(([id,b]) => {
      if (id !== 'shot' && id !== 'slide') b.onclick = () => act(id)
      else {
        b.onpointerdown = e => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return
          cursor = null
          if (id === 'shot') pointerFire = true
          act(id)
        }
        b.onclick = e => { if (!e.detail) act(id) }
      }
    })
    app.addEventListener('pointerdown',touchStart)
    app.addEventListener('pointermove',touchMove)
    for (const type of ['pointerup','pointercancel','lostpointercapture']) app.addEventListener(type,touchEnd)
    app.addEventListener('mousemove',mouseAim)
    app.addEventListener('mousedown',mouseDown)
    app.addEventListener('contextmenu',e=>{ if (page==='game' && !modal) e.preventDefault() })
    window.addEventListener('mouseup',e=>{ if (e.button===0) pointerFire=false })
    window.addEventListener('keydown',keyDown)
    window.addEventListener('keyup',e => held.delete(e.code))
    window.addEventListener('resize',layout)
    window.addEventListener('blur', () => { clearInput(); pause() })
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { clearInput(); pause() }
      lastTick = performance.now()
    })
    document.addEventListener('pointerdown', () => music.unlock(), { passive: true })
  }

  function draw(t) {
    const seconds = t / 1000
    const dt = Math.max(0, Math.min((t - lastTick)/1000, 0.08))
    lastTick = t
    pollPad()
    if (page === 'game' && !modal) {
      game.step(dt,combatInput(t))
      events()
      if (page === 'game') {
        view.render(game, dt)
        refresh(dt)
      }
    }
    if (page !== 'game' && t - lastDraw >= 32) {
      view.cover(page === 'ending',seconds)
      lastDraw = t
    }
    music.tick(game, page === 'ending')
    requestAnimationFrame(draw)
  }
  async function boot() {
    images = await GardenView.load()
    view = new GardenView.View(canvas, images, matchMedia('(prefers-reduced-motion: reduce)').matches)
    for (let i = 0; i < HEARTS; i++) $('health').append(document.createElement('i'))
    const portrait = $('portrait').getContext('2d')
    portrait.imageSmoothingQuality = 'high'
    portrait.drawImage(images.sakuya, 89, 18, 176, 176, 0, 0, 72, 72)
    document.querySelectorAll('[data-icon]').forEach(s => GardenView.icon(s, images.objects))
    connect()
    silence()
    title()
    view.cover(false, 0)
    $('loading').hidden = true
    lastTick = performance.now()
    requestAnimationFrame(draw)
  }
  boot().catch(err => {
    console.error(err)
    $('loadText').textContent = '美术文件没有载入。请打开完整的《暮钟花庭》单文件版，或保持 assets 文件夹与 index.html 在一起。'
    $('reload').hidden = false
    $('reload').onclick = () => location.reload()
  })
})()
