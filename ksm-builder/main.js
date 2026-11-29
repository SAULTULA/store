const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

// Forzar el uso de una carpeta local para cache y datos (evita error de Acceso Denegado)
const userDataPath = path.join(__dirname, 'data');
if (!fs.existsSync(userDataPath)) fs.mkdirSync(userDataPath, { recursive: true });
app.setPath('userData', userDataPath);

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 800,
        backgroundColor: '#0f172a', // Matches --color-bg-dark
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        },
        titleBarStyle: 'hidden',
        titleBarOverlay: {
            color: '#1e293b',
            symbolColor: '#f1f5f9'
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
const PROJECTS_FILE = path.join(userDataPath, 'projects.json');
const VERSIONS_FILE = path.join(userDataPath, 'versions.json');

function getStoredVersions() {
    try {
        if (fs.existsSync(VERSIONS_FILE)) {
            return JSON.parse(fs.readFileSync(VERSIONS_FILE, 'utf8'));
        }
    } catch (e) {}
    return {};
}

function getNextWebVersion(projectPath) {
    const versions = getStoredVersions();
    const key = path.basename(projectPath).toLowerCase();
    const current = versions[key] || { versionCode: 0, versionName: '1.0.0' };
    const nextCode = (current.versionCode || 0) + 1;

    let nextName = '1.0.0';
    if (current.versionCode > 0 && current.versionName) {
        const parts = current.versionName.split('.').map(n => parseInt(n, 10) || 0);
        while (parts.length < 3) parts.push(0);
        parts[parts.length - 1] += 1;
        nextName = parts.join('.');
    }

    versions[key] = { versionCode: nextCode, versionName: nextName };
    fs.writeFileSync(VERSIONS_FILE, JSON.stringify(versions, null, 2));
    return versions[key];
}

function getStoredProjects() {
    try {
        if (fs.existsSync(PROJECTS_FILE)) {
            return JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf8'));
        }
    } catch (e) {}
    return [];
}

function saveProjects(projects) {
    fs.writeFileSync(PROJECTS_FILE, JSON.stringify(projects, null, 2));
}

// IPC Handlers
ipcMain.handle('select-directory', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    if (canceled) return null;
    return filePaths[0];
});

ipcMain.handle('select-artifact', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar APK o EXE compilado',
        properties: ['openFile'],
        filters: [
            { name: 'Instaladores (APK / EXE)', extensions: ['apk', 'exe'] }
        ]
    });
    if (canceled) return null;
    return filePaths[0];
});

ipcMain.handle('get-projects', async () => {
    const searchPaths = [
        path.join(__dirname, '..'),
        'D:\\Poyectos',
        'E:\\ksm-grigory'
    ];
    let projects = [];

    // 1. Auto-detected
    for (const rootDir of searchPaths) {
        try {
            if (!fs.existsSync(rootDir)) continue;
            const items = fs.readdirSync(rootDir);
            for (const item of items) {
                const itemPath = path.join(rootDir, item);
                const info = identifyProject(itemPath);
                if (info) projects.push(info);
            }
        } catch (err) {}
    }

    // 2. Stored (Manual)
    const stored = getStoredProjects();
    const validStored = [];
    for (const p of stored) {
        if (fs.existsSync(p.path)) {
            const info = identifyProject(p.path);
            if (info) {
                validStored.push(info);
                // Evitar duplicados con los auto-detectados
                if (!projects.find(ap => ap.path === info.path)) {
                    projects.push(info);
                }
            }
        }
    }
    
    // Actualizar almacenamiento con solo los validos
    saveProjects(validStored);
    
    return projects;
});

ipcMain.handle('add-custom-project', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar Carpeta de Proyecto',
        properties: ['openDirectory']
    });
    
    if (canceled) return null;
    
    const pPath = filePaths[0];
    const info = identifyProject(pPath);
    
    if (info) {
        const stored = getStoredProjects();
        if (!stored.find(p => p.path === pPath)) {
            stored.push({ path: pPath });
            saveProjects(stored);
        }
        return info;
    } else {
        throw new Error('La carpeta seleccionada no parece ser un proyecto Android o Electron válido.');
    }
});

