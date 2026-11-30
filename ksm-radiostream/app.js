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

const KSM_STATIONS = [
    {
        name: 'Radio Gracia y Paz',
        url: 'https://stream.zeno.fm/vp4xurhs398uv',
        country: 'Ingeniero Sajaroff',
        tags: 'Grupo KSM Servicios · Radio Oficial'
    },
    {
        name: 'GRACIA Y PAZ ONLINE',
        url: 'https://stream.zeno.fm/mfer4shs398uv',
        country: 'Ingeniero Sajaroff',
        tags: 'Grupo KSM Servicios · Online'
    },
    {
        name: 'Radio Comuna S',
        url: 'https://stream.zeno.fm/sd9vybsvnytvv',
        country: 'Entre Ríos',
        tags: 'Villaguay & Región'
    },
    {
        name: 'Campo y Ciudad',
        url: 'https://sonic.host-live.com/8594/',
        country: 'Entre Ríos',
        tags: 'Villaguay & Región'
    },
    {
        name: 'La Auténtica Radio 100.5',
        url: 'https://edge03.radiohdvivo.com/autentica1005',
        country: 'Entre Ríos',
        tags: '100.5 FM · Villaguay'
    },
    {
        name: 'FM Records',
        url: 'https://sonic.host-live.com:8306/stream',
        country: 'Entre Ríos',
        tags: 'Villaguay & Región'
    },
    {
        name: 'La Meso FM 97.1',
        url: 'https://az03.streaminghd.net.ar:8226/stream',
        country: 'Entre Ríos',
        tags: '97.1 FM · Villaguay'
    },
    {
        name: 'Radio Municipal 90.7',
        url: 'https://streaming7.locucionar.com:26150/stream',
        country: 'Villaguay',
        tags: '90.7 FM · Villaguay'
    },
    {
        name: 'MEETING',
        url: 'https://stream-152.zeno.fm/ktcsxx48vv8uv?zs=5v_XSuFJTj-3rNBVRfJ9gA',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'CONEXION TROPICAL',
        url: 'https://stream-176.zeno.fm/ezyg3g28fc9uv?zs',
        country: 'KSM Network',
        tags: 'Tropical · Online'
    },
    {
        name: 'AMISTAD',
        url: 'https://streaming01.shockmedia.com.ar/9078/stream',
        country: 'Argentina',
        tags: 'KSM Network'
    },
    {
        name: 'RADIO CRISTIANA AMOR ETERNO',
        url: 'https://nvradios.com/listen/radioamo/radio.mp3',
        country: 'KSM Network',
        tags: 'Cristiana · Online'
    },
    {
        name: 'BM RADIO',
        url: 'https://server.laradio.online/proxy/eduardo_medina?mp=/stream&1711489977146',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'AUTENTICA FM',
        url: 'https://alpha.radioplayer.com.ar:9278/radioautentica',
        country: 'Argentina',
        tags: 'KSM Network'
    },
    {
        name: 'VIVA LA RADIO',
        url: 'https://dominicanstream.com/proxy/vivalaradio/;',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: '21 12 Radio Online',
        url: 'https://streaming01.shockmedia.com.ar/8968/stream',
        country: 'Argentina',
        tags: 'KSM Network'
    },
    {
        name: 'Radio Virtual Jireh',
        url: 'https://stream.zeno.fm/fmppcr6a95quv',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'RADIO CENTRO SANTIAGO',
        url: 'https://www.radiocentrosantiago.com.ar/p/6010/',
        country: 'Argentina',
        tags: 'Santiago · KSM Network'
    },
    {
        name: 'STUDIO RADIO LC',
        url: 'https://stream-59.zeno.fm/vy6dn9ah65quv?zs=siPrN1acStWBVZLp9QWWmg',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'CONEXION PRAISE',
        url: 'https://stream-53.zeno.fm/6duz2xhvv38uv?zs=FHqROgtOTBCrt8Tj6pQS9w',
        country: 'KSM Network',
        tags: 'Praise · Online'
    },
    {
        name: 'Radiofest',
        url: 'https://stream.zeno.fm/2za9ga0tnd0uv',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'NUEVA VIDA FM 103.5',
        url: 'https://server.radiostreaming.com.ar/8212/stream',
        country: 'Argentina',
        tags: '103.5 FM · KSM Network'
    },
    {
        name: 'La culpa es del Otro',
        url: 'https://stream.zeno.fm/0lqbfnglokeuv',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'ENIGMA FM 106.5 MHZ',
        url: 'https://solumedia.com/radios/6728/stream',
        country: 'Argentina',
        tags: '106.5 FM · KSM Network'
    },
    {
        name: 'RADIO MUSICA TUCUMÁN',
        url: 'https://stm.livecastradio.com:7166/stream',
        country: 'Argentina',
        tags: 'Tucumán · KSM Network'
    },
    {
        name: 'Maranatha Radio TV',
        url: 'https://fpsnew2.listen2myradio.com:2199/listen.php?ip=212.84.160.3&port=8464&type=s2&mount=1',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'Zensor Radio',
        url: 'https://centova.servidoraweb.net:9091/stream',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'FEELING 91.7',
        url: 'https://turadioenvivo.com/proxy/feelings/stream',
        country: 'KSM Network',
        tags: '91.7 FM · Online'
    },
    {
        name: 'Hits 20 Radio Online',
        url: 'https://stream.radiosmundiales.com/stream/claudio',
        country: 'KSM Network',
        tags: 'Hits · Online'
    },
    {
        name: 'RADIO D KALLE',
        url: 'https://stream.zeno.fm/2hc772fmb3quv',
        country: 'KSM Network',
        tags: 'Urbana · Online'
    },
    {
        name: 'RADIO VIP',
        url: 'https://fpsnew1.listen2myradio.com:2199/listen.php?ip=82.145.63.6&port=8820&type=s2&mount=1',
        country: 'KSM Network',
        tags: 'Online'
    },
    {
        name: 'RADIO TOTAL 505',
        url: 'https://zonaclouds.ddns.net:8020/stream',
        country: 'KSM Network',
        tags: 'Online'
    }
];

