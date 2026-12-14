/**
 * KSM App Center - Core Logic
 */

const GITHUB_REPO = 'SAULTULA/store';
const INSTALLED_KEY = 'ksm_installed_versions';
let APPS_DATA = [];
let currentCategory = 'Todo';
let currentPlatform = 'all';
let currentSort = 'date';
let deferredInstallPrompt = null;
let waitingWorker = null;

function getInstalledVersions() {
    try {
        return JSON.parse(localStorage.getItem(INSTALLED_KEY) || '{}');
    } catch (e) {
        return {};
    }
}

function saveInstalledVersion(app) {
    const map = getInstalledVersions();
    map[app.name.toLowerCase()] = app.version || '1.0.0';
    localStorage.setItem(INSTALLED_KEY, JSON.stringify(map));
}

function compareVersions(a = '0.0.0', b = '0.0.0') {
    const pa = String(a).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

function hasAppUpdate(app) {
    const map = getInstalledVersions();
    const installedVer = map[app.name.toLowerCase()];
    if (!installedVer) return false;
    return compareVersions(app.version || '1.0.0', installedVer) > 0;
}

function checkAppUpdatesBanner() {
    if (waitingWorker) return; // Store PWA update takes priority
    const updatable = APPS_DATA.filter(hasAppUpdate);
    if (updatable.length === 0) return;

    const banner = document.getElementById('updateBanner');
    const text = document.getElementById('updateBannerText');
    const btn = document.getElementById('updateBannerBtn');
    if (!banner || !text || !btn) return;

    text.textContent = updatable.length === 1
        ? `Actualización disponible para ${updatable[0].name} (v${updatable[0].version}).`
        : `Tienes ${updatable.length} aplicaciones con actualizaciones disponibles.`;
    btn.textContent = 'Ver';
    btn.onclick = () => {
        if (updatable.length === 1) {
            showDetail(updatable[0].id);
        } else {
            document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
        }
    };
    banner.hidden = false;
}

document.addEventListener('DOMContentLoaded', () => {
    initApp();
    setupPWAInstall();
    registerServiceWorker();
    initVisitCounter();
});

async function initVisitCounter() {
    const countEl = document.getElementById('visitCount');
    if (!countEl) return;

    if (document.visibilityState === 'prerender') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') initVisitCounter();
        }, { once: true });
        return;
    }

    const now = Date.now();
    const lastVisit = parseInt(localStorage.getItem('ksm_last_visit_at') || '0', 10);
    const alreadyCounted = Boolean(sessionStorage.getItem('ksm_visit_counted')) || (now - lastVisit < 3600000);

    // Mark synchronously before network request so concurrent/SW reloads never double-count
    sessionStorage.setItem('ksm_visit_counted', '1');
    if (!alreadyCounted) {
        localStorage.setItem('ksm_last_visit_at', String(now));
    }

    const providers = [
        {
            url: alreadyCounted
                ? 'https://abacus.jasoncameron.dev/get/ksmstore-saultula/visits'
                : 'https://abacus.jasoncameron.dev/hit/ksmstore-saultula/visits',
            extract: (d) => d && typeof d.value === 'number' ? d.value : null
        },
        {
            url: alreadyCounted
                ? 'https://countapi.mileshilliard.com/api/v1/get/ksmstore-saultula-visits'
                : 'https://countapi.mileshilliard.com/api/v1/hit/ksmstore-saultula-visits',
            extract: (d) => d && (typeof d.value === 'number' ? d.value : Number(d.value))
        }
    ];

    for (const p of providers) {
        try {
            const res = await fetch(p.url, { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                const val = p.extract(data);
                if (typeof val === 'number' && !Number.isNaN(val)) {
                    countEl.textContent = new Intl.NumberFormat('es-AR').format(val);
                    return;
                }
            }
        } catch (e) {}
    }

    // Offline / fallback local counter
    let localVisits = parseInt(localStorage.getItem('ksm_local_visits') || '0', 10);
    if (!alreadyCounted) {
        localVisits += 1;
        localStorage.setItem('ksm_local_visits', String(localVisits));
    }
    countEl.textContent = new Intl.NumberFormat('es-AR').format(localVisits || 1);
}

