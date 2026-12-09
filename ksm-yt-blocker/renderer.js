const statusPill = document.getElementById('statusPill');
const statusHint = document.getElementById('statusHint');
const toggleBtn = document.getElementById('toggleBtn');
const errorMsg = document.getElementById('errorMsg');
const domainsList = document.getElementById('domainsList');
const hideBtn = document.getElementById('hideBtn');

let currentBlocked = false;

function renderStatus(blocked) {
  currentBlocked = Boolean(blocked);
  statusPill.textContent = currentBlocked ? 'YOUTUBE BLOQUEADO' : 'YOUTUBE PERMITIDO';
  statusPill.className = `status-pill ${currentBlocked ? 'status-pill--blocked' : 'status-pill--allowed'}`;
  statusHint.textContent = currentBlocked
    ? 'El acceso a YouTube está bloqueado en este equipo.'
    : 'YouTube funciona con normalidad en este equipo.';
  toggleBtn.textContent = currentBlocked ? 'Deshabilitar Bloqueo' : 'Habilitar Bloqueo';
  toggleBtn.className = `btn-toggle ${currentBlocked ? 'btn-toggle--allow' : 'btn-toggle--block'}`;
}

toggleBtn.addEventListener('click', async () => {
  errorMsg.textContent = '';
  const res = await window.ytBlockerAPI.toggleBlock(!currentBlocked);
  if (!res.ok) {
    errorMsg.textContent = res.error || 'No se pudo cambiar el estado.';
  }
  renderStatus(res.blocked);
});

hideBtn.addEventListener('click', () => {
  window.ytBlockerAPI.hideWindow();
});

window.ytBlockerAPI.onStatusChanged((data) => {
  renderStatus(data.blocked);
});

(async () => {
  const data = await window.ytBlockerAPI.getStatus();
  renderStatus(data.blocked);
  domainsList.innerHTML = '';
  (data.domains || []).forEach((d) => {
    const li = document.createElement('li');
    li.textContent = d;
    domainsList.appendChild(li);
  });
})();
