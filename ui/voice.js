// 语音播放：给她说的每条消息加一个喇叭，点了就合成并播放
(() => {
  'use strict'

  const container = document.getElementById('whale-chat-messages')
  if (!container) return

  const audio = new Audio()
  audio.preload = 'auto'

  let currentBtn = null
  let currentUrl = null

  function clearCurrent() {
    if (currentBtn) {
      currentBtn.classList.remove('is-playing')
      currentBtn.textContent = '🔊'
    }
    currentBtn = null
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl)
      currentUrl = null
    }
  }

  audio.addEventListener('ended', clearCurrent)
  audio.addEventListener('error', clearCurrent)

  async function play(btn, text) {
    if (currentBtn === btn && !audio.paused) {
      audio.pause()
      clearCurrent()
      return
    }

    audio.pause()
    clearCurrent()

    currentBtn = btn
    btn.classList.add('is-loading')
    btn.textContent = '…'

    try {
      const r = await fetch('/api/tts?text=' + encodeURIComponent(text), { cache: 'no-store' })
      if (!r.ok) throw new Error('HTTP ' + r.status)

      const blob = await r.blob()
      if (blob.size < 1000) throw new Error('音频太小')

      currentUrl = URL.createObjectURL(blob)
      audio.src = currentUrl
      btn.classList.remove('is-loading')
      btn.classList.add('is-playing')
      btn.textContent = '⏸'
      await audio.play()
    } catch (e) {
      btn.classList.remove('is-loading')
      btn.textContent = '⚠'
      btn.title = String(e.message || e)
      setTimeout(() => {
        if (btn.textContent === '⚠') btn.textContent = '🔊'
      }, 2500)
      clearCurrent()
    }
  }

  function attach(row) {
    if (row.dataset.voiceAttached) return
    const bubble = row.querySelector('.whale-chat__bubble')
    if (!bubble) return
    const text = (bubble.textContent || '').trim()
    if (!text) return

    row.dataset.voiceAttached = '1'

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'whale-chat__play'
    btn.textContent = '🔊'
    btn.title = '听她说这句'
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      play(btn, text)
    })

    bubble.appendChild(btn)
  }

  // 已有的消息
  container.querySelectorAll('.whale-chat__row--her').forEach(attach)

  // 之后新增的消息
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && n.classList && n.classList.contains('whale-chat__row--her')) {
          attach(n)
        }
      }
    }
  })
  obs.observe(container, { childList: true })
})()
