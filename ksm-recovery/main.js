const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

let mainWindow = null;
let deepScanAbort = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 740,
    minWidth: 760,
    minHeight: 600,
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
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function listDrives() {
  try {
    const out = execSync(
      'powershell -NoProfile -Command "Get-PSDrive -PSProvider FileSystem | Select-Object Name,@{N=\'Used\';E={$_.Used}},@{N=\'Free\';E={$_.Free}} | ConvertTo-Json"',
      { windowsHide: true, encoding: 'utf8' }
    );
    const parsed = JSON.parse(out);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter((d) => d && d.Name)
      .map((d) => ({
        letter: String(d.Name).toUpperCase(),
        label: `${String(d.Name).toUpperCase()}:\\`,
        totalBytes: (Number(d.Used) || 0) + (Number(d.Free) || 0)
      }));
  } catch (e) {
    const fallback = [];
    for (const code of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      if (fs.existsSync(`${code}:\\`)) {
        fallback.push({ letter: code, label: `${code}:\\`, totalBytes: 0 });
      }
    }
    return fallback;
  }
}

function parseRecycleMetadata(iFilePath) {
  try {
    const buf = fs.readFileSync(iFilePath);
    if (buf.length < 28) return null;
    const version = buf.readBigUInt64LE(0);
    const origSize = Number(buf.readBigUInt64LE(8));
    let origPath = '';
    if (version === 2n && buf.length >= 28) {
      const pathLen = buf.readUInt32LE(24);
      origPath = buf.subarray(28, 28 + pathLen * 2).toString('utf16le').replace(/\0+$/, '');
    } else if (version === 1n && buf.length >= 544) {
      origPath = buf.subarray(24, 544).toString('utf16le').replace(/\0+$/, '');
    }
    if (!origPath) return null;
    return { origPath, origSize };
  } catch (e) {
    return null;
  }
}

function scanQuickRecycle(driveLetter) {
  const results = [];
  const binRoot = `${driveLetter}:\\$Recycle.Bin`;
  if (!fs.existsSync(binRoot)) return results;

  let sidDirs = [];
  try {
    sidDirs = fs.readdirSync(binRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch (e) {
    return results;
  }

  for (const sid of sidDirs) {
    const sidPath = path.join(binRoot, sid.name);
    let entries = [];
    try {
      entries = fs.readdirSync(sidPath);
    } catch (e) {
      continue;
    }

    for (const name of entries) {
      if (!name.startsWith('$I')) continue;
      const iPath = path.join(sidPath, name);
      const rName = '$R' + name.slice(2);
      const rPath = path.join(sidPath, rName);
      if (!fs.existsSync(rPath)) continue;

      const meta = parseRecycleMetadata(iPath);
      if (!meta) continue;

      let statSize = meta.origSize;
      try {
        const st = fs.statSync(rPath);
        if (st.isFile()) statSize = st.size;
      } catch (e) {}

      const ext = path.extname(meta.origPath).toLowerCase().replace('.', '') || 'archivo';
      results.push({
        id: `${driveLetter}-${sid.name}-${rName}`,
        mode: 'quick',
        name: path.basename(meta.origPath),
        originalPath: meta.origPath,
        type: ext.toUpperCase(),
        size: statSize,
        sourcePath: rPath
      });
    }
  }
  return results;
}

const SIGNATURES = [
  { type: 'JPG', ext: 'jpg', header: Buffer.from([0xff, 0xd8, 0xff]), footer: Buffer.from([0xff, 0xd9]), maxSize: 8 * 1024 * 1024 },
  { type: 'PNG', ext: 'png', header: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), footer: Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]), maxSize: 10 * 1024 * 1024 },
  { type: 'PDF', ext: 'pdf', header: Buffer.from('%PDF-'), footer: Buffer.from('%%EOF'), maxSize: 15 * 1024 * 1024 },
  { type: 'MP3', ext: 'mp3', header: Buffer.from([0x49, 0x44, 0x33]), footer: null, maxSize: 8 * 1024 * 1024 },
  { type: 'ZIP', ext: 'zip', header: Buffer.from([0x50, 0x4b, 0x03, 0x04]), footer: null, maxSize: 12 * 1024 * 1024 },
  { type: 'MP4', ext: 'mp4', header: Buffer.from('ftyp'), footer: null, headerOffset: -4, maxSize: 25 * 1024 * 1024 }
];

