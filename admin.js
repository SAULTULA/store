/**
 * KSM Admin - Dashboard Logic
 */

let apps = [];

document.addEventListener('DOMContentLoaded', () => {
    loadApps();
    setupEventListeners();
});

async function loadApps() {
    const savedApps = localStorage.getItem('ksm_apps_data');
    if (savedApps) {
        apps = JSON.parse(savedApps);
    } else {
        try {
            const res = await fetch('apps.json', { cache: 'no-store' });
            apps = res.ok ? await res.json() : [];
        } catch (e) {
            apps = [];
        }
    }

    populateSelector();
    if (apps.length > 0) {
        fillForm(apps[0].id);
    } else {
        fillForm(null);
    }
}

function populateSelector() {
    const selector = document.getElementById('appSelector');
    if (apps.length === 0) {
        selector.innerHTML = '<option value="">-- Sin aplicaciones --</option>';
        return;
    }
    selector.innerHTML = apps.map(app => `<option value="${app.id}">${app.name}</option>`).join('');
}

function fillForm(appId) {
    const app = apps.find(a => a.id == appId);
    if (!app) {
        document.getElementById('appName').value = '';
        document.getElementById('appDev').value = 'KSM Labs';
        document.getElementById('appCategory').value = 'Aplicaciones';
        document.getElementById('appPlatform').value = 'android';
        document.getElementById('appRating').value = 5.0;
        document.getElementById('appSize').value = '';
        document.getElementById('appVersion').value = '1.0.0';
        document.getElementById('appLink').value = '';
        document.getElementById('appIcon').value = 'assets/icon-192.png';
        document.getElementById('appScreenshots').value = '';
        document.getElementById('appDesc').value = '';
        return;
    }

    document.getElementById('appName').value = app.name || '';
    document.getElementById('appDev').value = app.developer || 'KSM Labs';
    document.getElementById('appCategory').value = app.category || 'Aplicaciones';
    document.getElementById('appPlatform').value = app.platform || 'android';
    document.getElementById('appRating').value = app.rating ?? 5.0;
    document.getElementById('appSize').value = app.size || '';
    document.getElementById('appVersion').value = app.version || '1.0.0';
    document.getElementById('appLink').value = app.link || '';
    document.getElementById('appIcon').value = app.icon || '';
    document.getElementById('appScreenshots').value = app.screenshots ? app.screenshots.join(', ') : '';
    document.getElementById('appDesc').value = app.description || '';
}

function setupEventListeners() {
    const selector = document.getElementById('appSelector');
    selector.addEventListener('change', (e) => fillForm(e.target.value));

    document.getElementById('newAppBtn').addEventListener('click', () => {
        selector.value = '';
        fillForm(null);
    });

    document.getElementById('deleteAppBtn').addEventListener('click', () => {
        const appId = selector.value;
        if (!appId) return;
        if (confirm('¿Seguro que quieres eliminar esta aplicación de la tienda?')) {
            apps = apps.filter(a => a.id != appId);
            saveAndRefresh();
        }
    });

    document.getElementById('saveBtn').addEventListener('click', () => {
        const appId = selector.value;
        const name = document.getElementById('appName').value.trim();
        if (!name) return alert('El nombre es obligatorio');

        const appData = {
            name,
            developer: document.getElementById('appDev').value.trim() || 'KSM Labs',
            category: document.getElementById('appCategory').value,
            platform: document.getElementById('appPlatform').value,
            rating: parseFloat(document.getElementById('appRating').value) || 5.0,
            size: document.getElementById('appSize').value.trim() || 'N/A',
            version: document.getElementById('appVersion').value.trim() || '1.0.0',
            link: document.getElementById('appLink').value.trim(),
            icon: document.getElementById('appIcon').value.trim() || 'assets/icon-192.png',
            screenshots: document.getElementById('appScreenshots').value
                .split(',')
                .map(s => s.trim())
                .filter(Boolean),
            description: document.getElementById('appDesc').value.trim(),
            date: new Date().toISOString().split('T')[0]
        };

        if (appId) {
            const index = apps.findIndex(a => a.id == appId);
            apps[index] = { ...apps[index], ...appData };
        } else {
            appData.id = Date.now();
            apps.unshift(appData);
        }

        saveAndRefresh();
        alert('¡Aplicación guardada! Recuerda exportar apps.json para publicarla en producción.');
    });

    document.getElementById('resetBtn').addEventListener('click', () => {
        if (confirm('¿Sincronizar con apps.json oficial y descartar borradores locales?')) {
            localStorage.removeItem('ksm_apps_data');
            location.reload();
        }
    });

    document.getElementById('exportBtn').addEventListener('click', () => {
        const json = JSON.stringify(apps, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'apps.json';
        a.click();
        URL.revokeObjectURL(url);
    });

    const genCodeBtn = document.getElementById('genCodeBtn');
    const generatedCodeOutput = document.getElementById('generatedCodeOutput');
    const hwidInput = document.getElementById('hwidInput');
    if (genCodeBtn && generatedCodeOutput && hwidInput) {
        genCodeBtn.addEventListener('click', () => {
            const hwid = hwidInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (hwid.length < 6) {
                alert('Ingresa un HWID válido (ej: A4F9C21B).');
                return;
            }
            const code = generateHwidLicense(hwid);
            generatedCodeOutput.value = code;
            generatedCodeOutput.select();
            try { navigator.clipboard.writeText(code); } catch (e) {}
        });
    }
}

function signHwid(hwid) {
    const secret = 'KSM-RB-HWID-2026-SECRET';
    let hash = 2166136261;
    const str = `${hwid}:${secret}`;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function generateHwidLicense(hwid) {
    return `KSM-LIC-${hwid}-${signHwid(hwid)}`;
}

function saveAndRefresh() {
    localStorage.setItem('ksm_apps_data', JSON.stringify(apps));
    populateSelector();
    if (apps.length > 0) fillForm(apps[0].id);
    else fillForm(null);
}
