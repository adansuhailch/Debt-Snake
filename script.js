
// ==================== GAME CONFIGURATION ====================
const CONFIG = {
    gridSize: 20,
    cellSize: 30,
    initialSpeed: 150,
    minSpeed: 60,
    speedDecrement: 3,
    foodValue: 100,
    jackpotValue: 500,
    jackpotDuration: 7000, // 7 seconds
    jackpotSpawnInterval: 5, // every 5 points
    obstacleSpawnScore: 300, // start spawning obstacles at this score
    maxObstacles: 8,
    localStorageKey: 'debtSnake_highScore_v1'
};

// ==================== WEALTH TIERS ====================
const WEALTH_TIERS = [
    { threshold: 0, label: 'Beginner', color: '#00ff88' },
    { threshold: 500, label: 'Trader', color: '#00ff88' },
    { threshold: 1000, label: 'Investor', color: '#00ffaa' },
    { threshold: 2500, label: 'Portfolio Manager', color: '#00ffcc' },
    { threshold: 5000, label: 'Venture Capitalist', color: '#00ffff' },
    { threshold: 10000, label: 'Hedge Fund Manager', color: '#00ccff' },
    { threshold: 25000, label: 'Private Equity', color: '#0099ff' },
    { threshold: 50000, label: 'Wealth Manager', color: '#0066ff' },
    { threshold: 100000, label: 'Crorepati', color: '#ffd700' },
    { threshold: 250000, label: 'Billionaire', color: '#ffaa00' },
    { threshold: 500000, label: 'Tycoon', color: '#ff8800' },
    { threshold: 1000000, label: 'Mogul', color: '#ff6600' }
];

// ==================== GAME STATE ====================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('canvasContainer');

let gameState = 'start'; // start, playing, gameover
let snake = [];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let food = null;
let jackpot = null;
let jackpotTimer = null;
let jackpotSpawnTime = 0;
let obstacles = [];
let score = 0;
let highScore = 0;
let gameLoop = null;
let lastRenderTime = 0;
let currentSpeed = CONFIG.initialSpeed;
let debtMultiplier = 1.0;
let particles = [];
let screenShakeIntensity = 0;
let screenShakeDecay = 0.9;
let animationFrame = null;

// ==================== LOCAL STORAGE ====================
function loadHighScore() {
    try {
        const saved = localStorage.getItem(CONFIG.localStorageKey);
        if (saved) {
            highScore = parseInt(saved, 10) || 0;
        }
    } catch (e) {
        highScore = 0;
    }
    updateHighScoreDisplay();
}

function saveHighScore() {
    try {
        if (score > highScore) {
            highScore = score;
            localStorage.setItem(CONFIG.localStorageKey, highScore.toString());
            updateHighScoreDisplay();
        }
    } catch (e) {
        // Silent fail for localStorage
    }
}

// ==================== UI UPDATES ====================
function formatCurrency(value) {
    if (value >= 10000000) {
        return 'Rs. ' + (value / 10000000).toFixed(2) + ' Cr';
    } else if (value >= 100000) {
        return 'Rs. ' + (value / 100000).toFixed(2) + ' L';
    } else if (value >= 1000) {
        return 'Rs. ' + (value / 1000).toFixed(1) + 'K';
    }
    return 'Rs. ' + value;
}

function getWealthTier(score) {
    for (let i = WEALTH_TIERS.length - 1; i >= 0; i--) {
        if (score >= WEALTH_TIERS[i].threshold) {
            return WEALTH_TIERS[i];
        }
    }
    return WEALTH_TIERS[0];
}

function updateScoreDisplay() {
    document.getElementById('scoreDisplay').textContent = formatCurrency(score);
    const tier = getWealthTier(score);
    const badge = document.getElementById('tierBadge');
    badge.textContent = tier.label;
    badge.style.color = tier.color;
    badge.style.borderColor = tier.color;
    badge.style.background = tier.color + '20';
}

