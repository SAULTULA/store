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

const DEVICE_ID = getOrCreateDeviceId('ksm_handie_sala_device_id');
const LICENSE_KEY_STORAGE = 'ksm_handie_sala_license_key';
deviceIdDisplay.textContent = DEVICE_ID;

const statusLed = document.getElementById('statusLed');
const statusBadge = document.getElementById('statusBadge');
const aliasInput = document.getElementById('aliasInput');
const roomInput = document.getElementById('roomInput');
const joinBtn = document.getElementById('joinBtn');
const peerCount = document.getElementById('peerCount');
const rosterList = document.getElementById('rosterList');
const pttButton = document.getElementById('pttButton');
const pttLabel = document.getElementById('pttLabel');
const pttSub = document.getElementById('pttSub');
const muteSpeakerBtn = document.getElementById('muteSpeakerBtn');
const beepToggleBtn = document.getElementById('beepToggleBtn');
const audioPool = document.getElementById('audioPool');

aliasInput.value = localStorage.getItem('ksm_multi_alias') || `Op-${Math.floor(10 + Math.random() * 89)}`;

const MAX_SLOTS = 8;
let peer = null;
let myId = null;
let currentRoom = '';
let localStream = null;
let mode = 'ptt';
let isTransmitting = false;
let speakerEnabled = true;
let rogerBeepEnabled = true;
let audioCtx = null;
let scanTimer = null;

const dataConns = new Map();
const mediaCalls = new Map();
const participants = new Map();

const PEER_OPTS = {
    debug: 0,
    pingInterval: 5000,
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
        ]
    }
};

function playBeep(freq, dur = 0.08) {
    if (!rogerBeepEnabled) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        g.gain.setValueAtTime(0.14, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
}

function renderRoster() {
    rosterList.innerHTML = '';
    peerCount.textContent = `${participants.size} ${participants.size === 1 ? 'conectado' : 'conectados'}`;
    participants.forEach((info, id) => {
        const li = document.createElement('li');
        li.className = `roster-chip${info.talking ? ' roster-chip--tx' : ''}`;
        li.textContent = `${info.talking ? '🎙 ' : ''}${info.alias}${id === myId ? ' (Tú)' : ''}`;
        rosterList.appendChild(li);
    });
}

function broadcastData(msg) {
    dataConns.forEach(conn => {
        if (conn.open) conn.send(msg);
    });
}

function setMicEnabled(enabled) {
    isTransmitting = enabled;
    if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = enabled; });
    if (!peer || peer.destroyed) return;

    if (myId && participants.has(myId)) {
        participants.get(myId).talking = enabled;
        renderRoster();
    }
    broadcastData({ type: 'tx', id: myId, talking: enabled });

    if (enabled) {
        statusLed.className = 'topbar__led topbar__led--tx';
        statusBadge.textContent = mode === 'ptt' ? 'Transmitiendo (TX)' : 'Full-Duplex';
        pttButton.classList.toggle('ptt-btn--tx', mode === 'ptt');
        pttButton.classList.toggle('ptt-btn--duplex', mode === 'duplex');
        pttLabel.textContent = mode === 'ptt' ? 'HABLANDO' : 'CANAL ABIERTO';
        pttSub.textContent = mode === 'ptt' ? 'Suelta para escuchar' : 'Toca para silenciar';
    } else {
        statusLed.className = 'topbar__led topbar__led--ok';
        statusBadge.textContent = `Canal ${currentRoom}`;
        pttButton.classList.remove('ptt-btn--tx', 'ptt-btn--duplex');
        pttLabel.textContent = mode === 'ptt' ? 'PULSAR' : 'EN ESPERA';
        pttSub.textContent = mode === 'ptt' ? 'Mantén presionado para hablar' : 'Toca para abrir micrófono';
    }
}

function attachMediaCall(call) {
    const remoteId = call.peer;
    if (mediaCalls.has(remoteId)) {
        try { mediaCalls.get(remoteId).close(); } catch (e) {}
    }
    mediaCalls.set(remoteId, call);

    call.on('stream', (stream) => {
        let audio = document.getElementById(`audio-${remoteId}`);
        if (!audio) {
            audio = document.createElement('audio');
            audio.id = `audio-${remoteId}`;
            audio.autoplay = true;
            audio.playsInline = true;
            audioPool.appendChild(audio);
        }
        audio.srcObject = stream;
        audio.muted = !speakerEnabled;
        audio.play().catch(() => {});
    });

    const cleanupMedia = () => {
        mediaCalls.delete(remoteId);
        const audio = document.getElementById(`audio-${remoteId}`);
        if (audio) audio.remove();
    };

    if (call.peerConnection) {
        call.peerConnection.oniceconnectionstatechange = () => {
            const st = call.peerConnection.iceConnectionState;
            if (st === 'disconnected' || st === 'failed' || st === 'closed') cleanupMedia();
        };
    }
    call.on('close', cleanupMedia);
    call.on('error', cleanupMedia);
}

