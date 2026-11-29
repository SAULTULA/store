const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const userDataPath = path.join(app.getPath('appData'), 'KSMRadioBOSSReceptor');
if (!fs.existsSync(userDataPath)) fs.mkdirSync(userDataPath, { recursive: true });
const CFG_FILE = path.join(userDataPath, 'config.json');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 520,
        height: 640,
        resizable: false,
        backgroundColor: '#090e1a',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    mainWindow.setMenuBarVisibility(false);
    mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('load-config', () => {
    try {
        if (fs.existsSync(CFG_FILE)) return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
    } catch (e) {}
    return {
        receptorId: 'KSM-RB-' + Math.floor(1000 + Math.random() * 9000),
        host: '127.0.0.1',
        port: '9000',
        user: '',
        pass: ''
    };
});

ipcMain.handle('save-config', (_e, cfg) => {
    fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2));
    return true;
});

ipcMain.handle('rb-request', async (_e, { host, port, user, pass, params }) => {
    const cleanHost = (host || '127.0.0.1').trim();
    const cleanPort = (port || '9000').trim();
    const cleanUser = (user || '').trim();
    const cleanPass = pass || '';

    const attempts = [];
    if (cleanUser) {
        const basic = 'Basic ' + Buffer.from(`${cleanUser}:${cleanPass}`).toString('base64');
        attempts.push({ url: `http://${cleanHost}:${cleanPort}/?pass=${encodeURIComponent(cleanPass)}&${params}`, headers: { Authorization: basic } });
        attempts.push({ url: `http://${cleanHost}:${cleanPort}/?${params}`, headers: { Authorization: basic } });
    }
    if (cleanPass) {
        attempts.push({ url: `http://${cleanHost}:${cleanPort}/?pass=${encodeURIComponent(cleanPass)}&${params}`, headers: {} });
    }
    attempts.push({ url: `http://${cleanHost}:${cleanPort}/?${params}`, headers: {} });

    let lastStatus = 0;
    for (const att of attempts) {
        const res = await fetch(att.url, { headers: att.headers });
        if (res.ok) return res.text();
        lastStatus = res.status;
        if (res.status !== 401 && res.status !== 403) {
            throw new Error(`HTTP ${res.status}`);
        }
    }
    throw new Error(`HTTP ${lastStatus} (Verifica usuario/contraseña API en RadioBOSS)`);
});

