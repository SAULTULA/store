const MODES = {
    focus: { seconds: 25 * 60, label: 'Tiempo de enfoque', color: '#3b82f6' },
    short: { seconds: 5 * 60, label: 'Pausa corta', color: '#10b981' },
    long: { seconds: 15 * 60, label: 'Descanso largo', color: '#06b6d4' }
};

const CIRCUMFERENCE = 2 * Math.PI * 96;

let currentMode = 'focus';
let remainingSeconds = MODES.focus.seconds;
let timerInterval = null;
let sessions = parseInt(localStorage.getItem('ksm_focus_sessions') || '0', 10);
let tasks = JSON.parse(localStorage.getItem('ksm_focus_tasks') || '[]');

const timeDisplay = document.getElementById('timeDisplay');
const modeLabel = document.getElementById('modeLabel');
const progressCircle = document.getElementById('progressCircle');
const toggleBtn = document.getElementById('toggleBtn');
const resetBtn = document.getElementById('resetBtn');
const sessionBadge = document.getElementById('sessionBadge');
const taskForm = document.getElementById('taskForm');
const taskInput = document.getElementById('taskInput');
const taskList = document.getElementById('taskList');
const tasksCount = document.getElementById('tasksCount');

progressCircle.style.strokeDasharray = CIRCUMFERENCE;

function updateDisplay() {
    const mins = Math.floor(remainingSeconds / 60).toString().padStart(2, '0');
    const secs = (remainingSeconds % 60).toString().padStart(2, '0');
    timeDisplay.textContent = `${mins}:${secs}`;

    const total = MODES[currentMode].seconds;
    const offset = CIRCUMFERENCE * (1 - remainingSeconds / total);
    progressCircle.style.strokeDashoffset = offset;
    progressCircle.style.stroke = MODES[currentMode].color;
    sessionBadge.textContent = `${sessions} ${sessions === 1 ? 'sesión' : 'sesiones'}`;
}

function playChime() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
    } catch (e) {}
}

function switchMode(mode) {
    stopTimer();
    currentMode = mode;
    remainingSeconds = MODES[mode].seconds;
    modeLabel.textContent = MODES[mode].label;

    document.querySelectorAll('.mode-tabs__btn').forEach(btn => {
        btn.classList.toggle('mode-tabs__btn--active', btn.dataset.mode === mode);
    });
    updateDisplay();
}

function startTimer() {
    if (timerInterval) return;
    toggleBtn.textContent = 'Pausar';
    timerInterval = setInterval(() => {
        remainingSeconds -= 1;
        if (remainingSeconds <= 0) {
            stopTimer();
            remainingSeconds = 0;
            playChime();
            if (currentMode === 'focus') {
                sessions += 1;
                localStorage.setItem('ksm_focus_sessions', String(sessions));
            }
            updateDisplay();
            return;
        }
        updateDisplay();
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    toggleBtn.textContent = 'Iniciar';
}

toggleBtn.addEventListener('click', () => {
    if (timerInterval) stopTimer();
    else startTimer();
});

resetBtn.addEventListener('click', () => {
    stopTimer();
    remainingSeconds = MODES[currentMode].seconds;
    updateDisplay();
});

document.querySelectorAll('.mode-tabs__btn').forEach(btn => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
});

function saveTasks() {
    localStorage.setItem('ksm_focus_tasks', JSON.stringify(tasks));
}

function renderTasks() {
    taskList.innerHTML = '';
    const pending = tasks.filter(t => !t.done).length;
    tasksCount.textContent = `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}`;

    tasks.forEach(task => {
        const li = document.createElement('li');
        li.className = `task-item${task.done ? ' task-item--done' : ''}`;

        const label = document.createElement('label');
        label.className = 'task-item__check';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = task.done;
        checkbox.addEventListener('change', () => {
            task.done = checkbox.checked;
            saveTasks();
            renderTasks();
        });

        const span = document.createElement('span');
        span.className = 'task-item__text';
        span.textContent = task.text;

        label.appendChild(checkbox);
        label.appendChild(span);

        const delBtn = document.createElement('button');
        delBtn.className = 'task-item__delete';
        delBtn.type = 'button';
        delBtn.setAttribute('aria-label', 'Eliminar');
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => {
            tasks = tasks.filter(t => t.id !== task.id);
            saveTasks();
            renderTasks();
        });

        li.appendChild(label);
        li.appendChild(delBtn);
        taskList.appendChild(li);
    });
}

taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = taskInput.value.trim();
    if (!text) return;
    tasks.unshift({ id: Date.now(), text, done: false });
    taskInput.value = '';
    saveTasks();
    renderTasks();
});

updateDisplay();
renderTasks();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

