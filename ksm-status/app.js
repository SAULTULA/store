const FONT_MAPS = {
    normal: null,
    bold: { upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce },
    italic: { upper: 0x1d468, lower: 0x1d482, digit: null },
    mono: { upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 },
    caps: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ',
    circle: { upper: 0x24b6, lower: 0x24d0, digit: null }
};

const FRAMES = {
    none: (t) => t,
    sparkle: (t) => `✨━━━━━━━━━━✨\n${t}\n✨━━━━━━━━━━✨`,
    promo: (t) => `🔥 ▸▸ ATENCIÓN ◂◂ 🔥\n${t}\n📲 ¡Escríbeme al privado!`,
    box: (t) => `╔══════════════╗\n  ${t}\n╚══════════════╝`
};

const THEMES = {
    emerald: ['#064e3b', '#10b981'],
    cyber: ['#1e1b4b', '#06b6d4'],
    sunset: ['#7c2d12', '#ec4899'],
    dark: ['#090e1a', '#334155'],
    gold: ['#451a03', '#d97706']
};

const TEMPLATES = {
    motivacion: [
        '🚀 Disciplina es hacer lo que toca, incluso cuando no hay ganas.',
        '✨ Pequeños pasos diarios construyen resultados gigantes.',
        '🔥 No compitas con nadie, supera tu versión de ayer.',
        '🎯 Enfócate en el progreso, no en la perfección.'
    ],
    negocios: [
        '⚡ ¡Nuevo stock disponible! Escríbeme al privado para catálogo y precios.',
        '💼 Trabajamos para darte la mejor calidad al mejor precio. ¡Consúltanos!',
        '📦 Envíos rápidos y atención personalizada hoy. ¡Haz tu pedido!',
        '⭐ Promo especial solo por hoy. ¡Pregunta sin compromiso!'
    ],
    encuestas: [
        '🤔 Pregunta rápida: ¿Café ☕ o Mate 🧉 para arrancar el día?',
        '📲 ¿Qué producto te gustaría ver en la próxima promo? ¡Leo respuestas!',
        '🎯 Del 1 al 10, ¿cómo viene tu semana hasta ahora?',
        '⚡ Vota con un emoji: 🔥 si estás activo hoy o 😴 si necesitas descanso.'
    ],
    humor: [
        '😎 Mi nivel de batería y mis ganas de trabajar están al 3%.',
        '☕ Primero el café, después existo.',
        '📱 Viendo estados porque dormir es para los débiles.',
        '🙃 Todo bajo control (mentira, pero se ve bonito).'
    ]
};

let currentFont = 'normal';
let currentFrame = 'none';
let currentCat = 'motivacion';
let currentTheme = 'emerald';
let favorites = JSON.parse(localStorage.getItem('ksm_status_favs') || '[]');

const statusInput = document.getElementById('statusInput');
const previewText = document.getElementById('previewText');
const copyBtn = document.getElementById('copyBtn');
const waBtn = document.getElementById('waBtn');
const favBtn = document.getElementById('favBtn');
const templateList = document.getElementById('templateList');
const randomBtn = document.getElementById('randomBtn');
const textControls = document.getElementById('textControls');
const cardControls = document.getElementById('cardControls');
const cardCanvas = document.getElementById('cardCanvas');
const authorInput = document.getElementById('authorInput');
const saveCardBtn = document.getElementById('saveCardBtn');
const cardStatus = document.getElementById('cardStatus');

function transformText(text, font) {
    if (font === 'normal') return text;
    if (font === 'caps') {
        return [...text].map(ch => {
            const code = ch.toLowerCase().charCodeAt(0);
            if (code >= 97 && code <= 122) return FONT_MAPS.caps[code - 97];
            return ch;
        }).join('');
    }
    const map = FONT_MAPS[font];
    return [...text].map(ch => {
        const c = ch.charCodeAt(0);
        if (c >= 65 && c <= 90 && map.upper) return String.fromCodePoint(map.upper + (c - 65));
        if (c >= 97 && c <= 122 && map.lower) return String.fromCodePoint(map.lower + (c - 97));
        if (c >= 48 && c <= 57 && map.digit) return String.fromCodePoint(map.digit + (c - 48));
        return ch;
    }).join('');
}

function updatePreview() {
    const styled = transformText(statusInput.value, currentFont);
    previewText.textContent = FRAMES[currentFrame](styled);
    renderCard();
}

