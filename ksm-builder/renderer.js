const projectSelect = document.getElementById('project');
const destinationInput = document.getElementById('destinationPath');
const apkNameInput = document.getElementById('apkName');
const btnSelectDir = document.getElementById('btnSelectDir');
const btnAddProject = document.getElementById('btnAddProject');
const btnBuild = document.getElementById('btnBuild');
const btnClearLog = document.getElementById('btnClearLog');
const logOutput = document.getElementById('logOutput');
const statusText = document.getElementById('statusText');

// Initial Load
async function loadProjects() {
    const projects = await window.electronAPI.getProjects();
    if (projects.length === 0) {
        projectSelect.innerHTML = '<option value="">No se encontraron proyectos</option>';
        return;
    }
    projectSelect.innerHTML = projects.map(p => `<option value="${p.path}" data-type="${p.type}">${p.name}</option>`).join('');
    
    // Set default APK name based on first project
    const selectedOption = projectSelect.options[projectSelect.selectedIndex];
    if (selectedOption) {
        updateDefaultApkName(selectedOption.text.split(' (')[0]);
    }
}

window.addEventListener('DOMContentLoaded', loadProjects);

btnAddProject.addEventListener('click', async () => {
    try {
        const info = await window.electronAPI.addCustomProject();
        if (info) {
            await loadProjects();
            // Seleccionar el nuevo proyecto
            projectSelect.value = info.path;
            updateDefaultApkName(info.name.split(' (')[0]);
            alert(`Proyecto "${info.name}" añadido correctamente.`);
        }
    } catch (err) {
        alert(err.message);
    }
});

projectSelect.addEventListener('change', (e) => {
    const selectedOption = projectSelect.options[projectSelect.selectedIndex];
    const cleanName = selectedOption.text.split(' (')[0];
    updateDefaultApkName(cleanName);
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
    const selectedOption = projectSelect.options[projectSelect.selectedIndex];
    const projectPath = projectSelect.value;
    const projectType = selectedOption.dataset.type;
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
    addLogLine(`Iniciando compilación de ${selectedOption.text}...`);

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
        statusText.innerText = 'Listo';
        addLogLine(`\n=========================================`);
        addLogLine(`✅ ¡COMPILACIÓN FINALIZADA CON ÉXITO!`);
        addLogLine(`=========================================`);
        addLogLine(`📁 Ubicación: ${result.path}`);
        alert(`¡Build finalizada!\n\nEl APK se guardó en:\n${result.path}`);
    } else {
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
