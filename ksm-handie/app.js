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

const DEVICE_ID = getOrCreateDeviceId('ksm_handie_device_id');
const LICENSE_KEY_STORAGE = 'ksm_handie_license_key';
deviceIdDisplay.textContent = DEVICE_ID;

const statusLed = document.getElementById('statusLed');
const statusBadge = document.getElementById('statusBadge');
const myPeerIdEl = document.getElementById('myPeerId');
const copyIdBtn = document.getElementById('copyIdBtn');
const targetIdInput = document.getElementById('targetIdInput');
const connectBtn = document.getElementById('connectBtn');
const pttButton = document.getElementById('pttButton');
const pttLabel = document.getElementById('pttLabel');
const pttSub = document.getElementById('pttSub');
const vuBar = document.getElementById('vuBar');
const muteSpeakerBtn = document.getElementById('muteSpeakerBtn');
const beepToggleBtn = document.getElementById('beepToggleBtn');
const remoteAudio = document.getElementById('remoteAudio');

let savedId = localStorage.getItem('ksm_handie_id');
if (!savedId) {
    savedId = 'KSM-' + Math.floor(1000 + Math.random() * 9000);
    localStorage.setItem('ksm_handie_id', savedId);
}

let peer = null;
let localStream = null;
let activeCall = null;
let mode = 'ptt'; // 'ptt' | 'duplex'
let isTransmitting = false;
let speakerEnabled = true;
let rogerBeepEnabled = true;
let audioCtx = null;
let analyser = null;
let vuLoopStarted = false;

function playBeep(freq, duration = 0.09) {
    if (!rogerBeepEnabled) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (e) {}
}

function setMicEnabled(enabled) {
    isTransmitting = enabled;
    if (localStream) {
        localStream.getAudioTracks().forEach(t => { t.enabled = enabled; });
    }
    if (!activeCall) return;

    if (enabled) {
        statusLed.className = 'topbar__led topbar__led--tx';
        statusBadge.textContent = mode === 'ptt' ? 'Transmitiendo (TX)' : 'Full-Duplex Activo';
        pttButton.classList.toggle('ptt-btn--tx', mode === 'ptt');
        pttButton.classList.toggle('ptt-btn--duplex', mode === 'duplex');
        pttLabel.textContent = mode === 'ptt' ? 'HABLANDO' : 'CANAL ABIERTO';
        pttSub.textContent = mode === 'ptt' ? 'Suelta para escuchar' : 'Toca para silenciar';
    } else {
        statusLed.className = 'topbar__led topbar__led--connected';
        statusBadge.textContent = 'Conectado (RX)';
        pttButton.classList.remove('ptt-btn--tx', 'ptt-btn--duplex');
        pttLabel.textContent = mode === 'ptt' ? 'PULSAR' : 'EN ESPERA';
        pttSub.textContent = mode === 'ptt' ? 'Mantén presionado para hablar' : 'Toca para abrir micrófono';
    }
}

function setupVuMeter(stream) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        if (!vuLoopStarted) {
            vuLoopStarted = true;
            function tick() {
                if (isTransmitting && analyser) {
                    analyser.getByteFrequencyData(data);
                    const avg = data.reduce((a, b) => a + b, 0) / data.length;
                    vuBar.style.width = `${Math.min(100, Math.round(avg * 1.4))}%`;
                } else {
                    vuBar.style.width = '0%';
                }
                requestAnimationFrame(tick);
            }
            tick();
        }
    } catch (e) {}
}

async function ensureMic() {
    if (localStream) {
        const hasLiveTrack = localStream.getAudioTracks().some(t => t.readyState === 'live');
        if (hasLiveTrack) return localStream;
    }
    localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
    });
    setMicEnabled(false);
    setupVuMeter(localStream);
    return localStream;
}

function releaseMic() {
    if (localStream) {
        localStream.getTracks().forEach(t => t.stop());
        localStream = null;
    }
    analyser = null;
}

function attachCall(call) {
    if (activeCall && activeCall !== call) {
        try { activeCall.close(); } catch (e) {}
    }
    activeCall = call;

    call.on('stream', (remoteStream) => {
        remoteAudio.srcObject = remoteStream;
        remoteAudio.muted = !speakerEnabled;
        remoteAudio.play().catch(() => {});
        pttButton.disabled = false;
        connectBtn.textContent = 'Colgar';
        connectBtn.classList.add('btn-connect--hangup');
        setMicEnabled(mode === 'duplex');
    });

    if (call.peerConnection) {
        call.peerConnection.oniceconnectionstatechange = () => {
            const state = call.peerConnection.iceConnectionState;
            if (state === 'disconnected' || state === 'failed' || state === 'closed') {
                if (activeCall === call) endCallUI();
            }
        };
    }

    call.on('close', () => {
        if (activeCall === call) endCallUI();
    });

    call.on('error', () => {
        if (activeCall === call) endCallUI();
    });
}

function endCallUI(keepStatusText = false) {
    activeCall = null;
    remoteAudio.srcObject = null;
    setMicEnabled(false);
    releaseMic();
    pttButton.disabled = true;
    pttLabel.textContent = 'ESPERANDO';
    pttSub.textContent = 'Conecta a un ID para hablar';
    statusLed.className = 'topbar__led';
    if (!keepStatusText) {
        statusBadge.textContent = peer && !peer.disconnected ? 'En línea' : 'Reconectando...';
    }
    connectBtn.textContent = 'Conectar';
    connectBtn.classList.remove('btn-connect--hangup');

    if (peer && peer.disconnected && !peer.destroyed) {
        try { peer.reconnect(); } catch (e) {}
    }
}