let stations = [];
let favorites = JSON.parse(localStorage.getItem('ksm_rs_favs') || '[]');
let customStations = JSON.parse(localStorage.getItem('ksm_rs_custom') || '[]');
let currentCountry = 'ksm';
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

const ARGENTINA_FEATURED = [
    {
        name: 'AM 590 Continental · Gente de Radio',
        url: 'https://edge03.radiohdvivo.com/continental',
        country: 'Argentina',
        tags: 'AM 590 · Buenos Aires'
    }
];

async function fetchStations({ country, name }) {
    if (country === 'ksm') {
        const q = (name || '').toLowerCase();
        stations = q
            ? KSM_STATIONS.filter(s => s.name.toLowerCase().includes(q) || s.tags.toLowerCase().includes(q) || s.country.toLowerCase().includes(q))
            : [...KSM_STATIONS];
        renderStations();
        return;
    }

    stationList.innerHTML = '<li class="station-item"><div class="station-item__info"><div class="station-item__name">Cargando emisoras...</div></div></li>';
    const featured = country === 'Argentina' ? ARGENTINA_FEATURED : [];
    const allLocal = [...KSM_STATIONS, ...ARGENTINA_FEATURED];

    try {
        const params = new URLSearchParams({ limit: '40', hidebroken: 'true', order: 'clickcount', reverse: 'true' });
        if (country && country !== 'favs') params.set('country', country);
        if (name) params.set('name', name);

        const res = await fetch(`https://de1.api.radio-browser.info/json/stations/search?${params.toString()}`);
        const data = await res.json();
        const remote = data
            .filter(s => s.url_resolved && (!location.protocol.startsWith('https') || s.url_resolved.startsWith('https://')))
            .map(s => ({
                name: (s.name || 'Radio FM').trim(),
                url: s.url_resolved,
                country: s.country || country || '',
                tags: (s.tags || '').split(',').slice(0, 2).join(' · ')
            }));

        if (name) {
            const q = name.toLowerCase();
            const localMatches = allLocal.filter(s =>
                s.name.toLowerCase().includes(q) || s.tags.toLowerCase().includes(q) || s.country.toLowerCase().includes(q)
            );
            stations = [...localMatches, ...remote];
        } else {
            const featuredUrls = new Set(featured.map(s => s.url));
            stations = [...featured, ...remote.filter(s => !featuredUrls.has(s.url))];
        }
    } catch (e) {
        stations = name
            ? allLocal.filter(s => s.name.toLowerCase().includes(name.toLowerCase()))
            : [...featured];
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

fetchStations({ country: 'ksm' });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

