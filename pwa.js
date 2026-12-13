// PWA：注册 service worker
(() => {
  'use strict'

  // Service Worker 只在 HTTPS 或 localhost 下可用
  const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'

  if (!secure) {
    // HTTP 局域网访问：SW 注册不了，但 manifest 仍可「添加到主屏幕」当快捷方式
    console.info('[pwa] 非 HTTPS，跳过 service worker（加到主屏幕仍可用，但没有离线能力）')
    return
  }

  if (!('serviceWorker' in navigator)) return

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => console.info('[pwa] service worker 已注册', reg.scope))
      .catch((e) => console.warn('[pwa] service worker 注册失败', e))
  })
})()
