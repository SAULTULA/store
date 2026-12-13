const driveSelect = document.getElementById('driveSelect');
const modeTabs = Array.from(document.querySelectorAll('.mode-tab'));
const deepLimitWrap = document.getElementById('deepLimitWrap');
const deepLimitInput = document.getElementById('deepLimitInput');
const scanBtn = document.getElementById('scanBtn');
const stopBtn = document.getElementById('stopBtn');
const statusText = document.getElementById('statusText');
const foundCount = document.getElementById('foundCount');
const selectAllBtn = document.getElementById('selectAllBtn');
const recoverBtn = document.getElementById('recoverBtn');
const filesBody = document.getElementById('filesBody');

let currentMode = 'quick';
let foundItems = [];

function formatSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function updateRecoverButton() {
  const checked = filesBody.querySelectorAll('.file-check:checked').length;
  recoverBtn.disabled = checked === 0;
  recoverBtn.textContent = checked > 0 ? `Recuperar (${checked})` : 'Recuperar Seleccionados';
}

function renderFiles(items) {
  foundItems = items;
  foundCount.textContent = String(items.length);
  filesBody.innerHTML = '';

  if (items.length === 0) {
    filesBody.innerHTML = '<tr><td colspan="5" class="files-table__empty">No se encontraron archivos recuperables en este escaneo.</td></tr>';
    updateRecoverButton();
    return;
  }

  items.forEach((item, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="checkbox" class="file-check" data-idx="${idx}"></td>
      <td>${item.name}</td>
      <td>${item.type}</td>
      <td>${formatSize(item.size)}</td>
      <td>${item.originalPath}</td>
    `;
    tr.querySelector('.file-check').addEventListener('change', updateRecoverButton);
    filesBody.appendChild(tr);
  });
  updateRecoverButton();
}

modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    currentMode = tab.dataset.mode;
    modeTabs.forEach((t) => t.classList.remove('mode-tab--active'));
    tab.classList.add('mode-tab--active');
    deepLimitWrap.hidden = currentMode !== 'deep';
  });
});

scanBtn.addEventListener('click', async () => {
  const driveLetter = driveSelect.value;
  if (!driveLetter) return;

  scanBtn.disabled = true;
  if (currentMode === 'quick') {
    statusText.textContent = `Analizando Papelera en ${driveLetter}:\\...`;
    try {
      const items = await window.recoveryAPI.scanQuick(driveLetter);
      renderFiles(items);
      statusText.textContent = `Escaneo rápido finalizado. ${items.length} archivo(s) encontrado(s).`;
    } catch (err) {
      statusText.textContent = err.message;
    } finally {
      scanBtn.disabled = false;
    }
  } else {
    stopBtn.hidden = false;
    const maxScanMB = parseInt(deepLimitInput.value || '1024', 10);
    statusText.textContent = `Iniciando escaneo profundo en ${driveLetter}:\\ (sectores crudos)...`;
    try {
      const items = await window.recoveryAPI.scanDeep({ driveLetter, maxScanMB });
      renderFiles(items);
      statusText.textContent = `Escaneo profundo finalizado. ${items.length} archivo(s) detectado(s).`;
    } catch (err) {
      statusText.textContent = err.message;
    } finally {
      stopBtn.hidden = true;
      scanBtn.disabled = false;
    }
  }
});

stopBtn.addEventListener('click', async () => {
  await window.recoveryAPI.stopDeep();
  statusText.textContent = 'Deteniendo escaneo profundo...';
});

selectAllBtn.addEventListener('click', () => {
  const boxes = Array.from(filesBody.querySelectorAll('.file-check'));
  const allChecked = boxes.length > 0 && boxes.every((b) => b.checked);
  boxes.forEach((b) => { b.checked = !allChecked; });
  updateRecoverButton();
});

recoverBtn.addEventListener('click', async () => {
  const checkedBoxes = Array.from(filesBody.querySelectorAll('.file-check:checked'));
  const selected = checkedBoxes.map((b) => foundItems[parseInt(b.dataset.idx, 10)]).filter(Boolean);
  if (selected.length === 0) return;

  const destDir = await window.recoveryAPI.pickFolder();
  if (!destDir) return;

  statusText.textContent = `Recuperando ${selected.length} archivo(s)...`;
  const res = await window.recoveryAPI.recoverFiles({ items: selected, destDir });
  statusText.textContent = `Recuperados: ${res.recovered} archivo(s) en ${destDir}.${res.errors.length ? ` Errores: ${res.errors.length}` : ''}`;
});

window.recoveryAPI.onDeepProgress((p) => {
  statusText.textContent = `Escaneo profundo: ${p.scannedMB} / ${p.maxMB} MB analizados — ${p.foundCount} archivo(s) encontrado(s)...`;
});

// Rotating Promo Banner (Stream.KSM / Store <-> KSM Servicios)
(() => {
  const rotator = document.getElementById('promoRotator');
  if (!rotator) return;
  const slides = Array.from(rotator.querySelectorAll('.promo-banner'));
  slides.forEach((btn) => {
    btn.addEventListener('click', () => {
      window.recoveryAPI.openExternal(btn.dataset.url);
    });
  });

  if (slides.length < 2) return;
  let idx = 0;
  let paused = false;
  rotator.addEventListener('mouseenter', () => { paused = true; });
  rotator.addEventListener('mouseleave', () => { paused = false; });

  setInterval(() => {
    if (paused) return;
    slides[idx].classList.remove('promo-banner--active');
    idx = (idx + 1) % slides.length;
    slides[idx].classList.add('promo-banner--active');
  }, 5000);
})();

(async () => {
  const drives = await window.recoveryAPI.listDrives();
  driveSelect.innerHTML = '';
  drives.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d.letter;
    opt.textContent = d.label;
    driveSelect.appendChild(opt);
  });
})();
