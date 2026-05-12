/**
 * KSM Store - Core Logic
 */

// Mock Apps Data with Descriptions
let APPS_DATA = [
    { 
        id: 1, 
        name: 'KSM Snake 2.3', 
        developer: 'KSM APK Site', 
        category: 'Juegos', 
        rating: 5.0, 
        icon: 'ksm-snake/logo.png', 
        date: '2026-05-11',
        size: '6.1 MB',
        version: '2.3.0',
        mediafire: 'https://www.mediafire.com/file/sdmyh9x6shd9f9q/snakes.apk/file',
        description: 'La versión definitiva del clásico. Snake 2.3 incluye efectos de neón premium, vibración háptica al comer y música de fondo dinámica. ¡Pura adrenalina retro!'
    },
    { 
        id: 2, 
        name: 'KSM Dino Run 2.0', 
        developer: 'KSM APK Site', 
        category: 'Juegos', 
        rating: 4.9, 
        icon: 'ksm-dino/app/src/main/res/drawable/dino.png', 
        date: '2026-05-11',
        size: '10.2 MB',
        version: '2.0.0',
        mediafire: 'https://www.mediafire.com/file/wd63tua0ipphprt/app-release.apk/file',
        description: 'Salta al desierto neón con el Dino 2.0. Con físicas de salto mejoradas, dificultad progresiva y una banda sonora épica. Un reto de reflejos infinito.'
    },
    { 
        id: 7, 
        name: 'KSM Arkanoid Web', 
        developer: 'KSM APK Site', 
        category: 'Juegos', 
        rating: 4.8, 
        icon: 'arkanoid/logo.png', 
        date: '2026-05-11',
        size: '8.5 MB',
        version: '1.0.0',
        mediafire: 'https://www.mediafire.com/file/lsc5tdwho67y1z7/arkanoid.apk/file',
        description: 'El clásico rompe-ladrillos llega a KSM Store. Destruye todos los bloques con power-ups dinámicos y físicas de rebote ultra precisas.'
    },
    { 
        id: 3, 
        name: 'KSM Notes', 
        developer: 'KSM Labs', 
        category: 'Productividad', 
        rating: 4.7, 
        icon: 'https://via.placeholder.com/120/10b981/ffffff?text=N', 
        date: '2026-05-05',
        size: '5 MB',
        version: '2.1.0',
        description: 'Toma notas a la velocidad del rayo. Organización por carpetas, modo oscuro automático y cifrado de seguridad.'
    },
    { 
        id: 4, 
        name: 'Focus Flow', 
        developer: 'KSM Labs', 
        category: 'Productividad', 
        rating: 4.9, 
        icon: 'https://via.placeholder.com/120/f59e0b/ffffff?text=F', 
        date: '2026-05-05',
        size: '15 MB',
        version: '1.8.0',
        description: 'Domina tu tiempo con Focus Flow. Temporizador Pomodoro integrado y gestión de tareas diaria.'
    },
    { 
        id: 5, 
        name: 'System Pro Max', 
        developer: 'KSM Tools', 
        category: 'Herramientas', 
        rating: 5.0, 
        icon: 'https://via.placeholder.com/120/8b5cf6/ffffff?text=P', 
        date: '2026-05-05',
        size: '22 MB',
        version: '3.4.2',
        description: 'La herramienta definitiva para tu Android. Monitor de recursos en vivo y optimizador de memoria RAM.'
    }
];

document.addEventListener('DOMContentLoaded', () => {
    initApp();
    registerServiceWorker();
});

function initApp() {
    // Check for custom data from Admin Panel
    const savedData = localStorage.getItem('ksm_apps_data');
    if (savedData) {
        APPS_DATA = JSON.parse(savedData);
    }

    renderApps(APPS_DATA);
    setupFilters();
    setupSearch();
    setupNavigation();
}

/**
 * Navigation Logic (SPA)
 */
function setupNavigation() {
    const backBtn = document.getElementById('backBtn');
    backBtn.addEventListener('click', () => {
        document.getElementById('detailView').style.display = 'none';
        document.getElementById('homeView').style.display = 'block';
        window.scrollTo(0, 0);
    });
}

