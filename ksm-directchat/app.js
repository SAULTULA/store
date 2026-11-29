const countryCode = document.getElementById('countryCode');
const phoneInput = document.getElementById('phoneInput');
const msgInput = document.getElementById('msgInput');
const openChatBtn = document.getElementById('openChatBtn');
const chatStatus = document.getElementById('chatStatus');
const recentList = document.getElementById('recentList');
const clearBtn = document.getElementById('clearBtn');

let recents = JSON.parse(localStorage.getItem('ksm_directchat_recents') || '[]');

function renderRecents() {
    recentList.innerHTML = '';
    if (recents.length === 0) {
        const li = document.createElement('li');
        li.className = 'recent-item';
        li.textContent = 'Sin números recientes todavía.';
        recentList.appendChild(li);
        return;
    }
    recents.forEach(num => {
        const li = document.createElement('li');
        li.className = 'recent-item';
        li.innerHTML = `<span>+${num}</span><span>Abrir →</span>`;
        li.addEventListener('click', () => {
            openWhatsApp(num, msgInput.value.trim());
        });
        recentList.appendChild(li);
    });
}

function openWhatsApp(fullNumber, text) {
    recents = [fullNumber, ...recents.filter(n => n !== fullNumber)].slice(0, 8);
    localStorage.setItem('ksm_directchat_recents', JSON.stringify(recents));
    renderRecents();

    const query = text ? `?text=${encodeURIComponent(text)}` : '';
    window.location.href = `https://wa.me/${fullNumber}${query}`;
}

openChatBtn.addEventListener('click', () => {
    const raw = phoneInput.value.replace(/\D/g, '');
    if (raw.length < 6) {
        chatStatus.textContent = 'Ingresa un número válido.';
        return;
    }
    chatStatus.textContent = '';
    const prefix = countryCode.value;
    const fullNumber = prefix && !raw.startsWith(prefix) ? `${prefix}${raw}` : raw;
    openWhatsApp(fullNumber, msgInput.value.trim());
});

document.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
        msgInput.value = btn.dataset.msg;
    });
});

clearBtn.addEventListener('click', () => {
    recents = [];
    localStorage.removeItem('ksm_directchat_recents');
    renderRecents();
});

renderRecents();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

