const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const userDataPath = path.join(app.getPath('appData'), 'KSMRadioBOSSReceptor');
if (!fs.existsSync(userDataPath)) fs.mkdirSync(userDataPath, { recursive: true });
const CFG_FILE = path.join(userDataPath, 'config.json');

function getHWID() {
    const raw = [
        os.hostname(),
        os.platform(),
        os.arch(),
        (os.cpus()[0] && os.cpus()[0].model) || '',
        String(os.totalmem())
    ].join('|');
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 8).toUpperCase();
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

function isLicenseValid(key, hwid) {
    if (!key || typeof key !== 'string') return false;
    const clean = key.trim().toUpperCase();
    return clean === `KSM-LIC-${hwid}-${signHwid(hwid)}`;
}

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 520,
        height: 670,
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

function readConfig() {
    try {
        if (fs.existsSync(CFG_FILE)) return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
    } catch (e) {}
    return {
        receptorId: 'KSM-RB-' + Math.floor(1000 + Math.random() * 9000),
        host: '127.0.0.1',
        port: '9000',
        user: '',
        pass: '',
        licenseKey: ''
    };
}

ipcMain.handle('get-license-status', () => {
    const hwid = getHWID();
    const cfg = readConfig();
    return { hwid, activated: isLicenseValid(cfg.licenseKey, hwid) };
});

ipcMain.handle('activate-license', (_e, key) => {
    const hwid = getHWID();
    if (!isLicenseValid(key, hwid)) {
        return { ok: false, error: 'Clave inválida para este equipo.' };
    }
    const cfg = readConfig();
    cfg.licenseKey = key.trim().toUpperCase();
    fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2));
    return { ok: true };
});

ipcMain.handle('open-external', (_e, url) => {
    if (typeof url === 'string' && url.startsWith('https://')) {
        shell.openExternal(url);
    }
});

ipcMain.handle('load-config', () => readConfig());

ipcMain.handle('save-config', (_e, cfg) => {
    const prev = readConfig();
    fs.writeFileSync(CFG_FILE, JSON.stringify({ ...prev, ...cfg }, null, 2));
    return true;
});

ipcMain.handle('rb-request', async (_e, { host, port, user, pass, params }) => {
    const hwid = getHWID();
    const cfg = readConfig();
    if (!isLicenseValid(cfg.licenseKey, hwid)) {
        throw new Error('Licencia no activada en este equipo');
    }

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
