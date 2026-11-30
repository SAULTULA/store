(() => {
  const PAD_FREQS = [329.63, 261.63, 220.0, 164.81]; // E4, C4, A3, E3
  const STORAGE_KEY_CLASSIC = 'ksm_simon_best_classic';
  const STORAGE_KEY_EXTREME = 'ksm_simon_best_extreme';

  const pads = Array.from(document.querySelectorAll('.simon-pad'));
  const scoreEl = document.getElementById('scoreValue');
  const bestEl = document.getElementById('bestValue');
  const statusEl = document.getElementById('statusText');
  const hintEl = document.getElementById('hintText');
  const startBtn = document.getElementById('startBtn');
  const modeClassicBtn = document.getElementById('modeClassic');
  const modeExtremeBtn = document.getElementById('modeExtreme');
  const soundToggleBtn = document.getElementById('soundToggle');

  let audioCtx = null;
  let sequence = [];
  let userIndex = 0;
  let mode = 'classic';
  let isPlayingSequence = false;
  let isGameActive = false;
  let soundEnabled = true;

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, durationMs, type = 'sine') {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.28, audioCtx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000 + 0.02);
  }

  function getBestKey() {
    return mode === 'extreme' ? STORAGE_KEY_EXTREME : STORAGE_KEY_CLASSIC;
  }

  function loadBest() {
    return parseInt(localStorage.getItem(getBestKey()) || '0', 10);
  }

  function saveBest(val) {
    const current = loadBest();
    if (val > current) {
      localStorage.setItem(getBestKey(), String(val));
      bestEl.textContent = String(val);
    }
  }

  function updateBestDisplay() {
    bestEl.textContent = String(loadBest());
  }

  function setPadsDisabled(disabled) {
    pads.forEach(p => {
      p.disabled = disabled;
    });
  }

  function flashPad(padIndex, durationMs) {
    return new Promise(resolve => {
      const pad = pads[padIndex];
      if (!pad) return resolve();
      pad.classList.add('simon-pad--lit');
      playTone(PAD_FREQS[padIndex], durationMs, 'triangle');
      setTimeout(() => {
        pad.classList.remove('simon-pad--lit');
        resolve();
      }, durationMs);
    });
  }

  function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getTiming() {
    if (mode === 'extreme') {
      const speedFactor = Math.max(150, 340 - sequence.length * 14);
      return { lit: speedFactor, gap: Math.max(70, Math.floor(speedFactor * 0.42)) };
    }
    const lit = Math.max(250, 480 - sequence.length * 10);
    return { lit, gap: 150 };
  }

  async function playSequence() {
    isPlayingSequence = true;
    setPadsDisabled(true);
    statusEl.textContent = 'OBSERVA';
    hintEl.textContent = `Nivel ${sequence.length}: memoriza la secuencia.`;

    await wait(350);
    const { lit, gap } = getTiming();

    for (let i = 0; i < sequence.length; i += 1) {
      if (!isGameActive) return;
      await flashPad(sequence[i], lit);
      await wait(gap);
    }

    if (!isGameActive) return;
    isPlayingSequence = false;
    setPadsDisabled(false);
    userIndex = 0;
    statusEl.textContent = 'TU TURNO';
    hintEl.textContent = 'Repite la secuencia tocando los pads.';
  }

  function nextRound() {
    const nextPad = Math.floor(Math.random() * 4);
    sequence.push(nextPad);
    scoreEl.textContent = String(sequence.length - 1);
    saveBest(sequence.length - 1);
    playSequence();
  }

  function startGame() {
    ensureAudio();
    sequence = [];
    userIndex = 0;
    isGameActive = true;
    scoreEl.textContent = '0';
    startBtn.textContent = 'REINICIAR';
    nextRound();
  }

  function handleGameOver() {
    isGameActive = false;
    isPlayingSequence = false;
    setPadsDisabled(true);
    playTone(110, 450, 'sawtooth');
    const reached = Math.max(0, sequence.length - 1);
    saveBest(reached);
    statusEl.textContent = 'FIN';
    hintEl.textContent = `Error en nivel ${sequence.length}. Puntuación final: ${reached}.`;
    startBtn.textContent = 'JUGAR';
  }

  async function handlePadInput(padIndex) {
    if (!isGameActive || isPlayingSequence) return;
    flashPad(padIndex, 200);

    if (sequence[userIndex] === padIndex) {
      userIndex += 1;
      if (userIndex === sequence.length) {
        scoreEl.textContent = String(sequence.length);
        saveBest(sequence.length);
        setPadsDisabled(true);
        statusEl.textContent = 'BIEN';
        await wait(550);
        if (isGameActive) nextRound();
      }
    } else {
      handleGameOver();
    }
  }

  function setMode(newMode) {
    if (isGameActive) return;
    mode = newMode;
    modeClassicBtn.classList.toggle('simon-mode--active', mode === 'classic');
    modeExtremeBtn.classList.toggle('simon-mode--active', mode === 'extreme');
    updateBestDisplay();
    hintEl.textContent =
      mode === 'extreme'
        ? 'Modo Velocidad Extrema: los pulsos se aceleran en cada ronda.'
        : 'Modo Clásico: ritmo equilibrado para entrenar tu memoria.';
  }

  pads.forEach(pad => {
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      const idx = parseInt(pad.dataset.pad, 10);
      handlePadInput(idx);
    });
  });

  startBtn.addEventListener('click', startGame);
  modeClassicBtn.addEventListener('click', () => setMode('classic'));
  modeExtremeBtn.addEventListener('click', () => setMode('extreme'));

  soundToggleBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundToggleBtn.textContent = soundEnabled ? 'Sonido: ON' : 'Sonido: OFF';
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  setPadsDisabled(true);
  updateBestDisplay();
})();