function updateHighScoreDisplay() {
    document.getElementById('highScoreDisplay').textContent = formatCurrency(highScore);
    document.getElementById('startHighScore').textContent = formatCurrency(highScore);
}

function updateDebtDisplay() {
    debtMultiplier = 1.0 + (score / 5000);
    document.getElementById('debtDisplay').textContent = debtMultiplier.toFixed(1) + 'x';
}

function updateStatus(text, isActive = true) {
    document.getElementById('statusText').textContent = text;
    const indicator = document.getElementById('statusIndicator');
    indicator.style.background = isActive ? 'var(--neon-green)' : 'var(--neon-red)';
    indicator.style.boxShadow = isActive ? '0 0 8px var(--neon-green)' : '0 0 8px var(--neon-red)';
}

// ==================== PARTICLE SYSTEM ====================
function createParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 4,
            life: 1.0,
            decay: 0.02 + Math.random() * 0.03,
            color: color,
            size: 2 + Math.random() * 3
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        p.size *= 0.98;
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

function renderParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    });
}

// ==================== SCREEN SHAKE ====================
function triggerScreenShake(intensity = 10) {
    screenShakeIntensity = intensity;
    container.classList.add('screen-shake');
    setTimeout(() => container.classList.remove('screen-shake'), 500);
}

function applyScreenShake() {
    if (screenShakeIntensity > 0.5) {
        const dx = (Math.random() - 0.5) * screenShakeIntensity * 2;
        const dy = (Math.random() - 0.5) * screenShakeIntensity * 2;
        ctx.save();
        ctx.translate(dx, dy);
        screenShakeIntensity *= screenShakeDecay;
        return true;
    }
    return false;
}

// ==================== GAME INITIALIZATION ====================
function initGame() {
    const cols = Math.floor(canvas.width / CONFIG.cellSize);
    const rows = Math.floor(canvas.height / CONFIG.cellSize);
    const startX = Math.floor(cols / 2);
    const startY = Math.floor(rows / 2);

    snake = [
        { x: startX, y: startY },
        { x: startX - 1, y: startY },
        { x: startX - 2, y: startY }
    ];

    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    score = 0;
    currentSpeed = CONFIG.initialSpeed;
    debtMultiplier = 1.0;
    obstacles = [];
    jackpot = null;
    jackpotTimer = null;
    particles = [];
    screenShakeIntensity = 0;

    spawnFood();
    updateScoreDisplay();
    updateDebtDisplay();
    updateStatus('Markets Open - Trading Active');
}

// ==================== SPAWNING ====================
function getRandomPosition() {
    const cols = Math.floor(canvas.width / CONFIG.cellSize);
    const rows = Math.floor(canvas.height / CONFIG.cellSize);
    return {
        x: Math.floor(Math.random() * cols),
        y: Math.floor(Math.random() * rows)
    };
}

function isPositionOccupied(pos) {
    // Check snake
    for (const segment of snake) {
        if (segment.x === pos.x && segment.y === pos.y) return true;
    }
    // Check obstacles
    for (const obs of obstacles) {
        if (obs.x === pos.x && obs.y === pos.y) return true;
    }
    // Check food
    if (food && food.x === pos.x && food.y === pos.y) return true;
    // Check jackpot
    if (jackpot && jackpot.x === pos.x && jackpot.y === pos.y) return true;
    return false;
}

function getValidPosition() {
    let pos;
    let attempts = 0;
    do {
        pos = getRandomPosition();
        attempts++;
    } while (isPositionOccupied(pos) && attempts < 100);
    return pos;
}

function spawnFood() {
    food = getValidPosition();
    food.type = 'coin';
}

function spawnJackpot() {
    if (jackpot) return;
    jackpot = getValidPosition();
    jackpot.spawnTime = Date.now();
    jackpot.maxLife = CONFIG.jackpotDuration;
}