function identifyProject(itemPath) {
    try {
        if (fs.statSync(itemPath).isDirectory()) {
            const name = path.basename(itemPath);
            // Android Check
            if (fs.existsSync(path.join(itemPath, 'gradlew')) || 
                fs.existsSync(path.join(itemPath, 'gradlew.bat')) ||
                fs.existsSync(path.join(itemPath, 'app', 'build.gradle'))) {
                return { name: `${name} (Android)`, path: itemPath, type: 'android' };
            } 
            // Node/Electron Check
            else if (fs.existsSync(path.join(itemPath, 'package.json'))) {
                const pkg = JSON.parse(fs.readFileSync(path.join(itemPath, 'package.json'), 'utf8'));
                return { name: `${pkg.name || name} (Electron)`, path: itemPath, type: 'node' };
            }
            // Static Web Check
            else if (fs.existsSync(path.join(itemPath, 'index.html'))) {
                return { name: `${name} (Web)`, path: itemPath, type: 'web' };
            }
            // Fallback para permitir seleccionar cualquier carpeta como proyecto
            else {
                return { name: `${name} (Web/Otro)`, path: itemPath, type: 'web' };
            }
        }
    } catch (e) {}
    return null;
}

// Crear carpeta de plantillas si no existe
const TEMPLATE_PATH = path.join(__dirname, 'gradle-template');
if (!fs.existsSync(TEMPLATE_PATH)) fs.mkdirSync(TEMPLATE_PATH, { recursive: true });

function ensureGradleWrapper(projectPath) {
    const gradlew = path.join(projectPath, 'gradlew.bat');
    const jarPath = path.join(projectPath, 'gradle', 'wrapper', 'gradle-wrapper.jar');
    
    // Si falta el .bat O falta el .jar, inyectamos/reparamos
    if (fs.existsSync(gradlew) && fs.existsSync(jarPath)) return;

    mainWindow.webContents.send('build-log', `[INFO] Motor Gradle incompleto o faltante. Iniciando reparación automática...\n`);
    
    // Buscar una plantilla válida: Nuestra plantilla maestra
    const possibleTemplates = [
        TEMPLATE_PATH
    ];

    let source = null;
    for (const t of possibleTemplates) {
        if (fs.existsSync(path.join(t, 'gradlew.bat'))) {
            // Verificar si tiene el .jar (lo mas importante)
            if (fs.existsSync(path.join(t, 'gradle', 'wrapper', 'gradle-wrapper.jar'))) {
                source = t;
                break;
            }
        }
    }

    if (source) {
        try {
            mainWindow.webContents.send('build-log', `[INFO] Copiando motor Gradle desde plantilla: ${path.basename(source)}...\n`);
            
            // Copiar archivos base
            fs.copyFileSync(path.join(source, 'gradlew.bat'), path.join(projectPath, 'gradlew.bat'));
            fs.copyFileSync(path.join(source, 'gradlew'), path.join(projectPath, 'gradlew'));
            
            // Copiar carpeta gradle/wrapper con todo su contenido (incluyendo el .jar)
            const srcWrapper = path.join(source, 'gradle', 'wrapper');
            const destWrapper = path.join(projectPath, 'gradle', 'wrapper');
            
            if (!fs.existsSync(destWrapper)) fs.mkdirSync(destWrapper, { recursive: true });
            
            fs.readdirSync(srcWrapper).forEach(file => {
                fs.copyFileSync(path.join(srcWrapper, file), path.join(destWrapper, file));
            });
            
            mainWindow.webContents.send('build-log', `[SUCCESS] Gradle reparado correctamente. Continuando...\n`);
        } catch (err) {
            mainWindow.webContents.send('build-log', `[ERROR] Falló la inyección de Gradle: ${err.message}\n`);
        }
    } else {
        mainWindow.webContents.send('build-log', `[ERROR] No se encontró una plantilla de Gradle válida.\n`);
    }
}

