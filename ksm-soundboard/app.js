const volSlider = document.getElementById('volSlider');
const volVal = document.getElementById('volVal');
const loopToggleBtn = document.getElementById('loopToggleBtn');
const stopAllBtn = document.getElementById('stopAllBtn');
const customPadsEl = document.getElementById('customPads');

let ctx = null;
let masterGain = null;
let loopMode = false;
const activeAudios = new Set();
const customSlots = [
    { name: 'Jingle 1', audio: null },
    { name: 'Jingle 2', audio: null },
    { name: 'Cortina 1', audio: null },
    { name: 'Cortina 2', audio: null }
];

function ensureAudioCtx() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = ctx.createGain();
        masterGain.gain.value = parseInt(volSlider.value, 10) / 100;
        masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
}

function playSynthFx(type) {
    ensureAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.connect(g);
    g.connect(masterGain);

    if (type === 'horn') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.setValueAtTime(420, now + 0.12);
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
        osc.start(now); osc.stop(now + 0.55);
    } else if (type === 'bell') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        g.gain.setValueAtTime(0.5, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        osc.start(now); osc.stop(now + 1.1);
    } else if (type === 'laser') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.3);
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now); osc.stop(now + 0.3);
    } else if (type === 'siren') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.linearRampToValueAtTime(950, now + 0.25);
        osc.frequency.linearRampToValueAtTime(600, now + 0.5);
        g.gain.setValueAtTime(0.25, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
        osc.start(now); osc.stop(now + 0.55);
    } else if (type === 'ding') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1318, now);
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        osc.start(now); osc.stop(now + 0.7);
    } else if (type === 'drop') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(36, now + 0.75);
        g.gain.setValueAtTime(0.75, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc.start(now); osc.stop(now + 0.8);
    } else if (type === 'drum') {
        for (let i = 0; i < 6; i++) {
            const o = ctx.createOscillator();
            const gn = ctx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(180 - i * 10, now + i * 0.08);
            gn.gain.setValueAtTime(0.4, now + i * 0.08);
            gn.gain.exponentialRampToValueAtTime(0.01, now + i * 0.08 + 0.07);
            o.connect(gn); gn.connect(masterGain);
            o.start(now + i * 0.08); o.stop(now + i * 0.08 + 0.07);
        }
    } else if (type === 'applause') {
        const bufferSize = ctx.sampleRate * 0.9;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        const gn = ctx.createGain();
        gn.gain.setValueAtTime(0.45, now);
        gn.gain.exponentialRampToValueAtTime(0.01, now + 0.9);
        noise.connect(filter); filter.connect(gn); gn.connect(masterGain);
        noise.start(now);
    }
}

document.querySelectorAll('.pad[data-fx]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        playSynthFx(btn.dataset.fx);
    });
});

function renderCustomSlots() {
    customPadsEl.innerHTML = '';
    customSlots.forEach((slot) => {
        const div = document.createElement('div');
        div.className = 'custom-slot';

        const playBtn = document.createElement('button');
        playBtn.className = 'custom-slot__play';
        playBtn.type = 'button';
        playBtn.textContent = slot.audio ? `▶ ${slot.name}` : `${slot.name} (vacío)`;
        playBtn.addEventListener('click', () => {
            if (!slot.audio) return;
            slot.audio.loop = loopMode;
            slot.audio.volume = parseInt(volSlider.value, 10) / 100;
            slot.audio.currentTime = 0;
            slot.audio.play().catch(() => {});
            activeAudios.add(slot.audio);
            playBtn.classList.add('custom-slot__play--active');
            slot.audio.onended = () => playBtn.classList.remove('custom-slot__play--active');
        });

        const label = document.createElement('label');
        label.className = 'custom-slot__load';
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'audio/*';
        input.hidden = true;
        input.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            slot.name = file.name.replace(/\.[^.]+$/, '');
            slot.audio = new Audio(URL.createObjectURL(file));
            renderCustomSlots();
        });
        const span = document.createElement('span');
        span.textContent = 'Cargar MP3/WAV';
        label.appendChild(input);
        label.appendChild(span);

        div.appendChild(playBtn);
        div.appendChild(label);
        customPadsEl.appendChild(div);
    });
}

volSlider.addEventListener('input', () => {
    volVal.textContent = `${volSlider.value}%`;
    const v = parseInt(volSlider.value, 10) / 100;
    if (masterGain) masterGain.gain.value = v;
    activeAudios.forEach(a => { a.volume = v; });
});

loopToggleBtn.addEventListener('click', () => {
    loopMode = !loopMode;
    loopToggleBtn.textContent = `Loop: ${loopMode ? 'ON' : 'OFF'}`;
    loopToggleBtn.classList.toggle('loop-pill--on', loopMode);
});

stopAllBtn.addEventListener('click', () => {
    activeAudios.forEach(a => {
        a.pause();
        a.currentTime = 0;
    });
    activeAudios.clear();
    document.querySelectorAll('.custom-slot__play--active').forEach(b => b.classList.remove('custom-slot__play--active'));
});

renderCustomSlots();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

