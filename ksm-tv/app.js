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

const VERIFIED_CHANNELS = [
    { name: "America TV (720p)", group: "Argentina", url: "https://prepublish.f.qaotic.net/a07/americahls-100056/playlist_720p.m3u8" },
    { name: "24/7 Canal de Noticias", group: "Argentina", url: "https://panel.host-live.com:19360/cn247tv/cn247tv.m3u8" },
    { name: "Aire de Santa Fe", group: "Argentina", url: "https://mdstrm.com/live-stream-playlist/6931a0eb06778645348008e0.m3u8" },
    { name: "Argentinisima Satelital", group: "Argentina", url: "https://stream1.sersat.com/hls/argentinisima.m3u8" },
    { name: "ABTV Bariloche", group: "Argentina", url: "https://videostream.shockmedia.com.ar/hls/abtvbariloche/abtvbariloche.m3u8" },
    { name: "AlternaTV", group: "Argentina", url: "https://tv.alterna.ar/web/live.m3u8" },
    { name: "3CatInfo", group: "España", url: "https://directes-tv-int.3catdirectes.cat/live-origin/canal324-hls/master.m3u8" },
    { name: "3Cat Plats bruts", group: "España", url: "https://fast-tailor.3catdirectes.cat/v1/channel/ccma-channel2/hls.m3u8" },
    { name: "3Cat Cameres del temps", group: "España", url: "https://directes-tv-int.3catdirectes.cat/live-content/beauties-hls/master.m3u8" },
    { name: "7TV", group: "España", url: "https://especial7tv.gestec-video.com/hls/regional.m3u8" },
    { name: "7TV Cordoba", group: "España", url: "https://streaming004.gestec-video.com/hls/7TVCORDOBA.m3u8" },
    { name: "7TV Jaen", group: "España", url: "https://streaming004.gestec-video.com/hls/7TVJAEN.m3u8" },
    { name: "ADN 40", group: "México", url: "https://mdstrm.com/live-stream-playlist/60b578b060947317de7b57ac.m3u8" },
    { name: "Azteca Uno +1", group: "México", url: "https://azt-oo.otteravision.com/out/v1/da53d7d388be437e92bf8f464018eb48/index.m3u8" },
    { name: "8NTV", group: "México", url: "https://60417ddeaf0d9.streamlock.net/ntv/videontv/playlist.m3u8" },
    { name: "Alcance TV", group: "México", url: "https://5bf8041cb3fed.streamlock.net/AlcanceTV/AlcanceTV/playlist.m3u8" },
    { name: "AMX Noticias", group: "México", url: "https://5e50264bd6766.streamlock.net/mexiquense2/videomexiquense2/playlist.m3u8" },
    { name: "B15 Fresnillo", group: "México", url: "https://s5.mexside.net:1936/lsac/lsac/playlist.m3u8" }
];

let channels = JSON.parse(localStorage.getItem('ksm_tv_channels') || 'null') || [...VERIFIED_CHANNELS];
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
            if (location.protocol === 'https:' && line.startsWith('http://')) {
                currentName = '';
                continue;
            }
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

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