function bumpVersion(projectPath, type) {
    try {
        if (type === 'android') {
            const gradlePath = path.join(projectPath, 'app', 'build.gradle');
            if (fs.existsSync(gradlePath)) {
                let content = fs.readFileSync(gradlePath, 'utf8');
                // Incrementar versionCode (solo números enteros)
                content = content.replace(/versionCode\s+(\d+)/, (m, code) => `versionCode ${parseInt(code) + 1}`);
                // Incrementar versionName (formato x.y.z)
                content = content.replace(/versionName\s+"([\d.]+)"/, (m, name) => {
                    const parts = name.split('.');
                    if (parts.length > 0) {
                        const lastIdx = parts.length - 1;
                        parts[lastIdx] = parseInt(parts[lastIdx]) + 1;
                    }
                    const newName = parts.join('.');
                    mainWindow.webContents.send('build-log', `[VERSION] Actualizando de v${name} a v${newName}\n`);
                    return `versionName "${newName}"`;
                });
                fs.writeFileSync(gradlePath, content);
            }
        } else {
            const pkgPath = path.join(projectPath, 'package.json');
            if (fs.existsSync(pkgPath)) {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
                const parts = pkg.version.split('.');
                if (parts.length > 0) {
                    parts[parts.length - 1] = parseInt(parts[parts.length - 1]) + 1;
                }
                const oldV = pkg.version;
                pkg.version = parts.join('.');
                mainWindow.webContents.send('build-log', `[VERSION] Actualizando de v${oldV} a v${pkg.version}\n`);
                fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
            }
        }
    } catch (e) {
        mainWindow.webContents.send('build-log', `[WARN] Error en auto-incremento: ${e.message}\n`);
    }
}