function showDetail(appId) {
    const app = APPS_DATA.find(a => a.id === appId);
    if (!app) return;

    // Populate Detail View
    document.getElementById('detailIcon').src = app.icon;
    document.getElementById('detailName').textContent = app.name;
    document.getElementById('detailDev').textContent = app.developer;
    document.getElementById('detailRating').textContent = app.rating;
    document.getElementById('detailCategory').textContent = app.category;
    document.getElementById('detailDesc').textContent = app.description;
    
    document.getElementById('specVersion').textContent = app.version;
    document.getElementById('specSize').textContent = app.size;
    document.getElementById('specDate').textContent = app.date;

    // Reset Install Button to Initial State
    const installBtn = document.getElementById('mainInstallBtn');
    const status = document.getElementById('installStatus');
    
    installBtn.textContent = 'Comprobar';
    installBtn.className = 'btn btn--primary btn--large w-full';
    installBtn.disabled = false;
    status.textContent = '';
    
    // Clear old listeners and add new one
    const newInstallBtn = installBtn.cloneNode(true);
    installBtn.parentNode.replaceChild(newInstallBtn, installBtn);
    
    newInstallBtn.addEventListener('click', () => handleDownloadFlow(app, newInstallBtn, status));

    // Populate Gallery (Screenshots)
    const gallery = document.querySelector('.detail-view__gallery');
    gallery.innerHTML = '';
    if (app.screenshots && app.screenshots.length > 0) {
        app.screenshots.forEach(src => {
            const img = document.createElement('img');
            img.src = src;
            img.className = 'detail-view__screenshot';
            img.alt = 'Screenshot';
            gallery.appendChild(img);
        });
    } else {
        // Fallback placeholders
        gallery.innerHTML = `
            <div class="detail-view__screenshot"></div>
            <div class="detail-view__screenshot"></div>
            <div class="detail-view__screenshot"></div>
        `;
    }

    // Switch Views
    document.getElementById('homeView').style.display = 'none';
    document.getElementById('detailView').style.display = 'block';
    window.scrollTo(0, 0);
}

/**
 * Professional Download Flow
 */
async function handleDownloadFlow(app, btn, status) {
    btn.disabled = true;
    
    // Step 1: Checking
    btn.textContent = 'Comprobando...';
    status.textContent = 'Analizando estado de la aplicación y seguridad...';
    await wait(2000);
    
    // Step 2: Downloading (Simulated)
    btn.textContent = 'Descargando...';
    status.textContent = 'Descargando paquete desde almacenamiento seguro...';
    for (let i = 0; i <= 100; i += 25) {
        status.textContent = `Descargando: ${i}%`;
        await wait(600);
    }
    
    // Step 3: Ready for final Install
    btn.textContent = 'INSTALAR';
    btn.disabled = false;
    btn.className = 'btn btn--success btn--large w-full'; // Change to success (green)
    status.textContent = 'Comprobado, ya puedes instalar';
    
    // Remove previous flow listener and add the final installation action
    const finalBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(finalBtn, btn);
    
    finalBtn.addEventListener('click', () => {
        status.textContent = 'Abriendo instalador nativo...';
        if (app.mediafire) {
            window.open(app.mediafire, '_blank');
        } else {
            alert(`Iniciando instalación de ${app.name}.apk`);
        }
    }, { once: true });
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Render Apps Grid
 */
function renderApps(apps) {
    const grid = document.getElementById('appsGrid');
    grid.innerHTML = '';

    apps.forEach(app => {
        const card = document.createElement('article');
        card.className = 'app-card';
        card.innerHTML = `
            <div class="app-card__header">
                <img src="${app.icon}" alt="${app.name}" class="app-card__icon" loading="lazy">
                <div class="app-card__info">
                    <h3 class="app-card__name">${app.name}</h3>
                    <p class="app-card__dev">${app.developer}</p>
                    <div class="app-card__rating">
                        <span class="app-card__star">★</span>
                        <span>${app.rating}</span>
                        <span class="app-card__category">• ${app.category}</span>
                    </div>
                </div>
            </div>
        `;
        
        card.addEventListener('click', () => showDetail(app.id));
        grid.appendChild(card);
    });
}

/**
 * Filters & Sorting (Recycled from previous version)
 */
function setupFilters() {
    const chips = document.querySelectorAll('.filter-chip');
    chips.forEach(chip => {
        chip.addEventListener('click', (e) => {
            chips.forEach(c => c.classList.remove('filter-chip--active'));
            chip.classList.add('filter-chip--active');
            const category = chip.textContent;
            const filtered = category === 'Todo' ? APPS_DATA : APPS_DATA.filter(a => a.category === category);
            renderApps(filtered);
        });
    });

    const sorters = document.querySelectorAll('.sorter-btn');
    sorters.forEach(btn => {
        btn.addEventListener('click', () => {
            const sortType = btn.dataset.sort;
            let sorted = [...APPS_DATA];
            if (sortType === 'rating') sorted.sort((a, b) => b.rating - a.rating);
            if (sortType === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
            if (sortType === 'date') sorted.sort((a, b) => new Date(b.date) - new Date(a.date));
            renderApps(sorted);
        });
    });
}

function setupSearch() {
    const searchInput = document.getElementById('appSearch');
    searchInput.addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        const filtered = APPS_DATA.filter(app => 
            app.name.toLowerCase().includes(term) || app.developer.toLowerCase().includes(term)
        );
        renderApps(filtered);
    });
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(err => console.log('SW Failed:', err));
        });
    }
}
