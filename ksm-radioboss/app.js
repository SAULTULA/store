const hostInput = document.getElementById('hostInput');
const portInput = document.getElementById('portInput');
const passInput = document.getElementById('passInput');
const connectBtn = document.getElementById('connectBtn');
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
if (saved.port) portInput.value = saved.port;
if (saved.pass) passInput.value = saved.pass;

function getBaseUrl() {
    const host = hostInput.value.trim();
    const port = portInput.value.trim() || '9000';
    return `http://${host}:${port}/`;
}

async function rbRequest(params) {
    const pass = encodeURIComponent(passInput.value);
    const url = `${getBaseUrl()}?pass=${pass}&${params}`;
    const res = await fetch(url);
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
        rbStatus.textContent = 'No se pudo conectar (verifica IP, puerto y red local).';
    }
}

connectBtn.addEventListener('click', () => {
    localStorage.setItem('ksm_rb_cfg', JSON.stringify({
        host: hostInput.value.trim(),
        port: portInput.value.trim(),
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
            rbStatus.textContent = 'Error al enviar comando.';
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

