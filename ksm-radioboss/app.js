const licenseView = document.getElementById('licenseView');
const appView = document.getElementById('appView');
const deviceIdDisplay = document.getElementById('deviceIdDisplay');
const whatsappLicBtn = document.getElementById('whatsappLicBtn');
const licenseForm = document.getElementById('licenseForm');
const licenseInput = document.getElementById('licenseInput');
const licenseStatus = document.getElementById('licenseStatus');

function getOrCreateDeviceId(storageKey) {
    let id = localStorage.getItem(storageKey);
    if (!id) {
        const bytes = new Uint8Array(4);
        crypto.getRandomValues(bytes);
        id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
        localStorage.setItem(storageKey, id);
    }
    return id;
}

function signDeviceId(hwid) {
    const secret = 'KSM-RB-HWID-2026-SECRET';
    let hash = 2166136261;
    const str = `${hwid}:${secret}`;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function getNowStamp() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatYmd(stamp) {
    if (stamp.length === 12) {
        return `${stamp.slice(6, 8)}/${stamp.slice(4, 6)}/${stamp.slice(0, 4)} ${stamp.slice(8, 10)}:${stamp.slice(10, 12)}`;
    }
    return `${stamp.slice(6, 8)}/${stamp.slice(4, 6)}/${stamp.slice(0, 4)}`;
}

function checkLicense(key, hwid) {
    if (!key || typeof key !== 'string') return { valid: false };
    const clean = key.trim().toUpperCase();
    if (clean === `KSM-LIC-${hwid}-${signDeviceId(hwid)}`) {
        return { valid: true, type: 'lic' };
    }
    const m = clean.match(/^KSM-DEMO-([A-F0-9]+)-(\d{8}|\d{12})-([A-Z0-9]{6})$/);
    if (m && m[1] === hwid && m[3] === signDeviceId(`${hwid}:${m[2]}`)) {
        const now = m[2].length === 12 ? getNowStamp() : getNowStamp().slice(0, 8);
        if (now > m[2]) return { valid: false, expired: true, ymd: m[2] };
        return { valid: true, type: 'demo', ymd: m[2] };
    }
    return { valid: false };
}

const DEVICE_ID = getOrCreateDeviceId('ksm_rb_remote_device_id');
const LICENSE_KEY_STORAGE = 'ksm_rb_remote_license_key';
deviceIdDisplay.textContent = DEVICE_ID;

const connCard = document.getElementById('connCard');
const changeConnBtn = document.getElementById('changeConnBtn');
const p2pForm = document.getElementById('p2pForm');
const receptorIdInput = document.getElementById('receptorIdInput');
const connForm = document.getElementById('connForm');
const hostInput = document.getElementById('hostInput');
const userInput = document.getElementById('userInput');
const passInput = document.getElementById('passInput');
const connBadge = document.getElementById('connBadge');
const nowPlaying = document.getElementById('nowPlaying');
const trackPos = document.getElementById('trackPos');
const autoDjState = document.getElementById('autoDjState');
const volSlider = document.getElementById('volSlider');
const volVal = document.getElementById('volVal');
const refreshBtn = document.getElementById('refreshBtn');
const rbStatus = document.getElementById('rbStatus');
const loadPlaylistBtn = document.getElementById('loadPlaylistBtn');
const playlistSearch = document.getElementById('playlistSearch');
const playlistList = document.getElementById('playlistList');

let connMode = 'p2p';
let pollTimer = null;
let peer = null;
let dataConn = null;
let playlistTracks = [];
const pendingRequests = new Map();

const saved = JSON.parse(localStorage.getItem('ksm_rb_cfg') || '{}');
if (saved.receptorId) receptorIdInput.value = saved.receptorId;
if (saved.host) hostInput.value = saved.host;
if (saved.user) userInput.value = saved.user;
if (saved.pass) passInput.value = saved.pass;

function setConnectedUI(connected) {
    connCard.hidden = connected;
    changeConnBtn.hidden = !connected;
}

changeConnBtn.addEventListener('click', () => {
    if (pollTimer) clearInterval(pollTimer);
    if (dataConn) { try { dataConn.close(); } catch (e) {} }
    if (peer && !peer.destroyed) { try { peer.destroy(); } catch (e) {} }
    connBadge.textContent = 'Desconectado';
    connBadge.classList.remove('topbar__tag--ok');
    setConnectedUI(false);
});

function getBaseUrl() {
    let raw = hostInput.value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(raw)) raw = `http://${raw}`;
    return `${raw}/`;
}