async function runDeepScan(driveLetter, maxScanMB, sender) {
  deepScanAbort = false;
  const rawPath = `\\\\.\\${driveLetter}:`;
  const CHUNK_SIZE = 1024 * 1024; // 1 MB aligned
  const maxBytes = (maxScanMB > 0 ? maxScanMB : 2048) * 1024 * 1024;
  const found = [];
  let fd = null;

  try {
    fd = fs.openSync(rawPath, 'r');
  } catch (err) {
    throw new Error(`No se pudo abrir ${rawPath} en modo crudo. Ejecuta KSM Recovery como Administrador.`);
  }

  try {
    const buf = Buffer.allocUnsafe(CHUNK_SIZE);
    let offset = 0;
    let fileIndex = 1;

    while (!deepScanAbort && offset < maxBytes) {
      let bytesRead = 0;
      try {
        bytesRead = fs.readSync(fd, buf, 0, CHUNK_SIZE, offset);
      } catch (e) {
        break;
      }
      if (bytesRead <= 0) break;

      const slice = bytesRead < CHUNK_SIZE ? buf.subarray(0, bytesRead) : buf;

      for (const sig of SIGNATURES) {
        let pos = 0;
        while (pos < slice.length) {
          const idx = slice.indexOf(sig.header, pos);
          if (idx === -1) break;
          const startOffset = offset + idx + (sig.headerOffset || 0);
          if (startOffset >= 0) {
            let estimatedSize = Math.min(sig.maxSize, 2 * 1024 * 1024);
            if (sig.footer) {
              const fIdx = slice.indexOf(sig.footer, idx + sig.header.length);
              if (fIdx !== -1) {
                estimatedSize = (fIdx - idx) + sig.footer.length;
              }
            }
            found.push({
              id: `deep-${fileIndex}`,
              mode: 'deep',
              name: `recuperado_${String(fileIndex).padStart(4, '0')}.${sig.ext}`,
              originalPath: `${rawPath} @ 0x${startOffset.toString(16).toUpperCase()}`,
              type: sig.type,
              size: estimatedSize,
              rawDrive: rawPath,
              offset: startOffset
            });
            fileIndex += 1;
            if (found.length >= 1500) {
              deepScanAbort = true;
              break;
            }
          }
          pos = idx + sig.header.length;
        }
        if (deepScanAbort) break;
      }

      offset += bytesRead;
      if (offset % (8 * 1024 * 1024) === 0 || offset >= maxBytes) {
        sender.send('deep-progress', {
          scannedMB: Math.round(offset / (1024 * 1024)),
          maxMB: Math.round(maxBytes / (1024 * 1024)),
          foundCount: found.length
        });
        await new Promise((r) => setTimeout(r, 5));
      }
    }
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch (e) {}
    }
  }

  return found;
}

ipcMain.handle('list-drives', () => listDrives());

ipcMain.handle('scan-quick', (_e, driveLetter) => scanQuickRecycle(driveLetter));

ipcMain.handle('scan-deep', async (event, { driveLetter, maxScanMB }) => {
  return runDeepScan(driveLetter, maxScanMB, event.sender);
});

ipcMain.handle('stop-deep', () => {
  deepScanAbort = true;
  return true;
});

ipcMain.handle('pick-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Selecciona una carpeta de destino segura (en otro disco si es posible)',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

ipcMain.handle('recover-files', (_e, { items, destDir }) => {
  let recovered = 0;
  const errors = [];

  for (const item of items) {
    try {
      const targetPath = path.join(destDir, item.name);
      if (item.mode === 'quick' && item.sourcePath) {
        fs.copyFileSync(item.sourcePath, targetPath);
        recovered += 1;
      } else if (item.mode === 'deep' && item.rawDrive) {
        const fd = fs.openSync(item.rawDrive, 'r');
        try {
          const outBuf = Buffer.allocUnsafe(item.size);
          const readBytes = fs.readSync(fd, outBuf, 0, item.size, item.offset);
          fs.writeFileSync(targetPath, outBuf.subarray(0, readBytes));
          recovered += 1;
        } finally {
          fs.closeSync(fd);
        }
      }
    } catch (err) {
      errors.push(`${item.name}: ${err.message}`);
    }
  }

  return { recovered, errors };
});

ipcMain.handle('open-external', (_e, url) => {
  if (typeof url === 'string' && url.startsWith('https://')) {
    shell.openExternal(url);
  }
});
