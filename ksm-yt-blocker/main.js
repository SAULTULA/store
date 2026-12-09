const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const HOSTS_PATH = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'etc', 'hosts');
const MARKER_START = '# KSM-YT-BLOCKER-START';
const MARKER_END = '# KSM-YT-BLOCKER-END';

const DEFAULT_DOMAINS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
  'studio.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'i.ytimg.com',
  's.ytimg.com'
];

let mainWindow = null;
let tray = null;
let isQuitting = false;

function readHostsSafe() {
  try {
    return fs.readFileSync(HOSTS_PATH, 'utf8');
  } catch (e) {
    return '';
  }
}

function isBlocked() {
  const content = readHostsSafe();
  return content.includes(MARKER_START) && content.includes(MARKER_END);
}

function flushDns() {
  try {
    execSync('ipconfig /flushdns', { windowsHide: true, stdio: 'ignore' });
  } catch (e) {}
}

function stripBlock(content) {
  const regex = new RegExp(`\\r?\\n?${MARKER_START}[\\s\\S]*?${MARKER_END}\\r?\\n?`, 'g');
  return content.replace(regex, '\n').trimEnd() + '\n';
}

function setBlocked(enable) {
  try {
    let content = stripBlock(readHostsSafe());
    if (enable) {
      const lines = [MARKER_START];
      for (const d of DEFAULT_DOMAINS) {
        lines.push(`127.0.0.1 ${d}`);
        lines.push(`::1 ${d}`);
      }
      lines.push(MARKER_END);
      content = content.trimEnd() + '\n\n' + lines.join('\n') + '\n';
    }
    fs.writeFileSync(HOSTS_PATH, content, 'utf8');
    flushDns();
    updateTrayMenu();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('status-changed', { blocked: isBlocked() });
    }
    return { ok: true, blocked: isBlocked() };
  } catch (err) {
    return {
      ok: false,
      blocked: isBlocked(),
      error: 'No se pudo modificar el archivo hosts. Ejecuta la app como Administrador.'
    };
  }
}

function showControlPanel() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  }
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu() {
  if (!tray) return;
  const blocked = isBlocked();
  tray.setToolTip(`KSM YouTube Blocker — ${blocked ? 'BLOQUEADO' : 'PERMITIDO'}`);
  const menu = Menu.buildFromTemplate([
    {
      label: blocked ? 'Estado: YouTube BLOQUEADO' : 'Estado: YouTube PERMITIDO',
      enabled: false
    },
    { type: 'separator' },
    {
      label: blocked ? 'Deshabilitar Bloqueo' : 'Habilitar Bloqueo',
      click: () => setBlocked(!blocked)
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
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return;
  tray = new Tray(path.join(__dirname, 'icon.png'));
  updateTrayMenu();

  // Solo abre el panel de control con Alt + Doble Clic
  tray.on('double-click', (event) => {
    if (event && event.altKey) {
      showControlPanel();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 540,
    resizable: false,
    show: false,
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

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.whenReady().then(() => {
    createWindow();
    createTray();
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', (e) => {
    if (!isQuitting) e.preventDefault();
  });
}

ipcMain.handle('get-status', () => ({
  blocked: isBlocked(),
  domains: DEFAULT_DOMAINS
}));

ipcMain.handle('toggle-block', (_e, enable) => setBlocked(Boolean(enable)));

ipcMain.handle('hide-window', () => {
  if (mainWindow) mainWindow.hide();
});
