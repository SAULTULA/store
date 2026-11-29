const projectPathInput = document.getElementById('projectPath');
const btnSelectProject = document.getElementById('btnSelectProject');
const destinationInput = document.getElementById('destinationPath');
const apkNameInput = document.getElementById('apkName');
const btnSelectDir = document.getElementById('btnSelectDir');
const btnBuild = document.getElementById('btnBuild');
const btnClearLog = document.getElementById('btnClearLog');
const logOutput = document.getElementById('logOutput');
const statusText = document.getElementById('statusText');
const ghRepoInput = document.getElementById('ghRepo');
const ghTokenInput = document.getElementById('ghToken');
const relTagInput = document.getElementById('relTag');
const relCategoryInput = document.getElementById('relCategory');
const relDescInput = document.getElementById('relDesc');
const btnSelectArtifact = document.getElementById('btnSelectArtifact');
const btnPublish = document.getElementById('btnPublish');

let detectedProjectType = 'web'; // Default fallback
let lastArtifactPath = null;

// Load saved GitHub config
window.electronAPI.getGithubConfig().then((cfg) => {
    if (cfg) {
        if (cfg.repo) ghRepoInput.value = cfg.repo;
        if (cfg.token) ghTokenInput.value = cfg.token;
    }
});

// Select Project Directory
btnSelectProject.addEventListener('click', async () => {
    try {
        const info = await window.electronAPI.addCustomProject();
        if (info) {
            projectPathInput.value = info.path;
            detectedProjectType = info.type;
            const cleanName = info.name.split(' (')[0];
            updateDefaultApkName(cleanName);
        }
    } catch (err) {
        alert(err.message);
    }
});

function updateDefaultApkName(projectName) {
    const date = new Date();
    const dateStr = `${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2,'0')}${date.getDate().toString().padStart(2,'0')}`;
    apkNameInput.value = `${projectName}_${dateStr}`;
}

btnSelectDir.addEventListener('click', async () => {
    const path = await window.electronAPI.selectDirectory();
    if (path) {
        destinationInput.value = path;
    }
});

// Run Build
btnBuild.addEventListener('click', () => {
    const projectPath = projectPathInput.value;
    const projectType = detectedProjectType;
    const buildType = document.querySelector('input[name="buildType"]:checked').value;
    const destination = destinationInput.value;
    const apkName = apkNameInput.value;

    if (!projectPath || !destination || !apkName) {
        alert('Por favor, completa todos los campos.');
        return;
    }

    // UI state
    btnBuild.disabled = true;
    statusText.innerText = 'Compilando...';
    statusText.classList.add('builder__status--busy');
    logOutput.innerHTML = ''; // Clear log for new build
    addLogLine(`Iniciando compilación de ${projectPath}...`);

    window.electronAPI.runBuild({
        projectPath,
        buildType,
        destination,
        apkName,
        type: projectType
    });
});

btnClearLog.addEventListener('click', () => {
    logOutput.innerHTML = '<div class="terminal__line">Consola limpia.</div>';
});

// IPC Listeners
window.electronAPI.onBuildLog((data) => {
    addLogLine(data);
});

window.electronAPI.onBuildFinished((result) => {
    btnBuild.disabled = false;
    statusText.classList.remove('builder__status--busy');
    
    if (result.success) {
        lastArtifactPath = result.path;
        btnPublish.disabled = false;
        const cleanBase = apkNameInput.value.replace(/\.(apk|exe)$/i, '');
        if (!relTagInput.value) relTagInput.value = `${cleanBase}-release`;
        statusText.innerText = 'Listo';
        addLogLine(`\n=========================================`);
        addLogLine(`✅ ¡COMPILACIÓN FINALIZADA CON ÉXITO!`);
        addLogLine(`=========================================`);
        addLogLine(`📁 Ubicación: ${result.path}`);
        alert(`¡Build finalizada!\n\nEl archivo se guardó en:\n${result.path}`);
    } else {
        lastArtifactPath = null;
        btnPublish.disabled = true;
        statusText.innerText = 'Error';
        addLogLine(`\n=========================================`);
        addLogLine(`❌ ERROR EN EL PROCESO DE COMPILACIÓN`);
        addLogLine(`=========================================`);
        addLogLine(`Revisa los mensajes de arriba para ver el error específico.`);
        alert('Hubo un error en la compilación. Revisa la consola.');
    }
});

function addLogLine(text) {
    if (!text) return;
    
    // Evitar inundar la consola con puntos de progreso (limitar a 80 por linea)
    if (text === '.' && logOutput.lastElementChild && logOutput.lastElementChild.innerText.endsWith('.') && logOutput.lastElementChild.innerText.length < 80) {
        logOutput.lastElementChild.innerText += '.';
    } else {
        const line = document.createElement('div');
        line.className = 'terminal__line';
        line.innerText = text.replace(/\n$/, '');
        logOutput.appendChild(line);
    }
    
    // Auto-scroll suave al final
    logOutput.scrollTop = logOutput.scrollHeight;
}

btnSelectArtifact.addEventListener('click', async () => {
    const filePath = await window.electronAPI.selectArtifact();
    if (!filePath) return;

    lastArtifactPath = filePath;
    btnPublish.disabled = false;

    const fileName = filePath.split(/[/\\]/).pop();
    const baseName = fileName.replace(/\.(apk|exe)$/i, '');
    detectedProjectType = fileName.toLowerCase().endsWith('.exe') ? 'node' : 'android';

    if (!apkNameInput.value.trim()) apkNameInput.value = baseName;
    if (!relTagInput.value.trim()) relTagInput.value = `${baseName.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')}-release`;

    addLogLine(`📦 Archivo seleccionado para publicar: ${filePath}`);
});

btnPublish.addEventListener('click', async () => {
    if (!lastArtifactPath) return alert('Primero compila una aplicación.');
    const repo = ghRepoInput.value.trim();
    const token = ghTokenInput.value.trim();
    const tag = relTagInput.value.trim();

    if (!repo || !token || !tag) {
        return alert('Completa Repositorio, Token y Tag para publicar el Release.');
    }

    btnPublish.disabled = true;
    statusText.innerText = 'Publicando Release...';
    statusText.classList.add('builder__status--busy');

    try {
        await window.electronAPI.saveGithubConfig({ repo, token });
        const cleanName = apkNameInput.value.split('_')[0] || 'KSM App';
        const platform = detectedProjectType === 'node' ? 'desktop' : 'android';

        const res = await window.electronAPI.publishRelease({
            repo,
            token,
            tag,
            appName: cleanName,
            version: '1.0.0',
            category: relCategoryInput.value,
            platform,
            developer: 'KSM Labs',
            description: relDescInput.value.trim(),
            artifactPath: lastArtifactPath
        });

        statusText.innerText = 'Publicado';
        addLogLine(`🚀 Publicado en GitHub Releases: ${res.downloadUrl}`);
        alert(`¡Release publicado y agregado a apps.json!\n\nURL: ${res.downloadUrl}`);
    } catch (err) {
        statusText.innerText = 'Error';
        addLogLine(`❌ Error al publicar: ${err.message}`);
        alert(`Error al publicar Release:\n${err.message}`);
    } finally {
        btnPublish.disabled = false;
        statusText.classList.remove('builder__status--busy');
    }
});
