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

let peer = null;
let myId = null;
let hostId = null;
let isHost = false;
let localStream = null;
let mode = 'ptt';
let isTransmitting = false;
let speakerEnabled = true;
let rogerBeepEnabled = true;
let audioCtx = null;

const dataConns = new Map(); // peerId -> DataConnection
const mediaCalls = new Map(); // peerId -> MediaConnection
const participants = new Map(); // peerId -> { alias, talking }

const PEER_OPTS = {
    debug: 1,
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

function broadcastRoster() {
    if (!isHost) return;
    const list = [];
    participants.forEach((v, k) => list.push({ id: k, alias: v.alias, talking: v.talking }));
    broadcastData({ type: 'roster', list });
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
        statusBadge.textContent = isHost ? 'Canal (Host)' : 'En canal';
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

    call.on('close', () => {
        mediaCalls.delete(remoteId);
        const audio = document.getElementById(`audio-${remoteId}`);
        if (audio) audio.remove();
    });
}

function connectToPeer(targetId) {
    if (!targetId || targetId === myId || dataConns.has(targetId)) return;
    const conn = peer.connect(targetId, { metadata: { alias: aliasInput.value.trim() } });
    setupDataConn(conn);

    if (localStream && !mediaCalls.has(targetId)) {
        const call = peer.call(targetId, localStream);
        if (call) attachMediaCall(call);
    }
}

function setupDataConn(conn) {
    const pid = conn.peer;
    dataConns.set(pid, conn);

    conn.on('open', () => {
        conn.send({ type: 'hello', id: myId, alias: aliasInput.value.trim() });
    });

    conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello') {
            participants.set(msg.id, { alias: msg.alias || msg.id, talking: false });
            renderRoster();
            if (isHost) broadcastRoster();
        } else if (msg.type === 'roster' && Array.isArray(msg.list)) {
            msg.list.forEach(p => {
                participants.set(p.id, { alias: p.alias, talking: !!p.talking });
                if (p.id !== myId) connectToPeer(p.id);
            });
            renderRoster();
        } else if (msg.type === 'tx' && participants.has(msg.id)) {
            participants.get(msg.id).talking = !!msg.talking;
            renderRoster();
            if (isHost) broadcastData(msg);
        }
    });

    conn.on('close', () => {
        dataConns.delete(pid);
        participants.delete(pid);
        renderRoster();
        if (isHost) broadcastRoster();
    });
}

function leaveRoom() {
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
        try { peer.destroy(); } catch (e) {}
    }
    peer = null;
    myId = null;
    isHost = false;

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

    hostId = `KSM-SALA-${room}`;
    startPeer(hostId, true, alias);
}

function startPeer(desiredId, tryHost, alias) {
    peer = new Peer(desiredId, PEER_OPTS);

    peer.on('open', (id) => {
        myId = id;
        isHost = tryHost;
        participants.set(myId, { alias, talking: false });
        renderRoster();
        pttButton.disabled = false;
        joinBtn.textContent = 'Salir del Canal';
        joinBtn.classList.add('btn-join--leave');
        setMicEnabled(mode === 'duplex');

        if (!isHost) {
            connectToPeer(hostId);
        }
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
        if (err.type === 'unavailable-id' && tryHost) {
            try { peer.destroy(); } catch (e) {}
            const clientId = `${hostId}-${Math.floor(1000 + Math.random() * 9000)}`;
            startPeer(clientId, false, alias);
            return;
        }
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

renderRoster();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