function spawnObstacle() {
    if (obstacles.length >= CONFIG.maxObstacles) return;
    const pos = getValidPosition();
    const types = ['TAX', 'INFLATION', 'INTEREST'];
    const type = types[Math.floor(Math.random() * types.length)];
    obstacles.push({
        x: pos.x,
        y: pos.y,
        type: type,
        moving: Math.random() > 0.5,
        dir: Math.random() > 0.5 ? { x: 1, y: 0 } : { x: 0, y: 1 },
        moveTimer: 0,
        moveInterval: 500 + Math.random() * 1000
    });
}

// ==================== GAME LOGIC ====================
function update(currentTime) {
    if (gameState !== 'playing') return;

    const deltaTime = currentTime - lastRenderTime;
    if (deltaTime < currentSpeed) return;
    lastRenderTime = currentTime;

    // Update direction
    direction = { ...nextDirection };

    // Calculate new head position
    const head = snake[0];
    const newHead = {
        x: head.x + direction.x,
        y: head.y + direction.y
    };

    // Check wall collision
    const cols = Math.floor(canvas.width / CONFIG.cellSize);
    const rows = Math.floor(canvas.height / CONFIG.cellSize);

    if (newHead.x < 0 || newHead.x >= cols || newHead.y < 0 || newHead.y >= rows) {
        gameOver('Market Boundary Breached');
        return;
    }

    // Check self collision
    for (const segment of snake) {
        if (newHead.x === segment.x && newHead.y === segment.y) {
            gameOver('Self-Investment Loop Detected');
            return;
        }
    }

    // Check obstacle collision
    for (const obs of obstacles) {
        if (newHead.x === obs.x && newHead.y === obs.y) {
            gameOver('Debt Block: ' + obs.type);
            return;
        }
    }

    // Move snake
    snake.unshift(newHead);

    // Check food collision
    let ate = false;
    if (food && newHead.x === food.x && newHead.y === food.y) {
        score += CONFIG.foodValue;
        ate = true;
        createParticles(
            food.x * CONFIG.cellSize + CONFIG.cellSize / 2,
            food.y * CONFIG.cellSize + CONFIG.cellSize / 2,
            '#00ff88',
            12
        );
        spawnFood();

        // Check jackpot spawn
        const pointsSinceLast = Math.floor(score / CONFIG.foodValue) % CONFIG.jackpotSpawnInterval;
        if (pointsSinceLast === 0 && score > 0) {
            spawnJackpot();
        }

        // Spawn obstacles based on score
        if (score >= CONFIG.obstacleSpawnScore && Math.random() < 0.15) {
            spawnObstacle();
        }

        // Increase speed
        currentSpeed = Math.max(CONFIG.minSpeed, CONFIG.initialSpeed - (score / 100) * CONFIG.speedDecrement);
    }

    // Check jackpot collision
    if (jackpot && newHead.x === jackpot.x && newHead.y === jackpot.y) {
        score += CONFIG.jackpotValue;
        ate = true;
        createParticles(
            jackpot.x * CONFIG.cellSize + CONFIG.cellSize / 2,
            jackpot.y * CONFIG.cellSize + CONFIG.cellSize / 2,
            '#ffd700',
            20
        );
        jackpot = null;
        jackpotTimer = null;
    }

    // Remove tail if didn't eat
    if (!ate) {
        snake.pop();
    }

    // Update obstacles
    updateObstacles(deltaTime);

    // Check jackpot expiration
    if (jackpot) {
        const elapsed = Date.now() - jackpot.spawnTime;
        if (elapsed >= jackpot.maxLife) {
            createParticles(
                jackpot.x * CONFIG.cellSize + CONFIG.cellSize / 2,
                jackpot.y * CONFIG.cellSize + CONFIG.cellSize / 2,
                '#ff3366',
                8
            );
            jackpot = null;
            jackpotTimer = null;
        }
    }

    updateScoreDisplay();
    updateDebtDisplay();
}

