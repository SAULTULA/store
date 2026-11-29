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
    const headers = {};
    let authQuery = '';

    if (user) {
        headers['Authorization'] = 'Basic ' + Buffer.from(`${user}:${pass || ''}`).toString('base64');
    } else if (pass) {
        authQuery = `pass=${encodeURIComponent(pass)}&`;
    }

    const url = `http://${cleanHost}:${cleanPort}/?${authQuery}${params}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
});

