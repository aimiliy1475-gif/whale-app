// 错误浮层：把手机上浏览器的报错显示在页面顶部
(() => {
  'use strict'

  const box = document.createElement('div')
  box.id = 'err-overlay'
  box.style.cssText = [
    'position:fixed',
    'left:0',
    'right:0',
    'top:0',
    'z-index:99999',
    'background:rgba(140,20,20,0.95)',
    'color:#fff',
    'padding:10px 12px',
    'font:12px/1.5 ui-monospace,monospace',
    'white-space:pre-wrap',
    'word-break:break-all',
    'max-height:45vh',
    'overflow:auto',
    'display:none',
  ].join(';')

  function show(label, detail) {
    box.style.display = 'block'
    const line = document.createElement('div')
    line.textContent = '[' + label + '] ' + detail
    box.appendChild(line)
  }

  window.addEventListener('error', (e) => {
    const target = e.target
    if (target && target !== window && target.tagName) {
      show('资源加载失败', target.tagName + ' src=' + (target.src || target.href || ''))
      return
    }
    show('JS 错误', (e.message || String(e.error || e)) + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''))
  }, true)

  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    show('Promise 拒绝', r && r.stack ? r.stack : String(r))
  })

  function mount() {
    if (document.body) {
      document.body.appendChild(box)
    } else {
      setTimeout(mount, 10)
    }
  }
  mount()
})()