function setupPromoRotator() {
    const container = document.getElementById('ksmPromoRotator');
    if (!container) return;
    const slides = Array.from(container.querySelectorAll('.ksm-promo-banner'));
    if (slides.length < 2) return;

    let idx = 0;
    let paused = false;
    container.addEventListener('mouseenter', () => { paused = true; });
    container.addEventListener('mouseleave', () => { paused = false; });

    setInterval(() => {
        if (paused) return;
        slides[idx].classList.remove('ksm-promo-banner--active');
        idx = (idx + 1) % slides.length;
        slides[idx].classList.add('ksm-promo-banner--active');
    }, 5000);
}

async function initApp() {
    setupPromoRotator();
    APPS_DATA = await loadCatalog();
    setupFilters();
    setupSearch();
    setupNavigation();
    applyFiltersAndSort();
}

/**
 * Load catalog from localStorage (admin preview), apps.json, and GitHub Releases
 */
async function loadCatalog() {
    let catalog = [];

    const savedData = localStorage.getItem('ksm_apps_data');
    if (savedData) {
        try {
            catalog = JSON.parse(savedData);
        } catch (e) {
            catalog = [];
        }
    }

    if (catalog.length === 0) {
        try {
            const res = await fetch('apps.json', { cache: 'no-store' });
            if (res.ok) {
                catalog = await res.json();
            }
        } catch (e) {
            catalog = [];
        }
    }

    // Auto-discover any APK/EXE assets & real download_count from GitHub Releases
    const normalizeAppName = (str) => String(str || '').replace(/\s+v?\d+(\.\d+)*.*$/i, '').trim().toLowerCase();

    try {
        const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases`);
        if (ghRes.ok) {
            const releases = await ghRes.json();
            const existingByLink = new Map(catalog.map(a => [a.link, a]));
            const existingByNamePlatform = new Set(catalog.map(a => `${normalizeAppName(a.name)}|${a.platform}`));
            const downloadsByLink = new Map();
            const downloadsByNamePlatform = new Map();

            releases.forEach(rel => {
                if (!Array.isArray(rel.assets)) return;
                rel.assets.forEach(asset => {
                    const count = asset.download_count || 0;
                    downloadsByLink.set(asset.browser_download_url, count);
                    const isApk = asset.name.toLowerCase().endsWith('.apk');
                    const isExe = asset.name.toLowerCase().endsWith('.exe');
                    if (!isApk && !isExe) return;

                    const platform = isApk ? 'android' : 'desktop';
                    const rawName = rel.name || asset.name.replace(/\.(apk|exe)$/i, '');
                    const key = `${normalizeAppName(rawName)}|${platform}`;
                    downloadsByNamePlatform.set(key, (downloadsByNamePlatform.get(key) || 0) + count);

                    if (existingByLink.has(asset.browser_download_url) || existingByNamePlatform.has(key)) return;

                    existingByNamePlatform.add(key);
                    const sizeMB = (asset.size / (1024 * 1024)).toFixed(1) + ' MB';
                    catalog.push({
                        id: asset.id,
                        name: rawName.replace(/\s+v?\d+(\.\d+)*$/i, '').trim(),
                        developer: 'KSM Labs',
                        category: 'Aplicaciones',
                        platform,
                        rating: 5.0,
                        icon: 'assets/icon-192.png',
                        date: (rel.published_at || new Date().toISOString()).split('T')[0],
                        size: sizeMB,
                        version: rel.tag_name || '1.0.0',
                        downloads: count,
                        link: asset.browser_download_url,
                        description: rel.body || 'Aplicación oficial publicada en GitHub Releases.'
                    });
                });
            });

            catalog.forEach(app => {
                const key = `${normalizeAppName(app.name)}|${app.platform}`;
                if (downloadsByNamePlatform.has(key)) {
                    app.downloads = downloadsByNamePlatform.get(key);
                } else if (downloadsByLink.has(app.link)) {
                    app.downloads = downloadsByLink.get(app.link);
                } else if (typeof app.downloads !== 'number') {
                    app.downloads = 0;
                }
            });
        }
    } catch (e) {
        // Offline or repo not reachable yet; rely on apps.json
    }

    // Deduplicate by normalized name + platform, keeping only the highest version
    const latestMap = new Map();
    catalog.forEach(app => {
        const key = `${normalizeAppName(app.name)}|${app.platform}`;
        const prev = latestMap.get(key);
        if (!prev || compareVersions(app.version, prev.version) > 0) {
            latestMap.set(key, app);
        }
    });

    return Array.from(latestMap.values());
}

/**
 * PWA Install Prompt
 */
function setupPWAInstall() {
    const installBtn = document.getElementById('installStoreBtn');
    if (!installBtn) return;

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (isStandalone) {
        installBtn.style.display = 'none';
        return;
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
    });

    installBtn.addEventListener('click', async () => {
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            const { outcome } = await deferredInstallPrompt.userChoice;
            if (outcome === 'accepted') {
                installBtn.style.display = 'none';
            }
            deferredInstallPrompt = null;
        } else {
            alert('Para instalar KSM App Center, usa la opción "Instalar aplicación" o "Añadir a pantalla de inicio" en el menú de tu navegador.');
        }
    });
}

/**
 * Navigation Logic (SPA)
 */
function setupNavigation() {
    const backBtn = document.getElementById('backBtn');
    backBtn.addEventListener('click', () => {
        document.getElementById('detailView').hidden = true;
        document.getElementById('homeView').hidden = false;
        window.scrollTo(0, 0);
    });
}

const DOWNLOAD_KEY_HASH = '3a29a43ca1598f56389c8f380d71b2109491248ff5e6ba7f21e24c1449342b79';
const unlockedDownloads = new Set();

async function sha256Hex(str) {
    const data = new TextEncoder().encode(str);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function showDetail(appId) {
    const app = APPS_DATA.find(a => a.id === appId);
    if (!app) return;

    document.getElementById('detailIcon').src = app.icon || 'assets/icon-192.png';
    document.getElementById('detailIcon').alt = app.name;
    document.getElementById('detailName').textContent = app.name;
    document.getElementById('detailDev').textContent = app.developer || 'KSM Labs';
    document.getElementById('detailRating').textContent = app.rating ?? '5.0';
    document.getElementById('detailCategory').textContent = app.category || 'Aplicaciones';
    document.getElementById('detailDesc').textContent = app.description || 'Sin descripción disponible.';

    document.getElementById('specVersion').textContent = app.version || '1.0.0';
    document.getElementById('specSize').textContent = app.size || 'N/A';
    document.getElementById('specDate').textContent = app.date || '--';
    document.getElementById('specDownloads').textContent = new Intl.NumberFormat('es-AR').format(app.downloads || 0);

    const badgeMap = {
        android: 'Android APK',
        web: 'Web App',
        desktop: 'Escritorio'
    };
    const badgeEl = document.getElementById('detailPlatformBadge');
    badgeEl.textContent = badgeMap[app.platform] || 'App';
    badgeEl.className = `platform-badge platform-badge--${app.platform || 'android'}`;

    const installBtn = document.getElementById('mainInstallBtn');
    const status = document.getElementById('installStatus');

    let btnText = hasAppUpdate(app) ? `Actualizar a v${app.version}` : 'Instalar APK';
    if (app.platform === 'web') btnText = 'Abrir Web App';
    else if (app.platform === 'desktop') btnText = hasAppUpdate(app) ? `Actualizar a v${app.version}` : 'Descargar EXE';

    installBtn.textContent = btnText;
    installBtn.className = 'btn btn--primary btn--large btn--full';
    installBtn.disabled = false;
    status.textContent = '';

    const newInstallBtn = installBtn.cloneNode(true);
    installBtn.parentNode.replaceChild(newInstallBtn, installBtn);
    newInstallBtn.addEventListener('click', () => handleDownloadFlow(app, newInstallBtn, status));

    const gallery = document.getElementById('detailGallery');
    gallery.innerHTML = '';
    if (Array.isArray(app.screenshots) && app.screenshots.length > 0) {
        app.screenshots.forEach(src => {
            const img = document.createElement('img');
            img.src = src;
            img.className = 'detail-view__screenshot';
            img.alt = `Captura de ${app.name}`;
            img.loading = 'lazy';
            gallery.appendChild(img);
        });
    }

    const lockBox = document.getElementById('detailLockBox');
    const lockNotice = document.getElementById('detailLockNotice');
    const lockForm = document.getElementById('detailLockForm');
    const lockInput = document.getElementById('downloadKeyInput');
    const lockWa = document.getElementById('detailLockWa');
    const lockStatus = document.getElementById('detailLockStatus');

    const isLocked = Boolean(app.requiresKey) && !unlockedDownloads.has(app.id);
    if (lockBox) {
        lockBox.hidden = !app.requiresKey;
        if (app.requiresKey) {
            const price = app.priceText || 'USD 12 o $15.000 ARS';
            lockNotice.textContent = `Debes solicitar la clave de descarga por un valor de ${price}.`;
            lockWa.href = `https://wa.me/5491166508379?text=${encodeURIComponent(`Hola! Quiero solicitar la clave de descarga para ${app.name} (${price})`)}`;
            lockInput.value = '';
            lockStatus.textContent = isLocked ? '' : 'Descarga desbloqueada.';
            lockStatus.style.color = isLocked ? '' : '#10b981';

            const newLockForm = lockForm.cloneNode(true);
            lockForm.parentNode.replaceChild(newLockForm, lockForm);
            newLockForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const val = newLockForm.querySelector('#downloadKeyInput').value.trim();
                const digest = await sha256Hex(val);
                if (digest === DOWNLOAD_KEY_HASH) {
                    unlockedDownloads.add(app.id);
                    lockStatus.textContent = 'Clave correcta. Descarga habilitada.';
                    lockStatus.style.color = '#10b981';
                    newInstallBtn.disabled = false;
                    newInstallBtn.textContent = app.platform === 'desktop' ? 'Descargar EXE' : 'Instalar APK';
                    status.textContent = 'Descarga desbloqueada.';
                } else {
                    lockStatus.textContent = 'Clave incorrecta. Solicítala por WhatsApp.';
                    lockStatus.style.color = '#ef4444';
                }
            });
        }
    }

    if (isLocked) {
        newInstallBtn.textContent = 'Requiere clave de descarga';
    }

    document.getElementById('homeView').hidden = true;
    document.getElementById('detailView').hidden = false;
    window.scrollTo(0, 0);
}