function updateObstacles(deltaTime) {
    const cols = Math.floor(canvas.width / CONFIG.cellSize);
    const rows = Math.floor(canvas.height / CONFIG.cellSize);

    for (const obs of obstacles) {
        if (!obs.moving) continue;

        obs.moveTimer += deltaTime;
        if (obs.moveTimer >= obs.moveInterval) {
            obs.moveTimer = 0;

            let newX = obs.x + obs.dir.x;
            let newY = obs.y + obs.dir.y;

            // Bounce off walls
            if (newX < 0 || newX >= cols || newY < 0 || newY >= rows) {
                obs.dir.x *= -1;
                obs.dir.y *= -1;
                newX = obs.x + obs.dir.x;
                newY = obs.y + obs.dir.y;
            }

            // Check if new position is valid (not on snake or food)
            let valid = true;
            for (const segment of snake) {
                if (segment.x === newX && segment.y === newY) {
                    valid = false;
                    break;
                }
            }
            if (food && food.x === newX && food.y === newY) valid = false;
            if (jackpot && jackpot.x === newX && jackpot.y === newY) valid = false;

            if (valid) {
                obs.x = newX;
                obs.y = newY;
            } else {
                // Try perpendicular direction
                const temp = obs.dir.x;
                obs.dir.x = obs.dir.y;
                obs.dir.y = temp;
            }
        }
    }
}

// ==================== RENDERING ====================
function render() {
    // Clear canvas
    ctx.fillStyle = '#0a0a20';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Apply screen shake
    const shaking = applyScreenShake();

    // Draw grid
    drawGrid();

    // Draw obstacles
    drawObstacles();

    // Draw food
    if (food) drawFood();

    // Draw jackpot
    if (jackpot) drawJackpot();

    // Draw snake
    drawSnake();

    // Draw particles
    updateParticles();
    renderParticles();

    if (shaking) {
        ctx.restore();
    }
}