async function rbRequest(params) {
    if (connMode === 'p2p') {
        if (!dataConn || !dataConn.open) throw new Error('Receptor P2P no conectado');
        return new Promise((resolve, reject) => {
            const id = Date.now() + '_' + Math.random().toString(36).slice(2, 7);
            const timer = setTimeout(() => {
                pendingRequests.delete(id);
                reject(new Error('Tiempo de espera agotado'));
            }, 6000);

            pendingRequests.set(id, (resp) => {
                clearTimeout(timer);
                if (resp.ok) resolve(resp.body);
                else reject(new Error(resp.error || 'Error en Receptor'));
            });
            dataConn.send({ id, params });
        });
    }

    const baseUrl = getBaseUrl();
    if (location.protocol === 'https:' && baseUrl.startsWith('http://')) {
        throw new Error('MIXED_CONTENT');
    }

    const user = userInput.value.trim();
    const pass = passInput.value;
    const headers = {};
    let authQuery = '';

    if (user) {
        headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
        if (pass) authQuery = `pass=${encodeURIComponent(pass)}&`;
    } else if (pass) {
        authQuery = `pass=${encodeURIComponent(pass)}&`;
    }

    const res = await fetch(`${baseUrl}?${authQuery}${params}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
}

function getAttr(el, ...names) {
    if (!el) return '';
    for (const n of names) {
        const v = el.getAttribute(n) || el.getAttribute(n.toLowerCase()) || el.getAttribute(n.toUpperCase());
        if (v) return v;
    }
    return '';
}

async function fetchPlaybackInfo() {
    try {
        const xmlText = await rbRequest('action=playbackinfo');
        const doc = new DOMParser().parseFromString(xmlText, 'text/xml');

        // RadioBOSS can put attributes on <CurrentTrack> or nested <CurrentTrack><TRACK .../></CurrentTrack>
        const trackEl = doc.querySelector('CurrentTrack TRACK') || doc.querySelector('CurrentTrack') || doc.querySelector('TRACK');
        const artist = getAttr(trackEl, 'ARTIST');
        const title = getAttr(trackEl, 'TITLE', 'CASTTITLE');
        const filename = getAttr(trackEl, 'FILENAME');
        const fallbackName = filename ? filename.split(/[/\\]/).pop().replace(/\.[^.]+$/, '') : '';

        nowPlaying.textContent = (artist || title)
            ? `${artist ? artist + ' - ' : ''}${title}`
            : (fallbackName || 'Reproducción activa');

        const playback = doc.querySelector('Playback');
        const pos = getAttr(trackEl, 'POS') || getAttr(playback, 'pos', 'trackpos') || '00:00';
        const len = getAttr(trackEl, 'LEN', 'DURATION') || getAttr(playback, 'len', 'tracklen') || '';
        const state = getAttr(playback, 'state') || 'ok';

        trackPos.textContent = len ? `${pos} / ${len}` : pos;
        autoDjState.textContent = `Estado: ${state}`;

        connBadge.textContent = connMode === 'p2p' ? 'Conectado P2P' : 'Conectado';
        connBadge.classList.add('topbar__tag--ok');
        setConnectedUI(true);
        rbStatus.textContent = '';
    } catch (err) {
        connBadge.textContent = 'Sin conexión';
        connBadge.classList.remove('topbar__tag--ok');
        rbStatus.textContent = err.message === 'MIXED_CONTENT'
            ? 'En Web HTTPS usa el Modo Receptor P2P o una URL https://.'
            : err.message;
    }
}

function renderPlaylist() {
    const term = playlistSearch.value.trim().toLowerCase();
    const filtered = playlistTracks.filter(t => !term || t.label.toLowerCase().includes(term));
    playlistList.innerHTML = '';

    if (filtered.length === 0) {
        const li = document.createElement('li');
        li.className = 'playlist-empty';
        li.textContent = playlistTracks.length === 0 ? 'Lista vacía o no cargada.' : 'Sin coincidencias.';
        playlistList.appendChild(li);
        return;
    }

    filtered.slice(0, 150).forEach(track => {
        const li = document.createElement('li');
        li.className = 'playlist-item';
        li.innerHTML = `<span class="playlist-item__title">${track.index}. ${track.label}</span><span class="playlist-item__dur">${track.duration || ''}</span>`;
        li.addEventListener('click', async () => {
            try {
                await rbRequest(`cmd=${encodeURIComponent(`play ${track.index}`)}`);
                rbStatus.textContent = `Reproduciendo #${track.index}: ${track.label}`;
                setTimeout(fetchPlaybackInfo, 500);
            } catch (e) {
                rbStatus.textContent = e.message;
            }
        });
        playlistList.appendChild(li);
    });
}

async function fetchPlaylist() {
    try {
        rbStatus.textContent = 'Cargando lista de reproducción...';
        const xmlText = await rbRequest('action=getplaylist2');
        const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
        const tracks = [...doc.querySelectorAll('TRACK')];
        playlistTracks = tracks.map((el, idx) => {
            const index = getAttr(el, 'INDEX') || String(idx + 1);
            const artist = getAttr(el, 'ARTIST');
            const title = getAttr(el, 'TITLE');
            const fn = getAttr(el, 'FILENAME');
            const label = (artist || title)
                ? `${artist ? artist + ' - ' : ''}${title}`
                : (fn ? fn.split(/[/\\]/).pop().replace(/\.[^.]+$/, '') : `Pista ${index}`);
            const duration = getAttr(el, 'DURATION', 'LEN');
            return { index, label, duration };
        });
        renderPlaylist();
        rbStatus.textContent = `${playlistTracks.length} pistas cargadas.`;
    } catch (err) {
        rbStatus.textContent = `No se pudo cargar lista: ${err.message}`;
    }
}