ipcMain.on('run-build', (event, { projectPath, buildType, destination, apkName, type }) => {
    const isWindows = process.platform === 'win32';
    let command, args;

    mainWindow.webContents.send('build-log', `Iniciando proceso para ${path.basename(projectPath)}...\n`);
    bumpVersion(projectPath, type);

    if (type === 'android') {
        ensureGradleWrapper(projectPath);
        command = isWindows ? 'gradlew.bat' : './gradlew';
        args = [buildType === 'release' ? 'assembleRelease' : 'assembleDebug'];
    } else if (type === 'web') {
        const webVer = getNextWebVersion(projectPath);
        mainWindow.webContents.send('build-log', `[VERSION] Web App -> versionCode ${webVer.versionCode}, versionName "${webVer.versionName}"\n`);
        const tempPath = prepareWebProject(projectPath, apkName, webVer);
        projectPath = tempPath; // Redirect build to temp folder
        ensureGradleWrapper(projectPath);
        command = isWindows ? 'gradlew.bat' : './gradlew';
        args = [buildType === 'release' ? 'assembleRelease' : 'assembleDebug'];
        type = 'android'; // Treat as android from here on
    } else {
        command = isWindows ? 'npm.cmd' : 'npm';
        args = ['run', 'build'];
    }

    const build = spawn(command, args, { cwd: projectPath, shell: true });

    // Limpiar log anterior al empezar
    const logFile = path.join(__dirname, 'build_log.txt');
    if (fs.existsSync(logFile)) fs.unlinkSync(logFile);

    build.stdout.on('data', (data) => {
        const text = data.toString();
        fs.appendFileSync(logFile, text);
        mainWindow.webContents.send('build-log', text);
    });

    build.stderr.on('data', (data) => {
        const text = data.toString();
        fs.appendFileSync(logFile, text);
        mainWindow.webContents.send('build-log', text);
    });

    build.on('close', (code) => {
        if (code === 0) {
            mainWindow.webContents.send('build-log', `\nSUCCESS: Build finished successfully.\n`);
            
            let artifactSource = null;
            let finalName = apkName;

            if (type === 'android') {
                const apkDir = path.join(projectPath, 'app', 'build', 'outputs', 'apk', buildType);
                if (fs.existsSync(apkDir)) {
                    const files = fs.readdirSync(apkDir);
                    const apkFile = files.find(f => f.endsWith('.apk'));
                    if (apkFile) artifactSource = path.join(apkDir, apkFile);
                }
                if (!finalName.endsWith('.apk')) finalName += '.apk';
            } else {
                const distDir = path.join(projectPath, 'dist');
                if (fs.existsSync(distDir)) {
                    const files = fs.readdirSync(distDir);
                    // Look for the executable (usually starts with KSMDownloader or name in package)
                    const exeFile = files.find(f => f.endsWith('.exe') && !f.includes('blockmap'));
                    if (exeFile) artifactSource = path.join(distDir, exeFile);
                }
                if (!finalName.endsWith('.exe')) finalName += '.exe';
            }
            
            if (artifactSource) {
                const newPath = path.join(destination, finalName);
                try {
                    if (!fs.existsSync(destination)) fs.mkdirSync(destination, { recursive: true });
                    fs.copyFileSync(artifactSource, newPath);
                    mainWindow.webContents.send('build-log', `Artifact copied to: ${newPath}\n`);
                    mainWindow.webContents.send('build-finished', { success: true, path: newPath });
                } catch (err) {
                    mainWindow.webContents.send('build-log', `Error moving artifact: ${err.message}\n`);
                }
            } else {
                mainWindow.webContents.send('build-log', `Could not find resulting artifact.\n`);
                mainWindow.webContents.send('build-finished', { success: false });
            }
        } else {
            mainWindow.webContents.send('build-log', `\nFAILED: Build exited with code ${code}\n`);
            mainWindow.webContents.send('build-finished', { success: false });
        }
    });
});
function copyRecursiveSync(src, dest) {
    const name = path.basename(src);
    if (name === '.gradle' || name === '.git' || name === 'node_modules') return;

    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
        fs.readdirSync(src).forEach((childItemName) => {
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
        });
    } else {
        fs.copyFileSync(src, dest);
    }
}