function initPeer() {
    if (peer && !peer.destroyed) {
        try { peer.destroy(); } catch (e) {}
    }

    peer = new Peer(savedId, {
        debug: 1,
        pingInterval: 5000,
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        }
    });

    peer.on('open', (id) => {
        myPeerIdEl.textContent = id;
        if (!activeCall) statusBadge.textContent = 'En línea';
    });

    peer.on('disconnected', () => {
        statusBadge.textContent = 'Reconectando...';
        setTimeout(() => {
            if (peer && !peer.destroyed && peer.disconnected) {
                try { peer.reconnect(); } catch (e) { initPeer(); }
            }
        }, 1200);
    });

    peer.on('call', async (incomingCall) => {
        try {
            const stream = await ensureMic();
            incomingCall.answer(stream);
            attachCall(incomingCall);
            playBeep(980, 0.12);
        } catch (err) {
            statusBadge.textContent = 'Error micrófono';
        }
    });

    peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') {
            statusBadge.textContent = 'ID no disponible / desconectado';
            endCallUI(true);
            return;
        }
        statusBadge.textContent = `Error: ${err.type || 'red'}`;
        endCallUI(true);
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && peer && peer.disconnected && !peer.destroyed) {
        try { peer.reconnect(); } catch (e) { initPeer(); }
    }
});

connectBtn.addEventListener('click', async () => {
    if (activeCall) {
        const callToClose = activeCall;
        endCallUI();
        try { callToClose.close(); } catch (e) {}
        return;
    }

    const target = targetIdInput.value.trim().toUpperCase();
    if (!target) return;
    if (target === savedId) {
        statusBadge.textContent = 'Usa el ID de otro dispositivo';
        return;
    }

    if (!peer || peer.destroyed) {
        initPeer();
        statusBadge.textContent = 'Reiniciando radio...';
        return;
    }
    if (peer.disconnected) {
        try { peer.reconnect(); } catch (e) {}
    }

    try {
        statusBadge.textContent = 'Conectando...';
        const stream = await ensureMic();
        const call = peer.call(target, stream);
        if (!call) {
            statusBadge.textContent = 'No se pudo iniciar llamada';
            return;
        }
        attachCall(call);
    } catch (err) {
        statusBadge.textContent = 'Permite el micrófono';
    }
});

copyIdBtn.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(savedId);
    } catch (e) {}
    const prev = copyIdBtn.textContent;
    copyIdBtn.textContent = '¡Copiado!';
    setTimeout(() => { copyIdBtn.textContent = prev; }, 1200);
});

document.querySelectorAll('.mode-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('mode-tab--active'));
        tab.classList.add('mode-tab--active');
        mode = tab.dataset.mode;
        if (activeCall) {
            setMicEnabled(mode === 'duplex');
        }
    });
});

// PTT (hold) & Full-Duplex (toggle)
pttButton.addEventListener('pointerdown', (e) => {
    if (pttButton.disabled) return;
    e.preventDefault();
    if (mode === 'ptt') {
        pttButton.setPointerCapture(e.pointerId);
        if (navigator.vibrate) navigator.vibrate(30);
        playBeep(1100, 0.07);
        setMicEnabled(true);
    } else {
        if (navigator.vibrate) navigator.vibrate(30);
        playBeep(isTransmitting ? 720 : 1100, 0.08);
        setMicEnabled(!isTransmitting);
    }
});

function releasePTT() {
    if (mode === 'ptt' && isTransmitting) {
        playBeep(760, 0.08);
        setMicEnabled(false);
    }
}

pttButton.addEventListener('pointerup', releasePTT);
pttButton.addEventListener('pointercancel', releasePTT);

muteSpeakerBtn.addEventListener('click', () => {
    speakerEnabled = !speakerEnabled;
    remoteAudio.muted = !speakerEnabled;
    muteSpeakerBtn.textContent = `Altavoz: ${speakerEnabled ? 'ON' : 'OFF'}`;
});

beepToggleBtn.addEventListener('click', () => {
    rogerBeepEnabled = !rogerBeepEnabled;
    beepToggleBtn.textContent = `Roger Beep: ${rogerBeepEnabled ? 'ON' : 'OFF'}`;
});

function unlockApp() {
    licenseView.hidden = true;
    appView.hidden = false;
    initPeer();
}

whatsappLicBtn.addEventListener('click', () => {
    const msg = encodeURIComponent(`Hola! Quiero activar KSM Handie. Mi ID de dispositivo es: ${DEVICE_ID}`);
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
});

const savedCheck = checkLicense(localStorage.getItem(LICENSE_KEY_STORAGE), DEVICE_ID);
if (savedCheck.valid) {
    unlockApp();
} else {
    licenseView.hidden = false;
    appView.hidden = true;
    statusBadge.textContent = savedCheck.expired ? 'Demo vencida' : 'Sin activar';
    if (savedCheck.expired) {
        licenseStatus.textContent = `Tu clave demo venció el ${formatYmd(savedCheck.ymd)}. Solicita la licencia completa.`;
    }
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
