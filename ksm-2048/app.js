const boardEl = document.getElementById('board');
const scoreEl = document.getElementById('scoreEl');
const bestEl = document.getElementById('bestEl');
const undoBtn = document.getElementById('undoBtn');
const newBtn = document.getElementById('newBtn');
const statusEl = document.getElementById('statusEl');

let grid = [];
let prevGrid = null;
let prevScore = 0;
let score = 0;
let best = parseInt(localStorage.getItem('ksm_2048_best') || '0', 10);
let startX = 0;
let startY = 0;

function spawnTile() {
    const empty = [];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            if (grid[r][c] === 0) empty.push([r, c]);
        }
    }
    if (empty.length === 0) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    grid[r][c] = Math.random() < 0.9 ? 2 : 4;
}

function initGame() {
    grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    prevGrid = null;
    score = 0;
    spawnTile();
    spawnTile();
    statusEl.textContent = 'Desliza el dedo o usa las flechas';
    render();
}

function render() {
    boardEl.innerHTML = '';
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            const val = grid[r][c];
            const div = document.createElement('div');
            div.className = val ? `tile tile--${Math.min(2048, val)}` : 'tile';
            div.textContent = val || '';
            boardEl.appendChild(div);
        }
    }
    scoreEl.textContent = score;
    if (score > best) {
        best = score;
        localStorage.setItem('ksm_2048_best', String(best));
    }
    bestEl.textContent = best;
}

function slideRow(row) {
    const arr = row.filter(v => v !== 0);
    for (let i = 0; i < arr.length - 1; i++) {
        if (arr[i] === arr[i + 1]) {
            arr[i] *= 2;
            score += arr[i];
            if (arr[i] === 2048) statusEl.textContent = '¡Llegaste a 2048!';
            arr.splice(i + 1, 1);
        }
    }
    while (arr.length < 4) arr.push(0);
    return arr;
}

function move(dir) {
    const snapshot = grid.map(r => [...r]);
    const oldScore = score;
    let moved = false;

    const getLine = (i) => {
        if (dir === 'left') return [...grid[i]];
        if (dir === 'right') return [...grid[i]].reverse();
        if (dir === 'up') return [grid[0][i], grid[1][i], grid[2][i], grid[3][i]];
        return [grid[3][i], grid[2][i], grid[1][i], grid[0][i]];
    };

    const setLine = (i, line) => {
        const out = (dir === 'right' || dir === 'down') ? [...line].reverse() : line;
        for (let k = 0; k < 4; k++) {
            if (dir === 'left' || dir === 'right') {
                if (grid[i][k] !== out[k]) moved = true;
                grid[i][k] = out[k];
            } else {
                if (grid[k][i] !== out[k]) moved = true;
                grid[k][i] = out[k];
            }
        }
    };

    for (let i = 0; i < 4; i++) {
        setLine(i, slideRow(getLine(i)));
    }

    if (moved) {
        prevGrid = snapshot;
        prevScore = oldScore;
        spawnTile();
        render();
    }
}

undoBtn.addEventListener('click', () => {
    if (!prevGrid) return;
    grid = prevGrid.map(r => [...r]);
    score = prevScore;
    prevGrid = null;
    render();
});

newBtn.addEventListener('click', initGame);

document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') move('left');
    else if (e.key === 'ArrowRight') move('right');
    else if (e.key === 'ArrowUp') move('up');
    else if (e.key === 'ArrowDown') move('down');
});

boardEl.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
});

boardEl.addEventListener('pointerup', (e) => {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
});

initGame();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