function drawGrid() {
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.05)';
    ctx.lineWidth = 1;

    for (let x = 0; x <= canvas.width; x += CONFIG.cellSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    for (let y = 0; y <= canvas.height; y += CONFIG.cellSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
}

function drawSnake() {
    const tier = getWealthTier(score);

    snake.forEach((segment, index) => {
        const x = segment.x * CONFIG.cellSize;
        const y = segment.y * CONFIG.cellSize;
        const size = CONFIG.cellSize - 2;

        // Head glow
        if (index === 0) {
            ctx.shadowColor = tier.color;
            ctx.shadowBlur = 20;
            ctx.fillStyle = tier.color;
            ctx.fillRect(x + 1, y + 1, size, size);
            ctx.shadowBlur = 0;

            // Eyes
            ctx.fillStyle = '#000';
            const eyeSize = 4;
            const eyeOffset = 6;

            if (direction.x === 1) {
                ctx.fillRect(x + size - eyeOffset, y + eyeOffset, eyeSize, eyeSize);
                ctx.fillRect(x + size - eyeOffset, y + size - eyeOffset - 4, eyeSize, eyeSize);
            } else if (direction.x === -1) {
                ctx.fillRect(x + eyeOffset, y + eyeOffset, eyeSize, eyeSize);
                ctx.fillRect(x + eyeOffset, y + size - eyeOffset - 4, eyeSize, eyeSize);
            } else if (direction.y === -1) {
                ctx.fillRect(x + eyeOffset, y + eyeOffset, eyeSize, eyeSize);
                ctx.fillRect(x + size - eyeOffset - 4, y + eyeOffset, eyeSize, eyeSize);
            } else {
                ctx.fillRect(x + eyeOffset, y + size - eyeOffset - 4, eyeSize, eyeSize);
                ctx.fillRect(x + size - eyeOffset - 4, y + size - eyeOffset - 4, eyeSize, eyeSize);
            }

            // Currency label on head
            ctx.fillStyle = '#000';
            ctx.font = 'bold 10px Orbitron';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Rs', x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2 + 1);
        } else {
            // Body segments with gradient
            const alpha = 1 - (index / snake.length) * 0.6;
            ctx.fillStyle = tier.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
            ctx.fillRect(x + 2, y + 2, size - 2, size - 2);

            // Inner glow
            ctx.fillStyle = tier.color + '40';
            ctx.fillRect(x + 4, y + 4, size - 6, size - 6);
        }
    });
}

function drawFood() {
    const x = food.x * CONFIG.cellSize;
    const y = food.y * CONFIG.cellSize;
    const cx = x + CONFIG.cellSize / 2;
    const cy = y + CONFIG.cellSize / 2;

    // Glow
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 15;

    // Coin circle
    ctx.fillStyle = '#00ff88';
    ctx.beginPath();
    ctx.arc(cx, cy, CONFIG.cellSize / 2 - 4, 0, Math.PI * 2);
    ctx.fill();

    // Inner shine
    ctx.fillStyle = '#00ffaa';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, CONFIG.cellSize / 2 - 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    // + symbol
    ctx.fillStyle = '#000';
    ctx.font = 'bold 14px Orbitron';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', cx, cy + 1);
}

function drawJackpot() {
    const x = jackpot.x * CONFIG.cellSize;
    const y = jackpot.y * CONFIG.cellSize;
    const cx = x + CONFIG.cellSize / 2;
    const cy = y + CONFIG.cellSize / 2;

    const elapsed = Date.now() - jackpot.spawnTime;
    const remaining = Math.max(0, jackpot.maxLife - elapsed);
    const progress = remaining / jackpot.maxLife;

    // Pulsing effect
    const pulse = Math.sin(Date.now() / 200) * 0.3 + 0.7;

    // Glow
    ctx.shadowColor = '#ffd700';
    ctx.shadowBlur = 20 * pulse;

    // Briefcase body
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(x + 4, y + 6, CONFIG.cellSize - 8, CONFIG.cellSize - 10);

    // Briefcase handle
    ctx.fillStyle = '#ffaa00';
    ctx.fillRect(x + 10, y + 2, CONFIG.cellSize - 20, 4);

    ctx.shadowBlur = 0;

    // Countdown bar
    const barWidth = CONFIG.cellSize - 8;
    const barHeight = 3;
    const barX = x + 4;
    const barY = y + CONFIG.cellSize - 4;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(barX, barY, barWidth, barHeight);

    ctx.fillStyle = progress > 0.3 ? '#ffd700' : '#ff3366';
    ctx.fillRect(barX, barY, barWidth * progress, barHeight);
}

function drawObstacles() {
    obstacles.forEach(obs => {
        const x = obs.x * CONFIG.cellSize;
        const y = obs.y * CONFIG.cellSize;
        const size = CONFIG.cellSize - 2;

        // Glow
        ctx.shadowColor = '#ff3366';
        ctx.shadowBlur = 15;

        // Block
        ctx.fillStyle = '#ff3366';
        ctx.fillRect(x + 1, y + 1, size, size);

        // Warning stripes
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 1);
        ctx.lineTo(x + 6, y + 1);
        ctx.lineTo(x + 1, y + 6);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x + size, y + size);
        ctx.lineTo(x + size - 5, y + size);
        ctx.lineTo(x + size, y + size - 5);
        ctx.fill();

        ctx.shadowBlur = 0;

        // Label
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 7px Rajdhani';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(obs.type, x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2);
    });
}

// ==================== GAME LOOP ====================
function gameLoopFn(currentTime) {
    if (gameState === 'playing') {
        update(currentTime);
    }
    render();
    animationFrame = requestAnimationFrame(gameLoopFn);
}

// ==================== GAME STATE MANAGEMENT ====================
function startGame() {
    gameState = 'playing';
    document.getElementById('startOverlay').classList.add('hidden');
    document.getElementById('gameOverOverlay').classList.add('hidden');
    initGame();
    lastRenderTime = performance.now();
}

