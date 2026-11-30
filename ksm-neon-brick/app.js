const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('scoreEl');
const levelEl = document.getElementById('levelEl');
const livesEl = document.getElementById('livesEl');
const bestEl = document.getElementById('bestEl');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlaySub = document.getElementById('overlaySub');
const startBtn = document.getElementById('startBtn');

let score = 0;
let level = 1;
let lives = 3;
let best = parseInt(localStorage.getItem('ksm_brick_best') || '0', 10);
let running = false;
let audioCtx = null;

const COLORS = ['#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b'];
const paddle = { w: 86, h: 14, x: 157, y: 526 };
let balls = [];
let bricks = [];
let powerups = [];

bestEl.textContent = best;

function beep(freq, dur = 0.06) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.frequency.setValueAtTime(freq, audioCtx.currentTime);
        g.gain.setValueAtTime(0.12, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) {}
}

function buildBricks() {
    bricks = [];
    const rows = Math.min(7, 4 + level);
    const cols = 7;
    const w = 48, h = 18, pad = 6, offX = 14, offY = 48;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            bricks.push({ x: offX + c * (w + pad), y: offY + r * (h + pad), w, h, color: COLORS[r % COLORS.length], alive: true });
        }
    }
}

function resetBall() {
    const spd = 3.6 + Math.min(2.2, level * 0.25);
    balls = [{ x: paddle.x + paddle.w / 2, y: paddle.y - 10, vx: spd * (Math.random() > 0.5 ? 1 : -1), vy: -spd, r: 7 }];
}

function startGame() {
    score = 0; level = 1; lives = 3; paddle.w = 86; powerups = [];
    buildBricks(); resetBall(); updateHud();
    overlay.hidden = true;
    if (!running) { running = true; requestAnimationFrame(loop); }
}

function updateHud() {
    scoreEl.textContent = score;
    levelEl.textContent = level;
    livesEl.textContent = lives;
    if (score > best) { best = score; localStorage.setItem('ksm_brick_best', String(best)); }
    bestEl.textContent = best;
}

function loop() {
    if (!running) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Bricks
    let remaining = 0;
    for (const b of bricks) {
        if (!b.alive) continue;
        remaining++;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    if (remaining === 0) {
        level++;
        paddle.w = 86;
        buildBricks();
        resetBall();
        updateHud();
        beep(920, 0.14);
    }

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
        const p = powerups[i];
        p.y += 2.5;
        ctx.fillStyle = p.type === 'wide' ? '#10b981' : '#f59e0b';
        ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
        if (p.y >= paddle.y && p.y <= paddle.y + paddle.h && p.x >= paddle.x && p.x <= paddle.x + paddle.w) {
            if (p.type === 'wide') paddle.w = Math.min(140, paddle.w + 26);
            else if (balls.length < 4) balls.push({ x: paddle.x + paddle.w / 2, y: paddle.y - 10, vx: 3.5, vy: -3.5, r: 7 });
            beep(1040, 0.08);
            powerups.splice(i, 1);
        } else if (p.y > canvas.height) {
            powerups.splice(i, 1);
        }
    }

    // Paddle
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);

    // Balls
    for (let i = balls.length - 1; i >= 0; i--) {
        const ball = balls[i];
        ball.x += ball.vx;
        ball.y += ball.vy;

        if (ball.x - ball.r < 0 || ball.x + ball.r > canvas.width) { ball.vx *= -1; beep(420, 0.03); }
        if (ball.y - ball.r < 0) { ball.vy *= -1; beep(420, 0.03); }

        if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y - ball.r <= paddle.y + paddle.h && ball.x >= paddle.x && ball.x <= paddle.x + paddle.w) {
            const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
            ball.vx = hit * 4.6;
            ball.vy = -Math.abs(ball.vy);
            beep(560, 0.04);
        }

        for (const b of bricks) {
            if (!b.alive) continue;
            if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w && ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) {
                b.alive = false;
                ball.vy *= -1;
                score += 10 * level;
                updateHud();
                beep(740, 0.04);
                if (Math.random() < 0.14) {
                    powerups.push({ x: b.x + b.w / 2, y: b.y, type: Math.random() > 0.5 ? 'wide' : 'multi' });
                }
                break;
            }
        }

        ctx.fillStyle = '#06b6d4';
        ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();

        if (ball.y - ball.r > canvas.height) {
            balls.splice(i, 1);
        }
    }

    if (balls.length === 0) {
        lives--;
        updateHud();
        beep(220, 0.18);
        if (lives <= 0) {
            running = false;
            overlayTitle.textContent = 'Fin del Juego';
            overlaySub.textContent = `Puntuación final: ${score}`;
            startBtn.textContent = 'REINTENTAR';
            overlay.hidden = false;
            return;
        }
        resetBall();
    }

    requestAnimationFrame(loop);
}

canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    paddle.x = Math.max(0, Math.min(canvas.width - paddle.w, x - paddle.w / 2));
});

startBtn.addEventListener('click', startGame);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

