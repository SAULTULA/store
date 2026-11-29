const FONT_MAPS = {
    normal: null,
    bold: {
        upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce
    },
    italic: {
        upper: 0x1d468, lower: 0x1d482, digit: null
    },
    mono: {
        upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6
    },
    caps: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'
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
        '⭐ Gracias a cada cliente por confiar en nuestro trabajo.'
    ],
    humor: [
        '😎 Mi nivel de batería y mis ganas de trabajar están al 3%.',
        '☕ Primero el café, después existo.',
        '📱 Viendo estados porque dormir es para los débiles.',
        '🙃 Todo bajo control (mentira, pero se ve bonito).'
    ],
    amor: [
        '💚 Contigo hasta los lunes se sienten como viernes.',
        '✨ Qué suerte la mía coincidir contigo en esta vida.',
        '🌙 Pensarte ya se volvió mi hábito favorito.',
        '💫 Donde hay paz, ahí es.'
    ]
};

let currentFont = 'normal';
let currentCat = 'motivacion';

const statusInput = document.getElementById('statusInput');
const previewText = document.getElementById('previewText');
const copyBtn = document.getElementById('copyBtn');
const waBtn = document.getElementById('waBtn');
const templateList = document.getElementById('templateList');
const randomBtn = document.getElementById('randomBtn');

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
    previewText.textContent = transformText(statusInput.value, currentFont);
}

function renderTemplates() {
    templateList.innerHTML = '';
    TEMPLATES[currentCat].forEach(txt => {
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

statusInput.addEventListener('input', updatePreview);

document.querySelectorAll('.style-pill').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.style-pill').forEach(b => b.classList.remove('style-pill--active'));
        btn.classList.add('style-pill--active');
        currentFont = btn.dataset.font;
        updatePreview();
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
    const items = TEMPLATES[currentCat];
    const pick = items[Math.floor(Math.random() * items.length)];
    statusInput.value = pick;
    updatePreview();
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

updatePreview();
renderTemplates();