function prepareWebProject(projectPath, apkName, webVer = { versionCode: 1, versionName: '1.0.0' }) {
    const tempDir = path.join(userDataPath, 'temp_build');
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
    fs.mkdirSync(tempDir, { recursive: true });

    const templateDir = path.join(__dirname, 'web-template');
    
    // 1. Copy Template
    copyRecursiveSync(templateDir, tempDir);

    // 2. Copy Web Files to Assets
    const assetsDir = path.join(tempDir, 'app', 'src', 'main', 'assets');
    if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });
    copyRecursiveSync(projectPath, assetsDir);

    // 3. Copy Keystore
    const keystorePath = path.join(__dirname, 'ksm-apps.keystore');
    if (fs.existsSync(keystorePath)) {
        fs.copyFileSync(keystorePath, path.join(tempDir, 'ksm-apps.keystore'));
    }

    // 4. Create gradle.properties for Signing
    const props = [
        'android.useAndroidX=true',
        'android.enableJetifier=true',
        'KSM_RELEASE_STORE_FILE=../ksm-apps.keystore',
        'KSM_RELEASE_STORE_PASSWORD=03112002',
        'KSM_RELEASE_KEY_ALIAS=ksm-key',
        'KSM_RELEASE_KEY_PASSWORD=03112002'
    ].join('\n');
    fs.writeFileSync(path.join(tempDir, 'gradle.properties'), props);

    // 4b. Copy local.properties (SDK Path)
    const localPropsPath = path.join(__dirname, 'local.properties');
    const destLocalProps = path.join(tempDir, 'local.properties');
    
    if (fs.existsSync(localPropsPath)) {
        fs.copyFileSync(localPropsPath, destLocalProps);
        mainWindow.webContents.send('build-log', `[INFO] SDK detectado desde ksm-builder/local.properties.\n`);
    } else {
        const sdkEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || 'C:/Users/PRODUCER/AppData/Local/Android/Sdk';
        fs.writeFileSync(destLocalProps, `sdk.dir=${sdkEnv.replace(/\\/g, '/')}`);
        mainWindow.webContents.send('build-log', `[INFO] SDK configurado automáticamente.\n`);
    }

    // 5. Handle App Icon (logo.png or icon.png)
    const possibleIcons = ['logo.png', 'icon.png', 'logo.jpg', 'icon.jpg'];
    let sourceIcon = null;
    for (const iconName of possibleIcons) {
        const fullIconPath = path.join(projectPath, iconName);
        if (fs.existsSync(fullIconPath)) {
            sourceIcon = fullIconPath;
            break;
        }
    }

    const resDir = path.join(tempDir, 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi');
    if (!fs.existsSync(resDir)) fs.mkdirSync(resDir, { recursive: true });

    if (sourceIcon) {
        const ext = path.extname(sourceIcon);
        fs.copyFileSync(sourceIcon, path.join(resDir, `ic_launcher${ext}`));
        // Update manifest if it's a jpg
        if (ext === '.jpg') {
            const manifestPath = path.join(tempDir, 'app', 'src', 'main', 'AndroidManifest.xml');
            let manifest = fs.readFileSync(manifestPath, 'utf8');
            manifest = manifest.replace('android:icon="@mipmap/ic_launcher"', 'android:icon="@mipmap/ic_launcher_jpg"'); // This is a bit simplified, better stick to png for now
            fs.writeFileSync(manifestPath, manifest);
        }
    } else {
        // Fallback to default builder icon if exists
        const fallbackIcon = path.join(__dirname, 'default-icon.png');
        if (fs.existsSync(fallbackIcon)) {
            fs.copyFileSync(fallbackIcon, path.join(resDir, 'ic_launcher.png'));
        }
    }

    // 6. Customize App Name and ID
    const manifestPath = path.join(tempDir, 'app', 'src', 'main', 'AndroidManifest.xml');
    let manifest = fs.readFileSync(manifestPath, 'utf8');
    manifest = manifest.replace('android:label="KSM Web App"', `android:label="${apkName.split('_')[0]}"`);
    fs.writeFileSync(manifestPath, manifest);

    const buildGradlePath = path.join(tempDir, 'app', 'build.gradle');
    let buildGradle = fs.readFileSync(buildGradlePath, 'utf8');
    const safeName = apkName.toLowerCase().replace(/[^a-z0-9]/g, '');
    buildGradle = buildGradle
        .replace('applicationId "com.ksm.webview"', `applicationId "com.ksm.${safeName}"`)
        .replace(/versionCode\s+\d+/, `versionCode ${webVer.versionCode}`)
        .replace(/versionName\s+"[^"]+"/, `versionName "${webVer.versionName}"`);
    fs.writeFileSync(buildGradlePath, buildGradle);

    return tempDir;
}

// --- GitHub Releases & Store Catalog Integration ---
const GITHUB_CONFIG_FILE = path.join(userDataPath, 'github-config.json');
const STORE_CATALOG_FILE = path.join(__dirname, '..', 'apps.json');

ipcMain.handle('get-github-config', () => {
    try {
        if (fs.existsSync(GITHUB_CONFIG_FILE)) {
            return JSON.parse(fs.readFileSync(GITHUB_CONFIG_FILE, 'utf8'));
        }
    } catch (e) {}
    return { repo: 'SAULTULA/store', token: '' };
});

ipcMain.handle('save-github-config', (_event, config) => {
    fs.writeFileSync(GITHUB_CONFIG_FILE, JSON.stringify(config, null, 2));
    return true;
});

