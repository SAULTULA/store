const { app, BrowserWindow, ipcMain, shell, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const http = require('http');
const https = require('https');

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

function getNowStamp() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatYmd(stamp) {
    if (stamp.length === 12) {
        return `${stamp.slice(6, 8)}/${stamp.slice(4, 6)}/${stamp.slice(0, 4)} ${stamp.slice(8, 10)}:${stamp.slice(10, 12)}`;
    }
    return `${stamp.slice(6, 8)}/${stamp.slice(4, 6)}/${stamp.slice(0, 4)}`;
}

function checkLicense(key, hwid) {
    if (!key || typeof key !== 'string') return { valid: false };
    const clean = key.trim().toUpperCase();
    if (clean === `KSM-LIC-${hwid}-${signHwid(hwid)}`) {
        return { valid: true, type: 'lic' };
    }
    const m = clean.match(/^KSM-DEMO-([A-F0-9]+)-(\d{8}|\d{12})-([A-Z0-9]{6})$/);
    if (m && m[1] === hwid && m[3] === signHwid(`${hwid}:${m[2]}`)) {
        const now = m[2].length === 12 ? getNowStamp() : getNowStamp().slice(0, 8);
        if (now > m[2]) return { valid: false, expired: true, ymd: m[2] };
        return { valid: true, type: 'demo', ymd: m[2] };
    }
    return { valid: false };
}

function isLicenseValid(key, hwid) {
    return checkLicense(key, hwid).valid;
}

let mainWindow;
let tray = null;
let isQuitting = false;

function createTray() {
    if (tray) return;
    tray = new Tray(path.join(__dirname, 'icon.png'));
    tray.setToolTip('KSM RadioBOSS Receptor');
    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Abrir Receptor',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                }
            }
        },
        { type: 'separator' },
        {
            label: 'Salir',
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) {
            mainWindow.hide();
        } else {
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 540,
        height: 740,
        minWidth: 460,
        minHeight: 620,
        resizable: true,
        icon: path.join(__dirname, 'icon.png'),
        backgroundColor: '#090e1a',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    mainWindow.setMenuBarVisibility(false);
    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    mainWindow.on('minimize', (e) => {
        e.preventDefault();
        mainWindow.hide();
    });

    mainWindow.on('close', (e) => {
        if (!isQuitting) {
            e.preventDefault();
            mainWindow.hide();
        }
    });
}

app.whenReady().then(() => {
    createWindow();
    createTray();
});
app.on('before-quit', () => {
    isQuitting = true;
});
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) app.quit();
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
    const res = checkLicense(key, hwid);
    if (!res.valid) {
        return {
            ok: false,
            error: res.expired
                ? `La clave demo venció el ${formatYmd(res.ymd)}. Solicita una licencia completa.`
                : 'Clave inválida para este equipo.'
        };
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

function httpRequest(urlStr, headers = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlStr);
        const mod = u.protocol === 'https:' ? https : http;
        const req = mod.request(
            {
                hostname: u.hostname,
                port: u.port || (u.protocol === 'https:' ? 443 : 80),
                path: u.pathname + u.search,
                method: 'GET',
                headers,
                timeout: 5000
            },
            (res) => {
                let data = '';
                res.setEncoding('utf8');
                res.on('data', chunk => { data += chunk; });
                res.on('end', () => resolve({ status: res.statusCode || 0, ok: res.statusCode >= 200 && res.statusCode < 300, text: data }));
            }
        );
        req.on('timeout', () => {
            req.destroy(new Error(`Tiempo de espera agotado conectando a ${u.hostname}:${u.port}`));
        });
        req.on('error', (err) => {
            const code = err.code || err.message;
            if (code === 'ECONNREFUSED') {
                reject(new Error(`Conexión rechazada en ${u.hostname}:${u.port} (Verifica que la API de RadioBOSS esté activada en Ajustes -> Control Remoto)`));
            } else {
                reject(new Error(`Error de red (${code}) en ${u.hostname}:${u.port}`));
            }
        });
        req.end();
    });
}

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
        const res = await httpRequest(att.url, att.headers);
        if (res.ok) return res.text;
        lastStatus = res.status;
        if (res.status !== 401 && res.status !== 403) {
            throw new Error(`HTTP ${res.status}`);
        }
    }
    throw new Error(`HTTP ${lastStatus} (Verifica usuario/contraseña API en RadioBOSS)`);
});
