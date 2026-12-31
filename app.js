const $ = id => document.getElementById(id);
const store = localStorage;
const REDIRECT = location.origin + location.pathname;
let id = null, lines = [], current = -1, progress = 0, stamp = 0, playing = false, dragging = false, idleTimer;
if (store.version !== '2') { store.removeItem('refresh'); store.version = '2'; }
$('cid').value = store.cid || '';

function addWords(box, words, anim, step, next) {
  words.forEach((word, i) => {
    if (i) box.append(' ');
    const w = document.createElement('span');
    w.className = 'w';
    for (const ch of word) {
      const c = document.createElement('span');
      c.className = 'c';
      c.textContent = ch;
      c.style.setProperty('--a', anim);
      c.style.setProperty('--d', next.n++ * step + 's');
      w.append(c);
    }
    box.append(w);
  });
}

function show(text, ms = 0) {
  $('line').replaceChildren();
  STYLES[0]($('line'), text, Math.min(0.04, (ms ? ms / 1600 : 1.5) / text.length));
}

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

$('login').onclick = async () => {
  store.cid = $('cid').value.trim();
  if (!store.cid) return show('Вставь Client ID');
  store.verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(store.verifier)));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: store.cid, response_type: 'code', redirect_uri: REDIRECT,
    scope: 'user-read-currently-playing user-modify-playback-state',
    code_challenge_method: 'S256', code_challenge: challenge
  });
};

async function token(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', body: new URLSearchParams({ client_id: store.cid, ...params })
  });
  if (!r.ok) { store.removeItem('refresh'); throw new Error('Войди в Spotify заново'); }
  const t = await r.json();
  store.access = t.access_token;
  if (t.refresh_token) store.refresh = t.refresh_token;
  store.expires = Date.now() + (t.expires_in - 60) * 1000;
}

const api = (path, method = 'GET') => fetch('https://api.spotify.com/v1/me/player/' + path,
  { method, headers: { Authorization: 'Bearer ' + store.access } });

async function send(path, method) {
  const r = await api(path, method);
  $('info').textContent = r.ok ? '' : 'Ошибка Spotify ' + r.status;
  return r.ok;
}

const position = () => progress + (playing ? Date.now() - stamp : 0);
const time = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

$('prev').onclick = () => send('previous', 'POST');
$('next').onclick = () => send('next', 'POST');
$('toggle').onclick = async () => {
  if (await send(playing ? 'pause' : 'play', 'PUT')) {
    progress = position(); stamp = Date.now(); playing = !playing;
  }
};
$('bar').oninput = () => { dragging = true; };
$('bar').onchange = async () => {
  const ms = +$('bar').value;
  if (await send('seek?position_ms=' + ms, 'PUT')) { progress = ms; stamp = Date.now(); current = -2; }
  dragging = false;
};

async function loadTrack(track) {
  id = track.id; lines = []; current = -2;
  const url = track.album.images[0]?.url || '';
  $('cover').src = url;
  $('bg').style.backgroundImage = `url("${url}")`;
  $('title').textContent = track.name;
  $('artist').textContent = track.artists.map(a => a.name).join(', ');
  $('bar').max = track.duration_ms;
  $('total').textContent = time(track.duration_ms);
  show(track.name);
  const r = await fetch('https://lrclib.net/api/get?' + new URLSearchParams({
    track_name: track.name, artist_name: track.artists[0].name,
    album_name: track.album.name, duration: Math.round(track.duration_ms / 1000)
  }));
  const data = r.ok ? await r.json() : null;
  lines = (data?.syncedLyrics || '').split('\n')
    .map(l => l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)/))
    .filter(Boolean)
    .map(m => ({ t: (+m[1] * 60 + +m[2]) * 1000, text: m[3].trim() || '♪' }));
  if (!lines.length) show('Для этого трека нет синхронного текста');
}

async function poll() {
  try {
    if (Date.now() > +store.expires) await token({ grant_type: 'refresh_token', refresh_token: store.refresh });
    const sent = Date.now();
    const r = await api('currently-playing');
    if (r.status === 200) {
      const data = await r.json();
      playing = data.is_playing;
      progress = data.progress_ms;
      stamp = (sent + Date.now()) / 2;
      if (data.item && data.item.id !== id) await loadTrack(data.item);
    } else if (r.status === 204) {
      playing = false;
      if (!id) show('Включи трек в Spotify');
    } else $('info').textContent = 'Ошибка Spotify ' + r.status;
  } catch (e) {
    $('info').textContent = e.message;
  }
  if (store.refresh) setTimeout(poll, 3000);
  else document.body.classList.add('panel');
}

setInterval(() => {
  const now = position();
  if (!dragging) $('bar').value = now;
  $('now').textContent = time(+$('bar').value);
  $('toggle').classList.toggle('playing', playing);
  if (!lines.length) return;
  const i = lines.findLastIndex(l => l.t <= now);
  if (i !== current) {
    current = i;
    show(i < 0 ? '♪' : lines[i].text, i < 0 ? 0 : (lines[i + 1]?.t - lines[i].t) || 0);
  }
}, 100);

function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 3000);
}
addEventListener('mousemove', wake);
addEventListener('keydown', e => {
  wake();
  if (e.code === 'KeyH' && e.target.id !== 'cid') document.body.classList.toggle('panel');
});
wake();

(async () => {
  const code = new URLSearchParams(location.search).get('code');
  if (code) {
    history.replaceState(null, '', REDIRECT);
    try {
      await token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: store.verifier });
    } catch (e) { return show(e.message); }
  }
  if (store.refresh) {
    document.body.classList.remove('panel');
    poll();
  } else show('Войди в Spotify');
})();
function applyPalette(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if ($('cover').src !== img.src) return;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(img, 0, 0, 40, 40);
    const data = ctx.getImageData(0, 0, 40, 40).data;

    const groups = {};
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const key = [r >> 5, g >> 5, b >> 5].join();
      const group = groups[key] ||= { r: 0, g: 0, b: 0, n: 0 };
      group.r += r; group.g += g; group.b += b; group.n++;
    }

    const colors = Object.values(groups).map(({ r, g, b, n }) => {
      [r, g, b] = [r, g, b].map(v => v / n / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      let h = 0;
      if (d) h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const l = (max + min) / 2;
      const s = d && l > 0.08 && l < 0.95 ? d / (1 - Math.abs(2 * l - 1)) : 0;
      return { h: (h * 60 + 360) % 360, s, score: n * (0.15 + s) };
    }).sort((a, b) => b.score - a.score);

    const chosen = [];
    for (const c of colors) {
      const similar = chosen.some(x => {
        const diff = Math.abs(x.h - c.h);
        return Math.min(diff, 360 - diff) < 30;
      });
      if (!similar && c.s > 0.2) chosen.push(c);
      if (chosen.length === 4) break;
    }
    if (!chosen.length) chosen.push({ h: 0, s: 0 });

    for (let i = 0; i < 4; i++) {
      const c = chosen[i % chosen.length];
      document.documentElement.style.setProperty('--c' + i,
        `hsl(${c.h} ${Math.min(c.s, 0.95) * 100}% ${65 + i * 9}%)`);
    }
  };
  img.src = url;
}

const loadTrackWithoutPalette = loadTrack;
loadTrack = track => {
  const request = loadTrackWithoutPalette(track);
  applyPalette(track.album.images[0]?.url || '');
  return request;
};
