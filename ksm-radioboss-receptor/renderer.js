const statusBadge = document.getElementById('statusBadge');
const licenseView = document.getElementById('licenseView');
const appView = document.getElementById('appView');
const hwidDisplay = document.getElementById('hwidDisplay');
const copyHwidBtn = document.getElementById('copyHwidBtn');
const whatsappBtn = document.getElementById('whatsappBtn');
const licenseForm = document.getElementById('licenseForm');
const licenseInput = document.getElementById('licenseInput');
const licenseStatus = document.getElementById('licenseStatus');

const receptorIdDisplay = document.getElementById('receptorIdDisplay');
const copyIdBtn = document.getElementById('copyIdBtn');
const cfgForm = document.getElementById('cfgForm');
const hostInput = document.getElementById('hostInput');
const portInput = document.getElementById('portInput');
const userInput = document.getElementById('userInput');
const passInput = document.getElementById('passInput');
const logBox = document.getElementById('logBox');

let config = null;
let peer = null;
let currentHwid = '';

function addLog(msg) {
    const line = document.createElement('div');
    const time = new Date().toLocaleTimeString('es-AR');
    line.textContent = `[${time}] ${msg}`;
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
}

async function testLocalRadioBOSS() {
    try {
        await window.receptorAPI.rbRequest({
            host: config.host,
            port: config.port,
            user: config.user,
            pass: config.pass,
            params: 'action=playbackinfo'
        });
        addLog(`RadioBOSS local OK (${config.host}:${config.port})`);
    } catch (err) {
        addLog(`Aviso RadioBOSS local: ${err.message}`);
    }
}

function startPeer() {
    if (peer && !peer.destroyed) peer.destroy();

    peer = new Peer(config.receptorId, {
        debug: 0,
        pingInterval: 5000,
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        }
    });

    peer.on('open', (id) => {
        receptorIdDisplay.textContent = id;
        statusBadge.textContent = 'En línea P2P';
        statusBadge.classList.add('badge--ok');
        addLog(`Receptor listo. ID: ${id}`);
    });

    peer.on('disconnected', () => {
        statusBadge.textContent = 'Reconectando...';
        statusBadge.classList.remove('badge--ok');
        setTimeout(() => {
            if (peer && !peer.destroyed && peer.disconnected) peer.reconnect();
        }, 1500);
    });

    peer.on('connection', (conn) => {
        addLog(`Control remoto conectado (${conn.peer})`);
        conn.on('data', async (req) => {
            if (!req || !req.id || !req.params) return;
            try {
                const body = await window.receptorAPI.rbRequest({
                    host: config.host,
                    port: config.port,
                    user: config.user,
                    pass: config.pass,
                    params: req.params
                });
                conn.send({ id: req.id, ok: true, body });
                if (!req.params.includes('playbackinfo')) {
                    addLog(`Comando ejecutado: ${req.params}`);
                }
            } catch (err) {
                conn.send({ id: req.id, ok: false, error: err.message });
                addLog(`Error comando (${req.params}): ${err.message}`);
            }
        });
    });

    peer.on('error', (err) => {
        addLog(`Error PeerJS: ${err.type || err.message}`);
    });
}

async function enterApp() {
    licenseView.hidden = true;
    appView.hidden = false;
    statusBadge.textContent = 'Iniciando...';

    config = await window.receptorAPI.loadConfig();
    hostInput.value = config.host || '127.0.0.1';
    portInput.value = config.port || '9000';
    userInput.value = config.user || '';
    passInput.value = config.pass || '';
    receptorIdDisplay.textContent = config.receptorId;
    startPeer();
    testLocalRadioBOSS();
}

copyHwidBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(currentHwid);
    copyHwidBtn.textContent = '¡Copiado!';
    setTimeout(() => { copyHwidBtn.textContent = 'Copiar HWID'; }, 1200);
});

whatsappBtn.addEventListener('click', () => {
    const msg = `Hola! Quiero activar KSM RadioBOSS Receptor. Mi HWID es: ${currentHwid}`;
    window.receptorAPI.openExternal(`https://wa.me/5491166508379?text=${encodeURIComponent(msg)}`);
});

licenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await window.receptorAPI.activateLicense(licenseInput.value);
    if (res.ok) {
        licenseStatus.textContent = '';
        enterApp();
    } else {
        licenseStatus.textContent = res.error || 'Clave inválida.';
    }
});

copyIdBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(receptorIdDisplay.textContent);
    copyIdBtn.textContent = '¡Copiado!';
    setTimeout(() => { copyIdBtn.textContent = 'Copiar ID'; }, 1200);
});

cfgForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    config.host = hostInput.value.trim();
    config.port = portInput.value.trim();
    config.user = userInput.value.trim();
    config.pass = passInput.value;
    await window.receptorAPI.saveConfig(config);
    addLog('Configuración guardada.');
    testLocalRadioBOSS();
});

(async () => {
    const st = await window.receptorAPI.getLicenseStatus();
    currentHwid = st.hwid;
    hwidDisplay.textContent = st.hwid;
    if (st.activated) {
        enterApp();
    } else {
        licenseView.hidden = false;
        appView.hidden = true;
    }
})();
