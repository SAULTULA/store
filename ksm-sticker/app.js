const canvas = document.getElementById('stickerCanvas');
const ctx = canvas.getContext('2d');
const imageInput = document.getElementById('imageInput');
const topTextInput = document.getElementById('topText');
const bottomTextInput = document.getElementById('bottomText');
const zoomRange = document.getElementById('zoomRange');
const rotateRange = document.getElementById('rotateRange');
const zoomVal = document.getElementById('zoomVal');
const rotateVal = document.getElementById('rotateVal');
const resetCropBtn = document.getElementById('resetCropBtn');
const exportWebpBtn = document.getElementById('exportWebpBtn');
const exportPngBtn = document.getElementById('exportPngBtn');
const saveStatus = document.getElementById('saveStatus');

let loadedImage = null;
let currentShape = 'rounded';
let currentEmoji = '😎';
let zoom = 1;
let rotation = 0;
let offsetX = 0;
let offsetY = 0;
let isDragging = false;
let lastX = 0;
let lastY = 0;

function drawClipPath(size) {
    ctx.beginPath();
    if (currentShape === 'circle') {
        ctx.arc(size / 2, size / 2, size / 2 - 12, 0, Math.PI * 2);
    } else if (currentShape === 'rounded') {
        const r = 72, pad = 12, w = size - pad * 2;
        ctx.moveTo(pad + r, pad);
        ctx.lineTo(pad + w - r, pad);
        ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
        ctx.lineTo(pad + w, pad + w - r);
        ctx.quadraticCurveTo(pad + w, pad + w, pad + w - r, pad + w);
        ctx.lineTo(pad + r, pad + w);
        ctx.quadraticCurveTo(pad, pad + w, pad, pad + w - r);
        ctx.lineTo(pad, pad + r);
        ctx.quadraticCurveTo(pad, pad, pad + r, pad);
    } else {
        ctx.rect(12, 12, size - 24, size - 24);
    }
    ctx.closePath();
}

function drawMemeText(text, y) {
    if (!text) return;
    const upper = text.toUpperCase();
    ctx.font = '900 48px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#ffffff';
    ctx.strokeText(upper, 256, y, 450);
    ctx.fillText(upper, 256, y, 450);
}

function renderSticker() {
    const size = 512;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    drawClipPath(size);
    ctx.clip();

    if (loadedImage) {
        const baseScale = Math.max(size / loadedImage.width, size / loadedImage.height);
        const w = loadedImage.width * baseScale * zoom;
        const h = loadedImage.height * baseScale * zoom;

        ctx.translate(size / 2 + offsetX, size / 2 + offsetY);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(loadedImage, -w / 2, -h / 2, w, h);
    } else {
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(1, '#be185d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        ctx.translate(size / 2 + offsetX, size / 2 + offsetY);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(zoom, zoom);
        ctx.font = '210px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(currentEmoji, 0, 0);
    }

    ctx.restore();

    ctx.save();
    drawClipPath(size);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    drawMemeText(topTextInput.value.trim(), 74);
    drawMemeText(bottomTextInput.value.trim(), 436);
}

function resetTransform() {
    zoom = 1;
    rotation = 0;
    offsetX = 0;
    offsetY = 0;
    zoomRange.value = '1';
    rotateRange.value = '0';
    zoomVal.textContent = '1.0x';
    rotateVal.textContent = '0°';
    renderSticker();
}

// Pointer drag to pan
canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const scaleFactor = 512 / canvas.clientWidth;
    offsetX += (e.clientX - lastX) * scaleFactor;
    offsetY += (e.clientY - lastY) * scaleFactor;
    lastX = e.clientX;
    lastY = e.clientY;
    renderSticker();
});

canvas.addEventListener('pointerup', () => { isDragging = false; });
canvas.addEventListener('pointercancel', () => { isDragging = false; });

zoomRange.addEventListener('input', () => {
    zoom = parseFloat(zoomRange.value);
    zoomVal.textContent = `${zoom.toFixed(2)}x`;
    renderSticker();
});

rotateRange.addEventListener('input', () => {
    rotation = parseInt(rotateRange.value, 10);
    rotateVal.textContent = `${rotation}°`;
    renderSticker();
});

resetCropBtn.addEventListener('click', resetTransform);

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
            loadedImage = img;
            resetTransform();
        };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
});

document.querySelectorAll('.shape-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.shape-btn').forEach(b => b.classList.remove('shape-btn--active'));
        btn.classList.add('shape-btn--active');
        currentShape = btn.dataset.shape;
        renderSticker();
    });
});

document.querySelectorAll('.emoji-chip').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.emoji-chip').forEach(b => b.classList.remove('emoji-chip--active'));
        btn.classList.add('emoji-chip--active');
        loadedImage = null;
        currentEmoji = btn.dataset.emoji;
        resetTransform();
    });
});

topTextInput.addEventListener('input', renderSticker);
bottomTextInput.addEventListener('input', renderSticker);

function downloadSticker(mime, ext) {
    const fileName = `ksm-sticker-${Date.now()}.${ext}`;
    const dataUrl = canvas.toDataURL(mime, 0.95);

    if (window.AndroidBridge && typeof window.AndroidBridge.saveImage === 'function') {
        const ok = window.AndroidBridge.saveImage(dataUrl, fileName, mime);
        saveStatus.textContent = ok
            ? `¡Guardado en Galería (Pictures/KSM/${fileName})!`
            : 'No se pudo guardar la imagen.';
        return;
    }

    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();
    saveStatus.textContent = `Descargado: ${fileName}`;
}

exportWebpBtn.addEventListener('click', () => downloadSticker('image/webp', 'webp'));
exportPngBtn.addEventListener('click', () => downloadSticker('image/png', 'png'));

renderSticker();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
