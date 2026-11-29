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

let pollTimer = null;
let micActive = false;

const saved = JSON.parse(localStorage.getItem('ksm_rb_cfg') || '{}');
if (saved.host) hostInput.value = saved.host;
if (saved.user) userInput.value = saved.user;
if (saved.pass) passInput.value = saved.pass;

function getBaseUrl() {
    let raw = hostInput.value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(raw)) {
        raw = `http://${raw}`;
    }
    return `${raw}/`;
}

async function rbRequest(params) {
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
    } else if (pass) {
        authQuery = `pass=${encodeURIComponent(pass)}&`;
    }

    const url = `${baseUrl}?${authQuery}${params}`;
    const res = await fetch(url, { headers });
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

        connBadge.textContent = 'Conectado';
        connBadge.classList.add('topbar__tag--ok');
        rbStatus.textContent = '';
    } catch (err) {
        connBadge.textContent = 'Sin conexión';
        connBadge.classList.remove('topbar__tag--ok');
        if (err.message === 'MIXED_CONTENT') {
            rbStatus.textContent = 'En la Web (HTTPS) usa una URL https:// (ej: Cloudflare Tunnel) o usa la app APK.';
        } else {
            rbStatus.textContent = `Error: ${err.message}. Verifica URL, usuario/clave y acceso externo.`;
        }
    }
}

connForm.addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('ksm_rb_cfg', JSON.stringify({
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
            rbStatus.textContent = e.message === 'MIXED_CONTENT'
                ? 'Usa URL https:// en Web o abre la APK.'
                : 'Error al enviar comando.';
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
        rbStatus.textContent = 'Error al controlar micrófono.';
    }
});

volSlider.addEventListener('change', async () => {
    volVal.textContent = `${volSlider.value}%`;
    try {
        await rbRequest(`cmd=${encodeURIComponent(`setvol ${volSlider.value}`)}`);
    } catch (e) {}
});

volSlider.addEventListener('input', () => {
    volVal.textContent = `${volSlider.value}%`;
});

document.querySelectorAll('.quick-btn[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
        try {
            await rbRequest(`cmd=${encodeURIComponent(btn.dataset.action)}`);
            rbStatus.textContent = `Ejecutado: ${btn.dataset.action}`;
        } catch (e) {
            rbStatus.textContent = 'Error al ejecutar acción.';
        }
    });
});

refreshBtn.addEventListener('click', fetchPlaybackInfo);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
