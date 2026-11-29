const bizInput = document.getElementById('bizInput');
const clientInput = document.getElementById('clientInput');
const itemDesc = document.getElementById('itemDesc');
const itemPrice = document.getElementById('itemPrice');
const addItemBtn = document.getElementById('addItemBtn');
const itemsList = document.getElementById('itemsList');
const totalValue = document.getElementById('totalValue');
const noteInput = document.getElementById('noteInput');
const saveQuoteBtn = document.getElementById('saveQuoteBtn');
const quoteStatus = document.getElementById('quoteStatus');
const quoteCanvas = document.getElementById('quoteCanvas');

let items = JSON.parse(localStorage.getItem('ksm_quote_items') || '[{"desc":"Servicio técnico / Diseño","price":15000}]');
const savedBiz = localStorage.getItem('ksm_quote_biz');
if (savedBiz) bizInput.value = savedBiz;

function formatMoney(n) {
    return '$ ' + new Intl.NumberFormat('es-AR').format(n || 0);
}

function saveState() {
    localStorage.setItem('ksm_quote_items', JSON.stringify(items));
    localStorage.setItem('ksm_quote_biz', bizInput.value);
}

function renderItems() {
    itemsList.innerHTML = '';
    let total = 0;

    items.forEach((it, idx) => {
        total += Number(it.price) || 0;
        const li = document.createElement('li');
        li.className = 'item-row';
        li.innerHTML = `<span>${it.desc}</span><div class="item-row__right"><span>${formatMoney(it.price)}</span><button class="item-row__del" type="button">×</button></div>`;
        li.querySelector('.item-row__del').addEventListener('click', () => {
            items.splice(idx, 1);
            saveState();
            renderItems();
        });
        itemsList.appendChild(li);
    });

    totalValue.textContent = formatMoney(total);
    renderCanvas(total);
}

function renderCanvas(total) {
    const ctx = quoteCanvas.getContext('2d');
    const w = quoteCanvas.width;
    const h = quoteCanvas.height;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Header band
    const grad = ctx.createLinearGradient(0, 0, w, 190);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 200);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(bizInput.value.trim() || 'Mi Negocio', 56, 86);

    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('PRESUPUESTO', 56, 134);

    const today = new Date().toLocaleDateString('es-AR');
    ctx.textAlign = 'right';
    ctx.fillText(today, w - 56, 134);
    ctx.textAlign = 'left';

    // Client
    ctx.fillStyle = '#64748b';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('CLIENTE:', 56, 265);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(clientInput.value.trim() || 'Consumidor Final', 56, 306);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, 340);
    ctx.lineTo(w - 56, 340);
    ctx.stroke();

    // Items
    let y = 405;
    items.slice(0, 9).forEach((it) => {
        ctx.fillStyle = '#1e293b';
        ctx.font = '500 27px sans-serif';
        ctx.fillText(it.desc, 56, y, 540);
        ctx.textAlign = 'right';
        ctx.font = 'bold 27px sans-serif';
        ctx.fillText(formatMoney(it.price), w - 56, y);
        ctx.textAlign = 'left';
        y += 58;
    });

    // Total box
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(56, h - 245, w - 112, 100);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('TOTAL', 86, h - 184);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(formatMoney(total), w - 86, h - 182);
    ctx.textAlign = 'left';

    // Note
    ctx.fillStyle = '#64748b';
    ctx.font = '500 22px sans-serif';
    ctx.fillText(noteInput.value.trim(), 56, h - 75, w - 112);
}

addItemBtn.addEventListener('click', () => {
    const desc = itemDesc.value.trim();
    const price = parseFloat(itemPrice.value);
    if (!desc || isNaN(price)) return;
    items.push({ desc, price });
    itemDesc.value = '';
    itemPrice.value = '';
    saveState();
    renderItems();
});

[bizInput, clientInput, noteInput].forEach(el => {
    el.addEventListener('input', () => {
        saveState();
        renderItems();
    });
});

saveQuoteBtn.addEventListener('click', () => {
    const fileName = `ksm-presupuesto-${Date.now()}.png`;
    const dataUrl = quoteCanvas.toDataURL('image/png');
    if (window.AndroidBridge && typeof window.AndroidBridge.saveImage === 'function') {
        const ok = window.AndroidBridge.saveImage(dataUrl, fileName, 'image/png');
        quoteStatus.textContent = ok ? `¡Guardado en Galería (Pictures/KSM/${fileName})!` : 'Error al guardar.';
        return;
    }
    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    link.click();
    quoteStatus.textContent = `Descargado: ${fileName}`;
});

renderItems();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