function gameOver(reason) {
    gameState = 'gameover';
    saveHighScore();
    triggerScreenShake(15);

    document.getElementById('bankruptReason').textContent = reason;
    document.getElementById('finalScore').textContent = formatCurrency(score);
    document.getElementById('gameOverOverlay').classList.remove('hidden');
    updateStatus('Bankrupt! Game Over', false);
}

// ==================== INPUT HANDLING ====================
function handleDirection(newDir) {
    if (gameState !== 'playing') return;

    // Prevent 180-degree turns
    if (newDir.x === -direction.x && newDir.y === -direction.y) return;
    if (snake.length > 1 && newDir.x === -direction.x && newDir.y === -direction.y) return;

    nextDirection = newDir;
}

document.addEventListener('keydown', (e) => {
    switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
            e.preventDefault();
            handleDirection({ x: 0, y: -1 });
            break;
        case 'ArrowDown':
        case 's':
        case 'S':
            e.preventDefault();
            handleDirection({ x: 0, y: 1 });
            break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
            e.preventDefault();
            handleDirection({ x: -1, y: 0 });
            break;
        case 'ArrowRight':
        case 'd':
        case 'D':
            e.preventDefault();
            handleDirection({ x: 1, y: 0 });
            break;
        case ' ':
            e.preventDefault();
            if (gameState === 'start') startGame();
            else if (gameState === 'gameover') startGame();
            break;
    }
});

// D-Pad touch controls
document.querySelectorAll('.dpad-btn[data-dir]').forEach(btn => {
    btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const dir = btn.getAttribute('data-dir');
        switch (dir) {
            case 'up': handleDirection({ x: 0, y: -1 }); break;
            case 'down': handleDirection({ x: 0, y: 1 }); break;
            case 'left': handleDirection({ x: -1, y: 0 }); break;
            case 'right': handleDirection({ x: 1, y: 0 }); break;
        }
    });

    btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const dir = btn.getAttribute('data-dir');
        switch (dir) {
            case 'up': handleDirection({ x: 0, y: -1 }); break;
            case 'down': handleDirection({ x: 0, y: 1 }); break;
            case 'left': handleDirection({ x: -1, y: 0 }); break;
            case 'right': handleDirection({ x: 1, y: 0 }); break;
        }
    });
});

// Swipe controls for mobile
let touchStartX = 0;
let touchStartY = 0;

canvas.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchend', (e) => {
    if (gameState !== 'playing') return;

    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;

    const dx = touchEndX - touchStartX;
    const dy = touchEndY - touchStartY;

    const minSwipe = 30;

    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > minSwipe) {
        handleDirection(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
    } else if (Math.abs(dy) > minSwipe) {
        handleDirection(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
    }
}, { passive: true });

// Button handlers
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// ==================== RESPONSIVE CANVAS ====================
function resizeCanvas() {
    const container = document.querySelector('.canvas-container');
    const maxWidth = Math.min(window.innerWidth - 40, 600);
    const maxHeight = Math.min(window.innerHeight - 200, 600);
    const size = Math.min(maxWidth, maxHeight);

    canvas.width = size;
    canvas.height = size;
    CONFIG.cellSize = Math.floor(size / CONFIG.gridSize);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ==================== BACKGROUND PARTICLES ====================
function createBackgroundParticles() {
    const container = document.getElementById('particles');
    for (let i = 0; i < 30; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.style.left = Math.random() * 100 + 'vw';
        particle.style.top = Math.random() * 100 + 'vh';
        particle.style.animationDelay = Math.random() * 8 + 's';
        particle.style.animationDuration = (6 + Math.random() * 4) + 's';
        container.appendChild(particle);
    }
}

// ==================== INITIALIZATION ====================
loadHighScore();
createBackgroundParticles();
animationFrame = requestAnimationFrame(gameLoopFn);

// Initial render
render();