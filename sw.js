// 鲸鱼娘 PWA service worker
// 只缓存壳（HTML/CSS/JS/图标），模型和音频不缓存（会撑爆）
const VERSION = 'whale-shell-v1'

const SHELL = [
  '/',
  '/index.html',
  '/stage.css',
  '/ui/chat.css',
  '/ui/voice.css',
  '/bare.js',
  '/float.js',
  '/scene.js',
  '/stage.js',
  '/error-overlay.js',
  '/ui/chat.js',
  '/ui/voice.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)

  // 只处理同源的 GET
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return

  // API 和模型：直接走网络，不缓存
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/pack/')
  ) {
    return
  }

  // 壳：网络优先，失败回退缓存
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copy = r.clone()
          caches.open(VERSION).then((c) => c.put(e.request, copy)).catch(() => {})
        }
        return r
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/index.html')))
  )
})
