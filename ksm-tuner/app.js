(() => {
  const INSTRUMENTS = {
    guitar: {
      label: 'Afinación Estándar (EADGBE)',
      strings: [
        { note: 'E2', label: '6ª E', freq: 82.41 },
        { note: 'A2', label: '5ª A', freq: 110.0 },
        { note: 'D3', label: '4ª D', freq: 146.83 },
        { note: 'G3', label: '3ª G', freq: 196.0 },
        { note: 'B3', label: '2ª B', freq: 246.94 },
        { note: 'E4', label: '1ª E', freq: 329.63 }
      ]
    },
    bass: {
      label: 'Bajo 4 Cuerdas (EADG)',
      strings: [
        { note: 'E1', label: '4ª E', freq: 41.2 },
        { note: 'A1', label: '3ª A', freq: 55.0 },
        { note: 'D2', label: '2ª D', freq: 73.42 },
        { note: 'G2', label: '1ª G', freq: 98.0 }
      ]
    },
    ukulele: {
      label: 'Ukelele Estándar (GCEA)',
      strings: [
        { note: 'G4', label: '4ª G', freq: 392.0 },
        { note: 'C4', label: '3ª C', freq: 261.63 },
        { note: 'E4', label: '2ª E', freq: 329.63 },
        { note: 'A4', label: '1ª A', freq: 440.0 }
      ]
    }
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const micToggleBtn = document.getElementById('micToggleBtn');
  const micBtnText = document.getElementById('micBtnText');
  const instButtons = Array.from(document.querySelectorAll('.tuner-inst'));
  const tuningLabel = document.getElementById('tuningLabel');
  const stringsGrid = document.getElementById('stringsGrid');
  const needleEl = document.getElementById('needleEl');
  const noteDisplay = document.getElementById('noteDisplay');
  const freqDisplay = document.getElementById('freqDisplay');
  const centsDisplay = document.getElementById('centsDisplay');
  const statusDisplay = document.getElementById('statusDisplay');

  let currentInstrument = 'guitar';
  let audioCtx = null;
  let analyser = null;
  let mediaStream = null;
  let rafId = null;
  let isListening = false;
  let sampleBuffer = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playReferenceTone(freq, btnEl) {
    ensureAudioContext();
    if (!audioCtx) return;

    document.querySelectorAll('.tuner-string-btn').forEach(b => b.classList.remove('tuner-string-btn--active'));
    btnEl.classList.add('tuner-string-btn--active');

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.42);
    osc2.stop(now + 1.42);

    setTimeout(() => {
      btnEl.classList.remove('tuner-string-btn--active');
    }, 1200);
  }

  function renderStrings() {
    const data = INSTRUMENTS[currentInstrument];
    tuningLabel.textContent = data.label;
    stringsGrid.innerHTML = '';

    data.strings.forEach(str => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tuner-string-btn';
      btn.innerHTML = `
        <span class="tuner-string-btn__note">${str.label}</span>
        <span class="tuner-string-btn__freq">${str.freq.toFixed(1)} Hz</span>
      `;
      btn.addEventListener('click', () => playReferenceTone(str.freq, btn));
      stringsGrid.appendChild(btn);
    });
  }

  function autoCorrelate(buf, sampleRate) {
    const size = buf.length;
    let rms = 0;
    for (let i = 0; i < size; i += 1) {
      const val = buf[i];
      rms += val * val;
    }
    rms = Math.sqrt(rms / size);
    if (rms < 0.012) return -1;

    let r1 = 0;
    let r2 = size - 1;
    const thres = 0.2;
    for (let i = 0; i < size / 2; i += 1) {
      if (Math.abs(buf[i]) < thres) {
        r1 = i;
        break;
      }
    }
    for (let i = 1; i < size / 2; i += 1) {
      if (Math.abs(buf[size - i]) < thres) {
        r2 = size - i;
        break;
      }
    }

    const trimmed = buf.slice(r1, r2);
    const len = trimmed.length;
    if (len < 16) return -1;

    const c = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      let sum = 0;
      for (let j = 0; j < len - i; j += 1) {
        sum += trimmed[j] * trimmed[j + i];
      }
      c[i] = sum;
    }

    let d = 0;
    while (d < len - 1 && c[d] > c[d + 1]) d += 1;

    let maxval = -1;
    let maxpos = -1;
    for (let i = d; i < len; i += 1) {
      if (c[i] > maxval) {
        maxval = c[i];
        maxpos = i;
      }
    }

    if (maxpos <= 0 || maxpos >= len - 1) return -1;

    const x1 = c[maxpos - 1];
    const x2 = c[maxpos];
    const x3 = c[maxpos + 1];
    const a = (x1 + x3 - 2 * x2) / 2;
    const b = (x3 - x1) / 2;
    const T0 = a ? maxpos - b / (2 * a) : maxpos;

    return sampleRate / T0;
  }

  function findClosestTarget(freq) {
    const strings = INSTRUMENTS[currentInstrument].strings;
    let closestStr = strings[0];
    let minCentsDiff = Infinity;

    for (const s of strings) {
      const cents = 1200 * Math.log2(freq / s.freq);
      if (Math.abs(cents) < Math.abs(minCentsDiff)) {
        minCentsDiff = cents;
        closestStr = s;
      }
    }

    if (Math.abs(minCentsDiff) <= 120) {
      return { note: closestStr.note, cents: minCentsDiff, targetLabel: closestStr.label };
    }

    const noteNum = 12 * Math.log2(freq / 440) + 69;
    const rounded = Math.round(noteNum);
    const noteName = NOTE_NAMES[((rounded % 12) + 12) % 12];
    const octave = Math.floor(rounded / 12) - 1;
    const refFreq = 440 * Math.pow(2, (rounded - 69) / 12);
    const cents = 1200 * Math.log2(freq / refFreq);
    return { note: `${noteName}${octave}`, cents, targetLabel: `${noteName}${octave}` };
  }

  function updateMeter(freq) {
    if (freq <= 0 || freq < 30 || freq > 1200) return;

    const { note, cents, targetLabel } = findClosestTarget(freq);
    const clampedCents = Math.max(-50, Math.min(50, cents));
    const percent = 50 + clampedCents;

    needleEl.style.left = `${percent}%`;
    noteDisplay.textContent = note;
    freqDisplay.textContent = `${freq.toFixed(1)} Hz`;
    centsDisplay.textContent = `${cents >= 0 ? '+' : ''}${Math.round(cents)} cents`;

    needleEl.classList.remove('tuner-meter__needle--tuned', 'tuner-meter__needle--flat', 'tuner-meter__needle--sharp');
    noteDisplay.classList.remove('tuner-readout__note--tuned');

    if (Math.abs(cents) <= 5) {
      needleEl.classList.add('tuner-meter__needle--tuned');
      noteDisplay.classList.add('tuner-readout__note--tuned');
      statusDisplay.textContent = `¡Afinado! (${targetLabel})`;
    } else if (cents < -5) {
      needleEl.classList.add('tuner-meter__needle--flat');
      statusDisplay.textContent = `Muy bajo (${targetLabel}) — tensa la cuerda`;
    } else {
      needleEl.classList.add('tuner-meter__needle--sharp');
      statusDisplay.textContent = `Muy alto (${targetLabel}) — afloja la cuerda`;
    }
  }

  function detectLoop() {
    if (!isListening || !analyser) return;
    analyser.getFloatTimeDomainData(sampleBuffer);
    const pitch = autoCorrelate(sampleBuffer, audioCtx.sampleRate);
    if (pitch !== -1) {
      updateMeter(pitch);
    }
    rafId = requestAnimationFrame(detectLoop);
  }

  async function toggleMic() {
    if (isListening) {
      isListening = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
      }
      micToggleBtn.classList.remove('tuner-mic-btn--active');
      micBtnText.textContent = 'Activar Mic';
      statusDisplay.textContent = 'Micrófono pausado';
      return;
    }

    try {
      ensureAudioContext();
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
      const source = audioCtx.createMediaStreamSource(mediaStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 4096;
      sampleBuffer = new Float32Array(analyser.fftSize);
      source.connect(analyser);

      isListening = true;
      micToggleBtn.classList.add('tuner-mic-btn--active');
      micBtnText.textContent = 'Escuchando';
      statusDisplay.textContent = 'Toca una cuerda cerca del micrófono...';
      detectLoop();
    } catch (err) {
      statusDisplay.textContent = 'Permiso de micrófono denegado o no disponible.';
    }
  }

  instButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      currentInstrument = btn.dataset.inst;
      instButtons.forEach(b => b.classList.remove('tuner-inst--active'));
      btn.classList.add('tuner-inst--active');
      renderStrings();
      noteDisplay.textContent = '--';
      freqDisplay.textContent = '0.0 Hz';
      centsDisplay.textContent = '0 cents';
      needleEl.style.left = '50%';
    });
  });

  micToggleBtn.addEventListener('click', toggleMic);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  renderStrings();
})();