ipcMain.handle('publish-release', async (_event, payload) => {
    const { repo, token, tag, appName, version, category, platform, developer, description, iconUrl, artifactPath } = payload;

    if (!token) throw new Error('Se requiere un GitHub Personal Access Token (con permiso repo) para subir Releases.');
    if (!fs.existsSync(artifactPath)) throw new Error(`No se encontró el archivo compilado: ${artifactPath}`);

    const headers = {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'KSM-App-Builder'
    };

    mainWindow.webContents.send('build-log', `\n[RELEASE] Creando o buscando release '${tag}' en ${repo}...\n`);

    // 1. Check if release tag already exists, else create it
    let release;
    const getRes = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, { headers });
    if (getRes.ok) {
        release = await getRes.json();
        mainWindow.webContents.send('build-log', `[RELEASE] Release existente encontrado (ID: ${release.id}).\n`);
    } else {
        const createRes = await fetch(`https://api.github.com/repos/${repo}/releases`, {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tag_name: tag,
                name: `${appName} v${version}`,
                body: description || `Release oficial de ${appName} v${version}`,
                draft: false,
                prerelease: false
            })
        });
        if (!createRes.ok) {
            const errText = await createRes.text();
            throw new Error(`Error al crear Release (${createRes.status}): ${errText}`);
        }
        release = await createRes.json();
        mainWindow.webContents.send('build-log', `[RELEASE] Release creado con éxito.\n`);
    }

    // 2. Upload artifact asset
    const fileName = path.basename(artifactPath);
    const fileBuffer = fs.readFileSync(artifactPath);
    const sizeMB = (fileBuffer.length / (1024 * 1024)).toFixed(1) + ' MB';

    // Delete existing asset with same name if present
    if (Array.isArray(release.assets)) {
        const existingAsset = release.assets.find(a => a.name === fileName);
        if (existingAsset) {
            await fetch(`https://api.github.com/repos/${repo}/releases/assets/${existingAsset.id}`, {
                method: 'DELETE',
                headers
            });
        }
    }

    const uploadUrlBase = release.upload_url.split('{')[0];
    mainWindow.webContents.send('build-log', `[RELEASE] Subiendo ${fileName} (${sizeMB})...\n`);

    const uploadRes = await fetch(`${uploadUrlBase}?name=${encodeURIComponent(fileName)}`, {
        method: 'POST',
        headers: {
            ...headers,
            'Content-Type': 'application/octet-stream'
        },
        body: fileBuffer
    });

    if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(`Error al subir archivo (${uploadRes.status}): ${errText}`);
    }

    const assetData = await uploadRes.json();
    const downloadUrl = assetData.browser_download_url;
    mainWindow.webContents.send('build-log', `[RELEASE] Archivo publicado en: ${downloadUrl}\n`);

    // 3. Update apps.json in store root
    let catalog = [];
    if (fs.existsSync(STORE_CATALOG_FILE)) {
        try {
            catalog = JSON.parse(fs.readFileSync(STORE_CATALOG_FILE, 'utf8'));
        } catch (e) {
            catalog = [];
        }
    }

    const today = new Date().toISOString().split('T')[0];
    const existingIdx = catalog.findIndex(a => a.name.toLowerCase() === appName.toLowerCase());
    const entry = {
        id: existingIdx >= 0 ? catalog[existingIdx].id : Date.now(),
        name: appName,
        developer: developer || 'KSM Labs',
        category: category || 'Aplicaciones',
        platform: platform || 'android',
        rating: existingIdx >= 0 ? catalog[existingIdx].rating : 5.0,
        icon: iconUrl || 'assets/icon-192.png',
        date: today,
        size: sizeMB,
        version: version || '1.0.0',
        releaseTag: tag,
        link: downloadUrl,
        description: description || `${appName} disponible para descarga directa.`
    };

    if (existingIdx >= 0) catalog[existingIdx] = entry;
    else catalog.unshift(entry);

    fs.writeFileSync(STORE_CATALOG_FILE, JSON.stringify(catalog, null, 2));
    mainWindow.webContents.send('build-log', `[STORE] Catálogo apps.json actualizado.\n`);

    return { downloadUrl, entry };
});
