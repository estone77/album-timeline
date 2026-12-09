// Spike page: verifies iTunes preview playback rules on iOS Safari.
// Served by the Vite dev server at /spikes/audio/ (not part of the production build).
import albums from '../../src/data/albums.json'

const player = document.getElementById('player')
const logEl = document.getElementById('log')
const fmt = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '-:--')
let current = null // album currently loaded in the shared player
let unlocked = false

function log(msg) {
  const t = new Date().toLocaleTimeString()
  logEl.textContent = `[${t}] ${msg}\n` + logEl.textContent
}

document.getElementById('ua').textContent = navigator.userAgent

// Render album cards.
const list = document.getElementById('albums')
for (const a of albums) {
  const el = document.createElement('div')
  el.className = 'album'
  el.innerHTML = `
    <img src="${a.itunes.artworkUrl}" alt="" loading="lazy" />
    <div class="meta">
      <b>${a.title}</b>${a.artist} · ${a.released}<br />"${a.song}"
      <div class="row">
        <button data-id="${a.id}">▶</button>
        <span class="status" id="status-${a.id}"></span>
        <a href="${a.itunes.storeUrl}" target="_blank" rel="noopener">Listen on Apple Music</a>
      </div>
    </div>`
  list.append(el)
}

function statusOf(album) {
  return document.getElementById(`status-${album.id}`)
}

async function playOn(el, album, label) {
  el.src = album.itunes.previewUrl
  try {
    await el.play()
    log(`${label}: playing "${album.song}" ✓`)
    return true
  } catch (err) {
    log(`${label}: play() rejected with ${err.name} ✗ (${err.message})`)
    return false
  }
}

// Test 1/2: tap-to-play on the shared element.
list.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-id]')
  if (!btn) return
  const album = albums.find((a) => a.id === btn.dataset.id)
  if (current === album && !player.paused) {
    player.pause()
    return
  }
  current = album
  if (await playOn(player, album, 'Tap play')) unlocked = true
})

player.addEventListener('timeupdate', () => {
  if (current) statusOf(current).textContent = `${fmt(player.currentTime)} / ${fmt(player.duration)}`
})
player.addEventListener('ended', () => {
  if (current) {
    statusOf(current).textContent = `✓ played to end (${player.duration.toFixed(1)} s)`
    log(`Ended "${current.song}" after ${player.duration.toFixed(1)} s ✓`)
  }
})
player.addEventListener('error', () => log(`Media error code ${player.error?.code} on "${current?.song}" ✗`))

// Test 3: delayed play with no new gesture, reusing the already-unlocked element.
document.getElementById('delayed-same').addEventListener('click', () => {
  if (!unlocked) return log('Test 3: run Test 1 first (tap ▶ on an album)')
  player.pause()
  const next = albums[(albums.indexOf(current) + 1) % albums.length]
  log('Test 3: waiting 3 s, no tap...')
  setTimeout(async () => {
    current = next
    await playOn(player, next, 'Test 3 (same element, after 3 s)')
  }, 3000)
})

// Test 4: same delay, but a brand-new element that was never unlocked by a tap.
document.getElementById('delayed-new').addEventListener('click', () => {
  player.pause()
  log('Test 4: waiting 3 s, then a new Audio()...')
  setTimeout(async () => {
    const fresh = new Audio()
    const ok = await playOn(fresh, albums[0], 'Test 4 (new element, after 3 s)')
    if (ok) setTimeout(() => fresh.pause(), 4000)
  }, 3000)
})

// Test 5: live API call from the browser (CORS).
document.getElementById('live-api').addEventListener('click', async () => {
  const a = current ?? albums[0]
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${a.itunes.trackId}&country=US`)
    const json = await res.json()
    const live = json.results?.[0]?.previewUrl
    log(`Test 5: HTTP ${res.status}, CORS ok ✓; stored previewUrl ${live === a.itunes.previewUrl ? 'still current ✓' : 'CHANGED ✗'}`)
  } catch (err) {
    log(`Test 5: fetch failed (${err.message}) ✗ (CORS block or rate limit)`)
  }
})