function wrapLines(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line);
            line = w;
        } else {
            line = test;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function renderCard() {
    const ctx = cardCanvas.getContext('2d');
    const w = cardCanvas.width;
    const h = cardCanvas.height;
    const [c1, c2] = THEMES[currentTheme];

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle glass card
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.roundRect(44, 180, w - 88, h - 360, 32);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const raw = statusInput.value.trim() || 'Escribe tu frase aquí';
    const lines = wrapLines(ctx, raw, w - 140);
    const lineHeight = 46;
    const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, startY + i * lineHeight));

    const author = authorInput.value.trim();
    if (author) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.font = '600 22px sans-serif';
        ctx.fillText(author, w / 2, h - 120);
    }
}

function renderTemplates() {
    templateList.innerHTML = '';
    const items = currentCat === 'favoritos' ? favorites : (TEMPLATES[currentCat] || []);
    if (items.length === 0) {
        const li = document.createElement('li');
        li.className = 'template-item';
        li.textContent = 'Aún no tienes favoritos guardados. Toca "★ Guardar" arriba.';
        templateList.appendChild(li);
        return;
    }
    items.forEach(txt => {
        const li = document.createElement('li');
        li.className = 'template-item';
        li.textContent = txt;
        li.addEventListener('click', () => {
            statusInput.value = txt;
            updatePreview();
        });
        templateList.appendChild(li);
    });
}

document.querySelectorAll('.mode-switch__btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-switch__btn').forEach(b => b.classList.remove('mode-switch__btn--active'));
        btn.classList.add('mode-switch__btn--active');
        const isText = btn.dataset.view === 'text';
        textControls.hidden = !isText;
        cardControls.hidden = isText;
        if (!isText) renderCard();
    });
});

statusInput.addEventListener('input', updatePreview);
authorInput.addEventListener('input', renderCard);

document.querySelectorAll('.style-pill').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.style-pill').forEach(b => b.classList.remove('style-pill--active'));
        btn.classList.add('style-pill--active');
        currentFont = btn.dataset.font;
        updatePreview();
    });
});

document.querySelectorAll('.frame-pill').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.frame-pill').forEach(b => b.classList.remove('frame-pill--active'));
        btn.classList.add('frame-pill--active');
        currentFrame = btn.dataset.frame;
        updatePreview();
    });
});

document.querySelectorAll('.theme-dot').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.theme-dot').forEach(b => b.classList.remove('theme-dot--active'));
        btn.classList.add('theme-dot--active');
        currentTheme = btn.dataset.theme;
        renderCard();
    });
});

document.querySelectorAll('.emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        statusInput.value = `${statusInput.value} ${btn.dataset.emoji}`.trim();
        updatePreview();
    });
});

document.querySelectorAll('.cat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('cat-tab--active'));
        btn.classList.add('cat-tab--active');
        currentCat = btn.dataset.cat;
        renderTemplates();
    });
});

randomBtn.addEventListener('click', () => {
    const items = TEMPLATES[currentCat === 'favoritos' ? 'motivacion' : currentCat];
    const pick = items[Math.floor(Math.random() * items.length)];
    statusInput.value = pick;
    updatePreview();
});

favBtn.addEventListener('click', () => {
    const txt = statusInput.value.trim();
    if (!txt) return;
    favorites = [txt, ...favorites.filter(f => f !== txt)].slice(0, 12);
    localStorage.setItem('ksm_status_favs', JSON.stringify(favorites));
    favBtn.textContent = '★ ¡Guardado!';
    setTimeout(() => { favBtn.textContent = '★ Guardar'; }, 1200);
    if (currentCat === 'favoritos') renderTemplates();
});

copyBtn.addEventListener('click', async () => {
    const text = previewText.textContent;
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
    } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
    const prev = copyBtn.textContent;
    copyBtn.textContent = '¡Copiado!';
    setTimeout(() => { copyBtn.textContent = prev; }, 1500);
});

waBtn.addEventListener('click', () => {
    const text = previewText.textContent;
    if (!text) return;
    window.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
});

saveCardBtn.addEventListener('click', () => {
    const fileName = `ksm-status-${Date.now()}.png`;
    const dataUrl = cardCanvas.toDataURL('image/png');
    if (window.AndroidBridge && typeof window.AndroidBridge.saveImage === 'function') {
        const ok = window.AndroidBridge.saveImage(dataUrl, fileName, 'image/png');
        cardStatus.textContent = ok
            ? `¡Tarjeta guardada en Galería (Pictures/KSM/${fileName})!`
            : 'No se pudo guardar la tarjeta.';
        return;
    }
    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();
    cardStatus.textContent = `Descargada: ${fileName}`;
});

updatePreview();
renderTemplates();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
