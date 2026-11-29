const video = document.getElementById('video');
const scanCanvas = document.getElementById('scanCanvas');
const ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
const toggleCamBtn = document.getElementById('toggleCamBtn');
const fileScanInput = document.getElementById('fileScanInput');
const camBadge = document.getElementById('camBadge');
const resultCard = document.getElementById('resultCard');
const resultText = document.getElementById('resultText');
const copyResultBtn = document.getElementById('copyResultBtn');
const openResultBtn = document.getElementById('openResultBtn');
const historyList = document.getElementById('historyList');
const clearHistBtn = document.getElementById('clearHistBtn');

let stream = null;
let scanning = false;
let history = JSON.parse(localStorage.getItem('ksm_scanner_history') || '[]');

function renderHistory() {
    historyList.innerHTML = '';
    if (history.length === 0) {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.textContent = 'Sin códigos escaneados todavía.';
        historyList.appendChild(li);
        return;
    }
    history.forEach(item => {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.textContent = item;
        li.addEventListener('click', () => showResult(item, false));
        historyList.appendChild(li);
    });
}

function showResult(text, save = true) {
    resultCard.hidden = false;
    resultText.textContent = text;
    const isUrl = /^https?:\/\//i.test(text);
    openResultBtn.hidden = !isUrl;
    openResultBtn.onclick = () => window.open(text, '_blank', 'noopener,noreferrer');

    if (save) {
        if (navigator.vibrate) navigator.vibrate(50);
        history = [text, ...history.filter(h => h !== text)].slice(0, 10);
        localStorage.setItem('ksm_scanner_history', JSON.stringify(history));
        renderHistory();
    }
}

function stopCamera() {
    scanning = false;
    if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
    }
    video.srcObject = null;
    toggleCamBtn.textContent = 'Iniciar Cámara';
    camBadge.textContent = 'Detenida';
}

function tick() {
    if (!scanning) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
        scanCanvas.width = video.videoWidth;
        scanCanvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
        const imgData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data) {
            showResult(code.data);
            stopCamera();
            camBadge.textContent = '¡Detectado!';
            return;
        }
    }
    requestAnimationFrame(tick);
}

toggleCamBtn.addEventListener('click', async () => {
    if (scanning) {
        stopCamera();
        return;
    }
    try {
        camBadge.textContent = 'Abriendo...';
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        video.srcObject = stream;
        await video.play();
        scanning = true;
        toggleCamBtn.textContent = 'Detener Cámara';
        camBadge.textContent = 'Escaneando';
        requestAnimationFrame(tick);
    } catch (err) {
        camBadge.textContent = 'Sin permiso de cámara';
    }
});

fileScanInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
            scanCanvas.width = img.width;
            scanCanvas.height = img.height;
            ctx.drawImage(img, 0, 0);
            const imgData = ctx.getImageData(0, 0, img.width, img.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code && code.data) {
                showResult(code.data);
                camBadge.textContent = '¡Detectado!';
            } else {
                camBadge.textContent = 'No se detectó QR';
            }
        };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
});

copyResultBtn.addEventListener('click', async () => {
    const text = resultText.textContent;
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch (e) {}
    copyResultBtn.textContent = '¡Copiado!';
    setTimeout(() => { copyResultBtn.textContent = 'Copiar'; }, 1200);
});

clearHistBtn.addEventListener('click', () => {
    history = [];
    localStorage.removeItem('ksm_scanner_history');
    renderHistory();
});

renderHistory();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

