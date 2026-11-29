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
const micBtn = document.getElementById('micBtn');
const refreshBtn = document.getElementById('refreshBtn');
const rbStatus = document.getElementById('rbStatus');

let connMode = 'p2p'; // 'p2p' | 'direct'
let pollTimer = null;
let micActive = false;
let peer = null;
let dataConn = null;
const pendingRequests = new Map();

const saved = JSON.parse(localStorage.getItem('ksm_rb_cfg') || '{}');
if (saved.receptorId) receptorIdInput.value = saved.receptorId;
if (saved.host) hostInput.value = saved.host;
if (saved.user) userInput.value = saved.user;
if (saved.pass) passInput.value = saved.pass;

function getBaseUrl() {
    let raw = hostInput.value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(raw)) raw = `http://${raw}`;
    return `${raw}/`;
}

async function rbRequest(params) {
    if (connMode === 'p2p') {
        if (!dataConn || !dataConn.open) {
            throw new Error('Receptor P2P no conectado');
        }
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

async function fetchPlaybackInfo() {
    try {
        const xmlText = await rbRequest('action=playbackinfo');
        const parser = new DOMParser();
        const doc = parser.parseFromString(xmlText, 'text/xml');
        const current = doc.querySelector('CurrentTrack');
        const artist = current?.getAttribute('ARTIST') || '';
        const title = current?.getAttribute('TITLE') || '';
        const pos = current?.getAttribute('POS') || '00:00';
        const len = current?.getAttribute('LEN') || '';

        nowPlaying.textContent = artist || title ? `${artist ? artist + ' - ' : ''}${title}` : 'Reproducción activa';
        trackPos.textContent = len ? `${pos} / ${len}` : pos;

        const playback = doc.querySelector('Playback');
        const state = playback?.getAttribute('state') || 'ok';
        autoDjState.textContent = `Estado: ${state}`;

        connBadge.textContent = connMode === 'p2p' ? 'Conectado P2P' : 'Conectado';
        connBadge.classList.add('topbar__tag--ok');
        rbStatus.textContent = '';
    } catch (err) {
        connBadge.textContent = 'Sin conexión';
        connBadge.classList.remove('topbar__tag--ok');
        if (err.message === 'MIXED_CONTENT') {
            rbStatus.textContent = 'En Web HTTPS usa el Modo Receptor P2P o una URL https://.';
        } else {
            rbStatus.textContent = err.message;
        }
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

micBtn.addEventListener('click', async () => {
    micActive = !micActive;
    try {
        await rbRequest(`cmd=${micActive ? 'mic_on' : 'mic_off'}`);
        micBtn.classList.toggle('ctrl-btn--mic-on', micActive);
        rbStatus.textContent = micActive ? 'Micrófono encendido' : 'Micrófono apagado';
    } catch (e) {
        rbStatus.textContent = e.message;
    }
});

volSlider.addEventListener('change', async () => {
    volVal.textContent = `${volSlider.value}%`;
    try { await rbRequest(`cmd=${encodeURIComponent(`setvol ${volSlider.value}`)}`); } catch (e) {}
});

volSlider.addEventListener('input', () => { volVal.textContent = `${volSlider.value}%`; });

document.querySelectorAll('.quick-btn[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
        try {
            await rbRequest(`cmd=${encodeURIComponent(btn.dataset.action)}`);
            rbStatus.textContent = `Ejecutado: ${btn.dataset.action}`;
        } catch (e) {
            rbStatus.textContent = e.message;
        }
    });
});

refreshBtn.addEventListener('click', fetchPlaybackInfo);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
