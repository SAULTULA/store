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

function playBeep(freq, duration = 0.09) {
    if (!rogerBeepEnabled) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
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
    } catch (e) {}
}

async function ensureMic() {
    if (localStream) return localStream;
    localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
    });
    setMicEnabled(false);
    setupVuMeter(localStream);
    return localStream;
}

function attachCall(call) {
    if (activeCall && activeCall !== call) {
        activeCall.close();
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

    call.on('close', () => {
        endCallUI();
    });

    call.on('error', () => {
        endCallUI();
    });
}

function endCallUI() {
    activeCall = null;
    remoteAudio.srcObject = null;
    setMicEnabled(false);
    pttButton.disabled = true;
    pttLabel.textContent = 'ESPERANDO';
    pttSub.textContent = 'Conecta a un ID para hablar';
    statusLed.className = 'topbar__led';
    statusBadge.textContent = 'En línea';
    connectBtn.textContent = 'Conectar';
    connectBtn.classList.remove('btn-connect--hangup');
}

function initPeer() {
    peer = new Peer(savedId, {
        debug: 1
    });

    peer.on('open', (id) => {
        myPeerIdEl.textContent = id;
        statusBadge.textContent = 'En línea';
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
        statusBadge.textContent = `Error: ${err.type || 'red'}`;
        endCallUI();
    });
}

connectBtn.addEventListener('click', async () => {
    if (activeCall) {
        activeCall.close();
        endCallUI();
        return;
    }

    const target = targetIdInput.value.trim().toUpperCase();
    if (!target) return;
    if (target === savedId) {
        statusBadge.textContent = 'Usa el ID de otro dispositivo';
        return;
    }

    try {
        statusBadge.textContent = 'Conectando...';
        const stream = await ensureMic();
        const call = peer.call(target, stream);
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

initPeer();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