function connectP2P(targetId) {
    if (peer && !peer.destroyed) peer.destroy();
    connBadge.textContent = 'Conectando P2P...';
    rbStatus.textContent = `Buscando receptor ${targetId}...`;

    peer = new Peer({
        debug: 0,
        pingInterval: 5000,
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        }
    });

    peer.on('open', () => {
        dataConn = peer.connect(targetId, { reliable: true });
        dataConn.on('open', () => {
            rbStatus.textContent = '¡Conectado al Receptor!';
            fetchPlaybackInfo();
            fetchPlaylist();
            if (pollTimer) clearInterval(pollTimer);
            pollTimer = setInterval(fetchPlaybackInfo, 4000);
        });
        dataConn.on('data', (resp) => {
            if (resp && resp.id && pendingRequests.has(resp.id)) {
                const cb = pendingRequests.get(resp.id);
                pendingRequests.delete(resp.id);
                cb(resp);
            }
        });
        dataConn.on('close', () => {
            connBadge.textContent = 'Desconectado';
            connBadge.classList.remove('topbar__tag--ok');
            setConnectedUI(false);
        });
    });

    peer.on('error', (err) => {
        connBadge.textContent = 'Error P2P';
        connBadge.classList.remove('topbar__tag--ok');
        rbStatus.textContent = err.type === 'peer-unavailable'
            ? `Receptor ${targetId} no está en línea.`
            : `Error P2P: ${err.type || err.message}`;
    });
}

document.querySelectorAll('.mode-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('mode-tab--active'));
        tab.classList.add('mode-tab--active');
        connMode = tab.dataset.mode;
        p2pForm.hidden = connMode !== 'p2p';
        connForm.hidden = connMode !== 'direct';
    });
});

p2pForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const targetId = receptorIdInput.value.trim().toUpperCase();
    if (!targetId) return;
    localStorage.setItem('ksm_rb_cfg', JSON.stringify({ ...saved, receptorId: targetId }));
    connectP2P(targetId);
});

connForm.addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('ksm_rb_cfg', JSON.stringify({
        receptorId: receptorIdInput.value.trim().toUpperCase(),
        host: hostInput.value.trim(),
        user: userInput.value.trim(),
        pass: passInput.value
    }));
    fetchPlaybackInfo();
    fetchPlaylist();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(fetchPlaybackInfo, 4000);
});

document.querySelectorAll('.ctrl-btn[data-cmd]').forEach(btn => {
    btn.addEventListener('click', async () => {
        try {
            await rbRequest(`cmd=${encodeURIComponent(btn.dataset.cmd)}`);
            rbStatus.textContent = `Comando enviado: ${btn.dataset.cmd}`;
            setTimeout(fetchPlaybackInfo, 400);
        } catch (e) {
            rbStatus.textContent = e.message;
        }
    });
});

volSlider.addEventListener('change', async () => {
    volVal.textContent = `${volSlider.value}%`;
    try { await rbRequest(`cmd=${encodeURIComponent(`setvol ${volSlider.value}`)}`); } catch (e) {}
});

volSlider.addEventListener('input', () => { volVal.textContent = `${volSlider.value}%`; });
refreshBtn.addEventListener('click', fetchPlaybackInfo);
loadPlaylistBtn.addEventListener('click', fetchPlaylist);
playlistSearch.addEventListener('input', renderPlaylist);

function unlockApp() {
    licenseView.hidden = true;
    appView.hidden = false;
}

whatsappLicBtn.addEventListener('click', () => {
    const msg = encodeURIComponent(`Hola! Quiero activar KSM RadioBOSS Remote. Mi ID de dispositivo es: ${DEVICE_ID}`);
    window.open(`https://wa.me/5491166508379?text=${msg}`, '_blank');
});

licenseForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = licenseInput.value.trim().toUpperCase();
    const res = checkLicense(key, DEVICE_ID);
    if (!res.valid) {
        licenseStatus.textContent = res.expired
            ? `Tu clave demo venció el ${formatYmd(res.ymd)}. Solicita la licencia completa.`
            : 'Clave inválida para este dispositivo.';
        return;
    }
    localStorage.setItem(LICENSE_KEY_STORAGE, key);
    licenseStatus.textContent = '';
    unlockApp();
    if (res.type === 'demo') {
        connBadge.textContent = `Demo hasta ${formatYmd(res.ymd)}`;
    }
});

const savedCheck = checkLicense(localStorage.getItem(LICENSE_KEY_STORAGE), DEVICE_ID);
if (savedCheck.valid) {
    unlockApp();
    if (savedCheck.type === 'demo') {
        connBadge.textContent = `Demo hasta ${formatYmd(savedCheck.ymd)}`;
    }
} else {
    licenseView.hidden = false;
    appView.hidden = true;
    connBadge.textContent = savedCheck.expired ? 'Demo vencida' : 'Sin activar';
    if (savedCheck.expired) {
        licenseStatus.textContent = `Tu clave demo venció el ${formatYmd(savedCheck.ymd)}. Solicita la licencia completa.`;
    }
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
