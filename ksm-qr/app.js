let currentType = 'url';
let currentColor = '#0f172a';
let history = JSON.parse(localStorage.getItem('ksm_qr_history') || '[]');

const urlFields = document.getElementById('urlFields');
const wifiFields = document.getElementById('wifiFields');
const qrText = document.getElementById('qrText');
const wifiSsid = document.getElementById('wifiSsid');
const wifiPass = document.getElementById('wifiPass');
const generateBtn = document.getElementById('generateBtn');
const downloadBtn = document.getElementById('downloadBtn');
const qrCanvas = document.getElementById('qrCanvas');
const qrCaption = document.getElementById('qrCaption');
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

function getPayload() {
    if (currentType === 'wifi') {
        const ssid = wifiSsid.value.trim();
        const pass = wifiPass.value;
        if (!ssid) return '';
        return `WIFI:T:WPA;S:${ssid};P:${pass};;`;
    }
    return qrText.value.trim();
}

function drawQR(text) {
    const ctx = qrCanvas.getContext('2d');
    const size = qrCanvas.width;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    try {
        const mat = KSMQR.buildMatrix(text);
        const n = mat.length;
        const quiet = 2;
        const cell = Math.floor(size / (n + quiet * 2));
        const offset = Math.floor((size - cell * n) / 2);

        ctx.fillStyle = currentColor;
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                if (mat[r][c] === 1) {
                    ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
                }
            }
        }
        qrCaption.textContent = text;
        return true;
    } catch (err) {
        qrCaption.textContent = err.message;
        return false;
    }
}

function addHistory(text) {
    history = [text, ...history.filter(item => item !== text)].slice(0, 6);
    localStorage.setItem('ksm_qr_history', JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    historyList.innerHTML = '';
    history.forEach(item => {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.textContent = item;
        li.addEventListener('click', () => {
            if (item.startsWith('WIFI:')) {
                switchType('wifi');
            } else {
                switchType('url');
                qrText.value = item;
            }
            drawQR(item);
        });
        historyList.appendChild(li);
    });
}

function switchType(type) {
    currentType = type;
    urlFields.hidden = type !== 'url';
    wifiFields.hidden = type !== 'wifi';
    document.querySelectorAll('.type-tabs__btn').forEach(btn => {
        btn.classList.toggle('type-tabs__btn--active', btn.dataset.type === type);
    });
}

document.querySelectorAll('.type-tabs__btn').forEach(btn => {
    btn.addEventListener('click', () => switchType(btn.dataset.type));
});

document.querySelectorAll('.swatch').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.swatch').forEach(s => s.classList.remove('swatch--active'));
        btn.classList.add('swatch--active');
        currentColor = btn.dataset.color;
        const payload = getPayload();
        if (payload) drawQR(payload);
    });
});

generateBtn.addEventListener('click', () => {
    const payload = getPayload();
    if (!payload) {
        qrCaption.textContent = 'Ingresa un texto o nombre de red Wi-Fi.';
        return;
    }
    if (drawQR(payload)) {
        addHistory(payload);
    }
});

downloadBtn.addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `ksm-qr-${Date.now()}.png`;
    link.href = qrCanvas.toDataURL('image/png');
    link.click();
});

clearHistoryBtn.addEventListener('click', () => {
    history = [];
    localStorage.removeItem('ksm_qr_history');
    renderHistory();
});

drawQR(qrText.value);
renderHistory();

