const audioPlayer = document.getElementById('audioPlayer');
const stationName = document.getElementById('stationName');
const stationMeta = document.getElementById('stationMeta');
const playPauseBtn = document.getElementById('playPauseBtn');
const sleepBadge = document.getElementById('sleepBadge');
const stationList = document.getElementById('stationList');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const customForm = document.getElementById('customForm');
const customName = document.getElementById('customName');
const customUrl = document.getElementById('customUrl');

let stations = [];
let favorites = JSON.parse(localStorage.getItem('ksm_rs_favs') || '[]');
let customStations = JSON.parse(localStorage.getItem('ksm_rs_custom') || '[]');
let currentCountry = 'Argentina';
let activeUrl = '';
let sleepTimer = null;

function isFav(url) {
    return favorites.some(f => f.url === url);
}

function toggleFav(st) {
    if (isFav(st.url)) favorites = favorites.filter(f => f.url !== st.url);
    else favorites.unshift(st);
    localStorage.setItem('ksm_rs_favs', JSON.stringify(favorites));
    renderStations();
}

function playStation(st) {
    activeUrl = st.url;
    stationName.textContent = st.name;
    stationMeta.textContent = 'Conectando señal...';
    playPauseBtn.disabled = false;
    audioPlayer.src = st.url;
    audioPlayer.play().then(() => {
        playPauseBtn.textContent = '⏸';
        stationMeta.textContent = `${st.country || 'Radio'} · En vivo`;
    }).catch(() => {
        playPauseBtn.textContent = '▶';
        stationMeta.textContent = 'Toca Play o prueba otra emisora';
    });
    renderStations();
}

function renderStations() {
    stationList.innerHTML = '';
    const list = currentCountry === 'favs' ? [...customStations, ...favorites] : stations;

    if (list.length === 0) {
        const li = document.createElement('li');
        li.className = 'station-item';
        li.innerHTML = '<div class="station-item__info"><div class="station-item__name">Sin emisoras en esta vista</div><div class="station-item__sub">Prueba otro país o busca arriba</div></div>';
        stationList.appendChild(li);
        return;
    }

    list.forEach(st => {
        const li = document.createElement('li');
        li.className = `station-item${st.url === activeUrl ? ' station-item--active' : ''}`;
        const info = document.createElement('div');
        info.className = 'station-item__info';
        info.innerHTML = `<div class="station-item__name">${st.name}</div><div class="station-item__sub">${st.tags || st.country || 'Streaming'}</div>`;
        info.addEventListener('click', () => playStation(st));

        const fav = document.createElement('button');
        fav.className = `fav-btn${isFav(st.url) ? ' fav-btn--on' : ''}`;
        fav.type = 'button';
        fav.textContent = '★';
        fav.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFav(st);
        });

        li.appendChild(info);
        li.appendChild(fav);
        stationList.appendChild(li);
    });
}

async function fetchStations({ country, name }) {
    stationList.innerHTML = '<li class="station-item"><div class="station-item__info"><div class="station-item__name">Cargando emisoras...</div></div></li>';
    try {
        const params = new URLSearchParams({ limit: '40', hidebroken: 'true', order: 'clickcount', reverse: 'true' });
        if (country && country !== 'favs') params.set('country', country);
        if (name) params.set('name', name);

        const res = await fetch(`https://de1.api.radio-browser.info/json/stations/search?${params.toString()}`);
        const data = await res.json();
        stations = data
            .filter(s => s.url_resolved && (!location.protocol.startsWith('https') || s.url_resolved.startsWith('https://')))
            .map(s => ({
                name: (s.name || 'Radio FM').trim(),
                url: s.url_resolved,
                country: s.country || country || '',
                tags: (s.tags || '').split(',').slice(0, 2).join(' · ')
            }));
    } catch (e) {
        stations = [];
    }
    renderStations();
}

playPauseBtn.addEventListener('click', () => {
    if (!audioPlayer.src) return;
    if (audioPlayer.paused) {
        audioPlayer.play().catch(() => {});
        playPauseBtn.textContent = '⏸';
    } else {
        audioPlayer.pause();
        playPauseBtn.textContent = '▶';
    }
});

document.querySelectorAll('.country-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.country-btn').forEach(b => b.classList.remove('country-btn--active'));
        btn.classList.add('country-btn--active');
        currentCountry = btn.dataset.country;
        if (currentCountry === 'favs') renderStations();
        else fetchStations({ country: currentCountry, name: searchInput.value.trim() });
    });
});

searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (!q) return;
    currentCountry = '';
    fetchStations({ name: q });
});

customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = customUrl.value.trim();
    const name = customName.value.trim() || 'Mi Radio';
    if (!url) return;
    const item = { name, url, country: 'Personalizada', tags: 'URL directa' };
    customStations.unshift(item);
    localStorage.setItem('ksm_rs_custom', JSON.stringify(customStations));
    customName.value = '';
    customUrl.value = '';
    playStation(item);
});

document.querySelectorAll('.sleep-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.sleep-btn').forEach(b => b.classList.remove('sleep-btn--active'));
        btn.classList.add('sleep-btn--active');
        if (sleepTimer) clearTimeout(sleepTimer);
        const min = parseInt(btn.dataset.min, 10);
        if (min > 0) {
            sleepBadge.textContent = `Apagado: ${min}m`;
            sleepTimer = setTimeout(() => {
                audioPlayer.pause();
                playPauseBtn.textContent = '▶';
                sleepBadge.textContent = 'En línea';
            }, min * 60000);
        } else {
            sleepBadge.textContent = 'En línea';
        }
    });
});

fetchStations({ country: 'Argentina' });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

