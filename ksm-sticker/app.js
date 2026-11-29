const canvas = document.getElementById('stickerCanvas');
const ctx = canvas.getContext('2d');
const imageInput = document.getElementById('imageInput');
const topTextInput = document.getElementById('topText');
const bottomTextInput = document.getElementById('bottomText');
const exportWebpBtn = document.getElementById('exportWebpBtn');
const exportPngBtn = document.getElementById('exportPngBtn');

let loadedImage = null;
let currentShape = 'rounded';
let currentEmoji = '😎';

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
        const scale = Math.max(size / loadedImage.width, size / loadedImage.height);
        const w = loadedImage.width * scale;
        const h = loadedImage.height * scale;
        ctx.drawImage(loadedImage, (size - w) / 2, (size - h) / 2, w, h);
    } else {
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(1, '#be185d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        ctx.font = '210px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(currentEmoji, size / 2, size / 2 - 10);
    }

    ctx.restore();

    // Sticker white border
    ctx.save();
    drawClipPath(size);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    drawMemeText(topTextInput.value.trim(), 74);
    drawMemeText(bottomTextInput.value.trim(), 436);
}

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
            loadedImage = img;
            renderSticker();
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
        renderSticker();
    });
});

topTextInput.addEventListener('input', renderSticker);
bottomTextInput.addEventListener('input', renderSticker);

function downloadSticker(mime, ext) {
    const link = document.createElement('a');
    link.download = `ksm-sticker-${Date.now()}.${ext}`;
    link.href = canvas.toDataURL(mime, 0.95);
    link.click();
}

exportWebpBtn.addEventListener('click', () => downloadSticker('image/webp', 'webp'));
exportPngBtn.addEventListener('click', () => downloadSticker('image/png', 'png'));

renderSticker();