function setupDataConn(conn) {
    const pid = conn.peer;
    if (dataConns.has(pid)) {
        const old = dataConns.get(pid);
        if (old.open) return;
    }
    dataConns.set(pid, conn);

    conn.on('open', () => {
        conn.send({ type: 'hello', id: myId, alias: aliasInput.value.trim() || 'Operador' });
        if (localStream && !mediaCalls.has(pid)) {
            const call = peer.call(pid, localStream);
            if (call) attachMediaCall(call);
        }
    });

    conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello') {
            participants.set(msg.id, { alias: msg.alias || msg.id, talking: false });
            renderRoster();
        } else if (msg.type === 'tx' && participants.has(msg.id)) {
            participants.get(msg.id).talking = !!msg.talking;
            renderRoster();
        }
    });

    const removePeer = () => {
        if (dataConns.get(pid) === conn) dataConns.delete(pid);
        participants.delete(pid);
        renderRoster();
    };

    conn.on('close', removePeer);
    conn.on('error', removePeer);
}

function scanRoomSlots() {
    if (!peer || peer.destroyed || peer.disconnected) return;
    for (let s = 1; s <= MAX_SLOTS; s++) {
        const targetId = `KSM-SALA-${currentRoom}-${s}`;
        if (targetId === myId || dataConns.has(targetId)) continue;
        try {
            const conn = peer.connect(targetId, { reliable: true });
            if (conn) setupDataConn(conn);
        } catch (e) {}
    }
}

function leaveRoom() {
    if (scanTimer) {
        clearInterval(scanTimer);
        scanTimer = null;
    }
    dataConns.forEach(c => { try { c.close(); } catch (e) {} });
    dataConns.clear();
    mediaCalls.forEach(c => { try { c.close(); } catch (e) {} });
    mediaCalls.clear();
    participants.clear();
    audioPool.innerHTML = '';

    if (localStream) {
        localStream.getTracks().forEach(t => t.stop());
        localStream = null;
    }
    if (peer && !peer.destroyed) {
        try { peer.disconnect(); } catch (e) {}
        try { peer.destroy(); } catch (e) {}
    }
    peer = null;
    myId = null;

    pttButton.disabled = true;
    pttButton.classList.remove('ptt-btn--tx', 'ptt-btn--duplex');
    pttLabel.textContent = 'DESCONECTADO';
    pttSub.textContent = 'Entra a un canal para hablar';
    statusLed.className = 'topbar__led';
    statusBadge.textContent = 'Desconectado';
    joinBtn.textContent = 'Entrar al Canal';
    joinBtn.classList.remove('btn-join--leave');
    renderRoster();
}

async function joinRoom() {
    const room = roomInput.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const alias = aliasInput.value.trim() || 'Operador';
    if (!room) return;
    currentRoom = room;
    localStorage.setItem('ksm_multi_alias', alias);

    try {
        statusBadge.textContent = 'Abriendo mic...';
        localStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false
        });
        localStream.getAudioTracks().forEach(t => { t.enabled = false; });
    } catch (e) {
        statusBadge.textContent = 'Permite el micrófono';
        return;
    }

    tryClaimSlot(1, alias);
}

function tryClaimSlot(slot, alias) {
    if (slot > MAX_SLOTS) {
        statusBadge.textContent = 'Canal lleno (máx 8)';
        leaveRoom();
        return;
    }

    const desiredId = `KSM-SALA-${currentRoom}-${slot}`;
    peer = new Peer(desiredId, PEER_OPTS);

    peer.on('open', (id) => {
        myId = id;
        participants.set(myId, { alias, talking: false });
        renderRoster();
        pttButton.disabled = false;
        joinBtn.textContent = 'Salir del Canal';
        joinBtn.classList.add('btn-join--leave');
        setMicEnabled(mode === 'duplex');

        scanRoomSlots();
        if (scanTimer) clearInterval(scanTimer);
        scanTimer = setInterval(scanRoomSlots, 4000);
    });

    peer.on('connection', (conn) => setupDataConn(conn));

    peer.on('call', (incoming) => {
        incoming.answer(localStream);
        attachMediaCall(incoming);
    });

    peer.on('disconnected', () => {
        if (peer && !peer.destroyed) {
            try { peer.reconnect(); } catch (e) {}
        }
    });

    peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
            try { peer.destroy(); } catch (e) {}
            tryClaimSlot(slot + 1, alias);
            return;
        }
        // Ignore peer-unavailable during slot scanning
        if (err.type === 'peer-unavailable') return;
        statusBadge.textContent = `Error: ${err.type || 'red'}`;
    });
}

joinBtn.addEventListener('click', () => {
    if (peer) leaveRoom();
    else joinRoom();
});

document.querySelectorAll('.mode-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('mode-tab--active'));
        tab.classList.add('mode-tab--active');
        mode = tab.dataset.mode;
        if (peer && !pttButton.disabled) setMicEnabled(mode === 'duplex');
    });
});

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
    audioPool.querySelectorAll('audio').forEach(a => { a.muted = !speakerEnabled; });
    muteSpeakerBtn.textContent = `Altavoz: ${speakerEnabled ? 'ON' : 'OFF'}`;
});

beepToggleBtn.addEventListener('click', () => {
    rogerBeepEnabled = !rogerBeepEnabled;
    beepToggleBtn.textContent = `Roger Beep: ${rogerBeepEnabled ? 'ON' : 'OFF'}`;
});

function unlockApp() {
    licenseView.hidden = true;
    appView.hidden = false;
    renderRoster();
}

whatsappLicBtn.addEventListener('click', () => {
    const msg = encodeURIComponent(`Hola! Quiero activar KSM Handie Sala. Mi ID de dispositivo es: ${DEVICE_ID}`);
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
