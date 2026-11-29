const videoPlayer = document.getElementById('videoPlayer');
const nowTitle = document.getElementById('nowTitle');
const playerStatus = document.getElementById('playerStatus');
const channelCount = document.getElementById('channelCount');
const channelList = document.getElementById('channelList');
const searchInput = document.getElementById('searchInput');
const favFilterBtn = document.getElementById('favFilterBtn');
const clearGridBtn = document.getElementById('clearGridBtn');
const addUrlForm = document.getElementById('addUrlForm');
const newNameInput = document.getElementById('newNameInput');
const newUrlInput = document.getElementById('newUrlInput');
const m3uFileInput = document.getElementById('m3uFileInput');

let channels = JSON.parse(localStorage.getItem('ksm_tv_channels') || '[]');
let favorites = new Set(JSON.parse(localStorage.getItem('ksm_tv_favs') || '[]'));
let onlyFavs = false;
let activeUrl = '';
let hlsInstance = null;

function saveChannels() {
    localStorage.setItem('ksm_tv_channels', JSON.stringify(channels.slice(0, 600)));
}

function parseM3U(text, defaultGroup = 'Importado') {
    const lines = text.split(/\r?\n/);
    const parsed = [];
    let currentName = '';
    let currentGroup = defaultGroup;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        if (line.startsWith('#EXTINF:')) {
            const commaIdx = line.lastIndexOf(',');
            currentName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'Canal TV';
            const grpMatch = line.match(/group-title="([^"]+)"/i);
            currentGroup = grpMatch ? grpMatch[1] : defaultGroup;
        } else if (/^https?:\/\//i.test(line)) {
            parsed.push({
                name: currentName || 'Canal TV',
                group: currentGroup || defaultGroup,
                url: line
            });
            currentName = '';
            currentGroup = defaultGroup;
        }
    }
    return parsed;
}

function appendChannels(newItems) {
    const existing = new Set(channels.map(c => c.url));
    let added = 0;
    for (const item of newItems) {
        if (!existing.has(item.url)) {
            channels.push(item);
            existing.add(item.url);
            added++;
        }
    }
    saveChannels();
    renderChannels();
    return added;
}

function playChannel(ch) {
    activeUrl = ch.url;
    nowTitle.textContent = ch.name;
    playerStatus.textContent = 'Cargando señal...';
    renderChannels();

    if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
    }

    if (window.Hls && Hls.isSupported() && ch.url.includes('.m3u8')) {
        hlsInstance = new Hls();
        hlsInstance.loadSource(ch.url);
        hlsInstance.attachMedia(videoPlayer);
        hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
            videoPlayer.play().catch(() => {});
            playerStatus.textContent = 'En vivo';
        });
        hlsInstance.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) playerStatus.textContent = 'Señal caída o bloqueada';
        });
    } else {
        videoPlayer.src = ch.url;
        videoPlayer.play().then(() => {
            playerStatus.textContent = 'En vivo';
        }).catch(() => {
            playerStatus.textContent = 'Presiona Play o prueba otro canal';
        });
    }
}

function renderChannels() {
    const term = searchInput.value.trim().toLowerCase();
    const filtered = channels.filter(c => {
        if (onlyFavs && !favorites.has(c.url)) return false;
        if (term && !c.name.toLowerCase().includes(term) && !(c.group || '').toLowerCase().includes(term)) return false;
        return true;
    });

    channelCount.textContent = `${channels.length} canales`;
    channelList.innerHTML = '';

    if (filtered.length === 0) {
        const li = document.createElement('li');
        li.className = 'channel-item';
        li.innerHTML = '<div class="channel-item__info"><div class="channel-item__name">Sin canales aún</div><div class="channel-item__group">Elige un país arriba o importa un M3U</div></div>';
        channelList.appendChild(li);
        return;
    }

    filtered.slice(0, 200).forEach(ch => {
        const li = document.createElement('li');
        li.className = `channel-item${ch.url === activeUrl ? ' channel-item--active' : ''}`;

        const info = document.createElement('div');
        info.className = 'channel-item__info';
        info.innerHTML = `<div class="channel-item__name">${ch.name}</div><div class="channel-item__group">${ch.group}</div>`;
        info.addEventListener('click', () => playChannel(ch));

        const fav = document.createElement('button');
        fav.className = `channel-item__fav${favorites.has(ch.url) ? ' channel-item__fav--on' : ''}`;
        fav.type = 'button';
        fav.textContent = '★';
        fav.addEventListener('click', (e) => {
            e.stopPropagation();
            if (favorites.has(ch.url)) favorites.delete(ch.url);
            else favorites.add(ch.url);
            localStorage.setItem('ksm_tv_favs', JSON.stringify([...favorites]));
            renderChannels();
        });

        li.appendChild(info);
        li.appendChild(fav);
        channelList.appendChild(li);
    });
}

async function loadCountryPack(code, label) {
    playerStatus.textContent = `Cargando paquete ${label}...`;
    try {
        const res = await fetch(`https://iptv-org.github.io/iptv/countries/${code}.m3u`);
        if (!res.ok) throw new Error('Error de red');
        const text = await res.text();
        const parsed = parseM3U(text, label);
        const added = appendChannels(parsed);
        playerStatus.textContent = `+${added} canales de ${label} sumados`;
    } catch (err) {
        playerStatus.textContent = `No se pudo cargar ${label}`;
    }
}

document.querySelectorAll('.pack-btn').forEach(btn => {
    btn.addEventListener('click', () => loadCountryPack(btn.dataset.country, btn.dataset.label));
});

addUrlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = newUrlInput.value.trim();
    const name = newNameInput.value.trim();
    if (!url) return;

    if (url.toLowerCase().endsWith('.m3u')) {
        playerStatus.textContent = 'Descargando lista M3U...';
        try {
            const res = await fetch(url);
            const text = await res.text();
            const added = appendChannels(parseM3U(text, name || 'Lista URL'));
            playerStatus.textContent = `+${added} canales sumados desde URL`;
        } catch (err) {
            playerStatus.textContent = 'Error al leer lista M3U remota';
        }
    } else {
        const added = appendChannels([{ name: name || 'Canal personalizado', group: 'Mis URLs', url }]);
        playerStatus.textContent = added ? 'Canal sumado a la grilla' : 'Ese canal ya está en la grilla';
    }
    newNameInput.value = '';
    newUrlInput.value = '';
});

m3uFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        const added = appendChannels(parseM3U(String(ev.target.result || ''), file.name.replace(/\.[^.]+$/, '')));
        playerStatus.textContent = `+${added} canales sumados desde archivo`;
    };
    reader.readAsText(file);
});

searchInput.addEventListener('input', renderChannels);

favFilterBtn.addEventListener('click', () => {
    onlyFavs = !onlyFavs;
    favFilterBtn.classList.toggle('fav-filter--active', onlyFavs);
    renderChannels();
});

clearGridBtn.addEventListener('click', () => {
    channels = [];
    localStorage.removeItem('ksm_tv_channels');
    renderChannels();
});

renderChannels();
if (channels.length === 0) {
    loadCountryPack('ar', 'Argentina');
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