/**
 * Download Flow (GitHub Releases & Web Apps)
 */
async function handleDownloadFlow(app, btn, status) {
    if (app.requiresKey && !unlockedDownloads.has(app.id)) {
        const input = document.getElementById('downloadKeyInput');
        if (input) input.focus();
        status.textContent = `Ingresa la clave de descarga (${app.priceText || 'USD 12 o $15.000 ARS'}).`;
        return;
    }
    if (!app.link || app.link === '#') {
        status.textContent = 'Enlace de descarga no disponible todavía.';
        return;
    }

    const trackDownload = () => {
        app.downloads = (app.downloads || 0) + 1;
        const specDl = document.getElementById('specDownloads');
        if (specDl) specDl.textContent = new Intl.NumberFormat('es-AR').format(app.downloads);
        const slug = (app.name || 'app').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        fetch(`https://api.counterapi.dev/v1/ksmstore-saultula/dl-${slug}/up`).catch(() => {});
        applyFiltersAndSort();
    };

    if (app.platform === 'web') {
        status.textContent = 'Abriendo aplicación web...';
        trackDownload();
        window.open(app.link, '_blank', 'noopener,noreferrer');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Preparando descarga...';
    status.textContent = 'Conectando con GitHub Releases...';
    await wait(500);

    btn.disabled = false;
    btn.textContent = app.platform === 'desktop' ? 'Descargar ahora' : 'Descargar APK';
    btn.className = 'btn btn--success btn--large btn--full';
    status.textContent = 'Descarga iniciada desde GitHub Releases.';
    saveInstalledVersion(app);
    trackDownload();

    const a = document.createElement('a');
    a.href = app.link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Render Apps Grid
 */
function renderApps(apps) {
    const grid = document.getElementById('appsGrid');
    const countEl = document.getElementById('appsCount');
    grid.innerHTML = '';
    countEl.textContent = `${apps.length} ${apps.length === 1 ? 'app' : 'apps'}`;

    if (apps.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state__icon">
                    <svg width="26" height="26" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path></svg>
                </div>
                <h4 class="empty-state__title">No hay aplicaciones en esta vista</h4>
                <p class="empty-state__text">Las nuevas aplicaciones compiladas y publicadas como Releases en GitHub aparecerán aquí automáticamente.</p>
            </div>
        `;
        return;
    }

    apps.forEach(app => {
        const badgeMap = { android: 'Android', web: 'Web', desktop: 'PC' };
        const badgeText = badgeMap[app.platform] || 'App';
        const badgeClass = `platform-badge platform-badge--${app.platform || 'android'}`;

        const card = document.createElement('article');
        card.className = `app-card${app.featured ? ' app-card--featured' : ''}`;
        card.innerHTML = `
            <div class="app-card__header">
                <img src="${app.icon || 'assets/icon-192.png'}" alt="${app.name}" class="app-card__icon" loading="lazy">
                <div class="app-card__info">
                    <div class="app-card__title-row">
                        <h3 class="app-card__name">${app.name}</h3>
                        ${app.featured ? '<span class="featured-badge">★ Destacada</span>' : ''}
                        <span class="${badgeClass}">${badgeText}</span>
                    </div>
                    <p class="app-card__dev">${app.developer || 'KSM Labs'}</p>
                    <div class="app-card__rating">
                        <span class="app-card__star">★</span>
                        <span>${app.rating ?? '5.0'}</span>
                        <span>&middot; ${app.category || 'Aplicaciones'}</span>
                        <span>&middot; ↓ ${new Intl.NumberFormat('es-AR').format(app.downloads || 0)}</span>
                        ${hasAppUpdate(app) ? `<span class="update-badge">Actualizar v${app.version}</span>` : ''}
                    </div>
                </div>
            </div>
            <p class="app-card__summary">${app.description || ''}</p>
        `;

        card.addEventListener('click', () => showDetail(app.id));
        grid.appendChild(card);
    });
}

function applyFiltersAndSort() {
    let filtered = [...APPS_DATA];

    if (currentCategory !== 'Todo') {
        filtered = filtered.filter(a => a.category === currentCategory);
    }

    if (currentPlatform !== 'all') {
        filtered = filtered.filter(a => a.platform === currentPlatform);
    }

    const searchInput = document.getElementById('appSearch');
    if (searchInput && searchInput.value.trim()) {
        const term = searchInput.value.trim().toLowerCase();
        filtered = filtered.filter(app =>
            (app.name || '').toLowerCase().includes(term) ||
            (app.developer || '').toLowerCase().includes(term) ||
            (app.category || '').toLowerCase().includes(term)
        );
    }

    filtered.sort((a, b) => {
        const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        if (currentSort === 'rating') return (b.rating || 0) - (a.rating || 0);
        if (currentSort === 'name') return (a.name || '').localeCompare(b.name || '');
        return new Date(b.date || 0) - new Date(a.date || 0);
    });

    renderApps(filtered);
}

/**
 * Filters & Sorting
 */
function setupFilters() {
    const chips = document.querySelectorAll('.filter-chip');
    chips.forEach(chip => {
        chip.addEventListener('click', () => {
            chips.forEach(c => c.classList.remove('filter-chip--active'));
            chip.classList.add('filter-chip--active');
            currentCategory = chip.textContent.trim();
            applyFiltersAndSort();
        });
    });

    const platformBtns = document.querySelectorAll('.platform-btn');
    platformBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            platformBtns.forEach(b => b.classList.remove('platform-btn--active'));
            btn.classList.add('platform-btn--active');
            currentPlatform = btn.dataset.platform;
            applyFiltersAndSort();
        });
    });

    const sorters = document.querySelectorAll('.sorter-btn');
    sorters.forEach(btn => {
        btn.addEventListener('click', () => {
            sorters.forEach(s => s.classList.remove('sorter-btn--active'));
            btn.classList.add('sorter-btn--active');
            currentSort = btn.dataset.sort;
            applyFiltersAndSort();
        });
    });
}

function setupSearch() {
    const searchInput = document.getElementById('appSearch');
    searchInput.addEventListener('input', () => {
        applyFiltersAndSort();
    });
}

function showStoreUpdateBanner(worker) {
    waitingWorker = worker;
    const banner = document.getElementById('updateBanner');
    const text = document.getElementById('updateBannerText');
    const btn = document.getElementById('updateBannerBtn');
    if (!banner || !text || !btn) return;

    text.textContent = 'Nueva versión de KSM App Center disponible.';
    btn.textContent = 'Actualizar ahora';
    btn.onclick = () => {
        if (waitingWorker) {
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        }
    };
    banner.hidden = false;
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').then(reg => {
                if (reg.waiting) {
                    showStoreUpdateBanner(reg.waiting);
                }
                reg.addEventListener('updatefound', () => {
                    const newWorker = reg.installing;
                    if (!newWorker) return;
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            showStoreUpdateBanner(newWorker);
                        }
                    });
                });
            }).catch(err => console.log('SW Failed:', err));

            let refreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (!refreshing) {
                    refreshing = true;
                    window.location.reload();
                }
            });
        });
    }
}
