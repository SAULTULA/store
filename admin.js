/**
 * KSM Admin - Dashboard Logic
 */

let apps = [];

// Load data on start
document.addEventListener('DOMContentLoaded', () => {
    loadApps();
    setupEventListeners();
});

function loadApps() {
    const savedApps = localStorage.getItem('ksm_apps_data');
    if (savedApps) {
        apps = JSON.parse(savedApps);
    } else {
        apps = [
            { id: 1, name: 'KSM Snake 2.3', developer: 'KSM APK Site', category: 'Juegos', rating: 5.0, icon: 'img/snake.png', date: '2026-05-06', size: '15 MB', version: '2.3.0', description: 'La versión definitiva...', screenshots: [] },
            { id: 2, name: 'KSM Dino Run 2.0', developer: 'KSM APK Site', category: 'Juegos', rating: 4.9, icon: 'img/dino.png', date: '2026-05-06', size: '10 MB', version: '2.0.0', description: 'Salta al desierto...', screenshots: [] }
        ];
        localStorage.setItem('ksm_apps_data', JSON.stringify(apps));
    }
    
    populateSelector();
    fillForm(apps[0].id);
}

function populateSelector() {
    const selector = document.getElementById('appSelector');
    selector.innerHTML = apps.map(app => `<option value="${app.id}">${app.name}</option>`).join('');
}

function fillForm(appId) {
    const app = apps.find(a => a.id == appId);
    if (!app) {
        // Clear form for new app
        document.getElementById('appName').value = '';
        document.getElementById('appDev').value = '';
        document.getElementById('appRating').value = 5.0;
        document.getElementById('appSize').value = '';
        document.getElementById('appVersion').value = '1.0.0';
        document.getElementById('appMediafire').value = '';
        document.getElementById('appIcon').value = '';
        document.getElementById('appScreenshots').value = '';
        document.getElementById('appDesc').value = '';
        return;
    }

    document.getElementById('appName').value = app.name;
    document.getElementById('appDev').value = app.developer;
    document.getElementById('appCategory').value = app.category;
    document.getElementById('appRating').value = app.rating;
    document.getElementById('appSize').value = app.size;
    document.getElementById('appVersion').value = app.version;
    document.getElementById('appMediafire').value = app.mediafire || '';
    document.getElementById('appIcon').value = app.icon || '';
    document.getElementById('appScreenshots').value = app.screenshots ? app.screenshots.join(', ') : '';
    document.getElementById('appDesc').value = app.description;
}

function setupEventListeners() {
    const selector = document.getElementById('appSelector');
    selector.addEventListener('change', (e) => fillForm(e.target.value));

    // Botón Nueva App
    document.getElementById('newAppBtn').addEventListener('click', () => {
        selector.value = ''; // Deseleccionar
        fillForm(null); // Limpiar formulario
    });

    // Botón Borrar App
    document.getElementById('deleteAppBtn').addEventListener('click', () => {
        const appId = selector.value;
        if (!appId) return;
        if (confirm('¿Seguro que quieres eliminar esta aplicación de la tienda?')) {
            apps = apps.filter(a => a.id != appId);
            saveAndRefresh();
        }
    });

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.addEventListener('click', () => {
        const appId = selector.value;
        const name = document.getElementById('appName').value;
        if (!name) return alert('El nombre es obligatorio');

        const appData = {
            name: name,
            developer: document.getElementById('appDev').value,
            category: document.getElementById('appCategory').value,
            rating: parseFloat(document.getElementById('appRating').value),
            size: document.getElementById('appSize').value,
            version: document.getElementById('appVersion').value,
            mediafire: document.getElementById('appMediafire').value,
            icon: formatPath(document.getElementById('appIcon').value),
            screenshots: document.getElementById('appScreenshots').value.split(',').map(s => formatPath(s.trim())).filter(s => s !== ''),
            description: document.getElementById('appDesc').value,
            date: new Date().toISOString().split('T')[0]
        };

        if (appId) {
            // Editar existente
            const index = apps.findIndex(a => a.id == appId);
            apps[index] = { ...apps[index], ...appData };
        } else {
            // Crear nueva
            appData.id = Date.now();
            apps.push(appData);
        }
        
        saveAndRefresh();
        alert('¡Aplicación guardada correctamente!');
    });

    // Restaurar sistema
    document.getElementById('resetBtn').addEventListener('click', () => {
        if (confirm('¿Restaurar valores iniciales?')) {
            localStorage.removeItem('ksm_apps_data');
            location.reload();
        }
    });

    // Exportar JSON
    document.getElementById('exportBtn').addEventListener('click', () => {
        console.log(JSON.stringify(apps, null, 4));
        alert('JSON exportado a la consola.');
    });
}

function formatPath(path) {
    if (!path) return '';
    if (path.startsWith('http') || path.startsWith('img/')) return path;
    return 'img/' + path;
}

function saveAndRefresh() {
    localStorage.setItem('ksm_apps_data', JSON.stringify(apps));
    populateSelector();
    if (apps.length > 0) fillForm(apps[0].id);
    else fillForm(null);
}
