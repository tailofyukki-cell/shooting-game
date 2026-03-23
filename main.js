// ===== 射的ゲーム メインスクリプト =====
'use strict';

// ===== 定数 =====
const TOTAL_BULLETS = 10;
const HUD_HEIGHT = 50;

// 景品定義
const PRIZE_TYPES = [
  {
    id: 'doll',
    label: 'お人形',
    emoji: '🎎',
    points: 10,
    size: 52,
    color: '#ff9eb5',
    borderColor: '#e75480',
  },
  {
    id: 'bear',
    label: 'ぬいぐるみ',
    emoji: '🧸',
    points: 20,
    size: 42,
    color: '#c8956c',
    borderColor: '#8b5e3c',
  },
  {
    id: 'gift',
    label: 'プレゼント',
    emoji: '🎁',
    points: 30,
    size: 34,
    color: '#ff6b6b',
    borderColor: '#cc0000',
  },
  {
    id: 'star',
    label: '星',
    emoji: '⭐',
    points: 50,
    size: 24,
    color: '#ffd700',
    borderColor: '#ff8c00',
  },
];

// ===== ゲーム状態 =====
let gameState = {
  screen: 'title', // 'title' | 'game' | 'result'
  score: 0,
  bulletsLeft: TOTAL_BULLETS,
  prizes: [],
  particles: [],
  bullets: [],
  mouseX: 0,
  mouseY: 0,
  animFrameId: null,
  audioCtx: null,
  userInteracted: false,
};

// ===== DOM要素 =====
const screens = {
  title: document.getElementById('title-screen'),
  game: document.getElementById('game-screen'),
  result: document.getElementById('result-screen'),
};
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const scoreDisplay = document.getElementById('score-display');
const bulletsDisplay = document.getElementById('bullets-display');
const finalScoreEl = document.getElementById('final-score');
const resultCommentEl = document.getElementById('result-comment');
const resultEmojiEl = document.getElementById('result-emoji');
const scorePopupEl = document.getElementById('score-popup');
const confettiContainer = document.getElementById('confetti-container');

// ===== 画面切り替え =====
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
  gameState.screen = name;
}

// ===== Canvas サイズ調整 =====
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight - HUD_HEIGHT;
  canvas.style.marginTop = HUD_HEIGHT + 'px';
}

// ===== 景品初期配置 =====
function createPrizes() {
  const prizes = [];
  const canvasW = canvas.width;
  const canvasH = canvas.height;

  // 棚の段数と各段の景品配置
  const shelves = [
    { y: canvasH * 0.30, prizes: ['star', 'star', 'gift', 'star', 'star', 'gift', 'star'] },
    { y: canvasH * 0.52, prizes: ['gift', 'bear', 'gift', 'bear', 'gift', 'bear', 'gift'] },
    { y: canvasH * 0.72, prizes: ['bear', 'doll', 'bear', 'doll', 'bear', 'doll', 'bear'] },
  ];

  shelves.forEach((shelf, shelfIdx) => {
    const count = shelf.prizes.length;
    const spacing = canvasW / (count + 1);

    shelf.prizes.forEach((typeId, i) => {
      const type = PRIZE_TYPES.find(p => p.id === typeId);
      const x = spacing * (i + 1);
      const y = shelf.y;

      prizes.push({
        id: `prize-${shelfIdx}-${i}`,
        type: type,
        x: x,
        y: y,
        baseY: y,
        size: type.size,
        points: type.points,
        alive: true,
        hit: false,
        // アニメーション用
        fallVY: 0,
        fallAngle: 0,
        fallAngularV: 0,
        alpha: 1,
        shakeTimer: 0,
        shakeX: 0,
        // ホバー演出
        hovered: false,
        scaleAnim: 1,
      });
    });
  });

  return prizes;
}

// ===== 弾丸パーティクル =====
function createBullet(x, y) {
  return {
    x: x,
    y: canvas.height + HUD_HEIGHT,
    targetX: x,
    targetY: y,
    progress: 0,
    speed: 0.12,
    alive: true,
  };
}

// ===== ヒットパーティクル =====
function createHitParticles(x, y, color) {
  const particles = [];
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * 2 * i) / 16;
    const speed = 2 + Math.random() * 4;
    particles.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4 + Math.random() * 6,
      color: color,
      alpha: 1,
      life: 1,
      decay: 0.03 + Math.random() * 0.03,
    });
  }
  // キラキラ（星形）
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    particles.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      size: 8 + Math.random() * 8,
      color: '#ffd700',
      alpha: 1,
      life: 1,
      decay: 0.025,
      isStar: true,
    });
  }
  return particles;
}

// ===== 音声生成（Web Audio API） =====
function initAudio() {
  if (!gameState.audioCtx) {
    try {
      gameState.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn('AudioContext not supported');
    }
  }
}

function playSound(type) {
  if (!gameState.audioCtx) return;
  const ctx = gameState.audioCtx;

  if (type === 'shoot') {
    // 発射音
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'square';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  } else if (type === 'hit') {
    // 命中音
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.05);
    osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  } else if (type === 'miss') {
    // 外れ音
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  } else if (type === 'fanfare') {
    // ファンファーレ
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      const t = ctx.currentTime + i * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.3, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}

// ===== スコアポップアップ表示 =====
let popupTimeout = null;
function showScorePopup(x, y, points) {
  if (popupTimeout) clearTimeout(popupTimeout);
  scorePopupEl.textContent = '+' + points;
  scorePopupEl.classList.remove('hidden');
  // ポップアップ位置（HUD分オフセット）
  const px = Math.min(Math.max(x - 30, 0), window.innerWidth - 80);
  const py = Math.min(Math.max(y + HUD_HEIGHT - 40, HUD_HEIGHT), window.innerHeight - 100);
  scorePopupEl.style.left = px + 'px';
  scorePopupEl.style.top = py + 'px';
  scorePopupEl.style.animation = 'none';
  void scorePopupEl.offsetWidth; // reflow
  scorePopupEl.style.animation = 'popup-float 1s ease-out forwards';
  popupTimeout = setTimeout(() => {
    scorePopupEl.classList.add('hidden');
  }, 1000);
}

// ===== HUD更新 =====
function updateHUD() {
  scoreDisplay.textContent = gameState.score;
  bulletsDisplay.textContent = gameState.bulletsLeft;

  // スコア変化アニメーション
  scoreDisplay.classList.remove('bump');
  void scoreDisplay.offsetWidth;
  scoreDisplay.classList.add('bump');
  setTimeout(() => scoreDisplay.classList.remove('bump'), 150);
}

// ===== 背景描画 =====
function drawBackground() {
  const w = canvas.width;
  const h = canvas.height;

  // 夜空グラデーション
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  skyGrad.addColorStop(0, '#0d0020');
  skyGrad.addColorStop(0.5, '#1a0a2e');
  skyGrad.addColorStop(1, '#2d1b00');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // 星
  drawStars(w, h);

  // 屋台の屋根
  drawBoothRoof(w, h);

  // 地面
  const groundGrad = ctx.createLinearGradient(0, h * 0.85, 0, h);
  groundGrad.addColorStop(0, '#3d2000');
  groundGrad.addColorStop(1, '#1a0d00');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, h * 0.85, w, h * 0.15);

  // 地面の木目
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const y = h * 0.85 + (h * 0.15 / 8) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

// 星描画（固定シード的に配置）
const starPositions = [];
function initStars(w, h) {
  starPositions.length = 0;
  for (let i = 0; i < 60; i++) {
    starPositions.push({
      x: Math.random() * w,
      y: Math.random() * h * 0.5,
      r: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.5 + 0.5,
    });
  }
}

function drawStars(w, h) {
  starPositions.forEach(s => {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${s.alpha})`;
    ctx.fill();
  });
}

// 屋台の屋根
function drawBoothRoof(w, h) {
  const roofH = h * 0.12;
  const roofY = h * 0.05;

  // 屋根本体（赤と白の縞模様）
  const stripeCount = 12;
  const stripeW = w / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#cc0000' : '#fff5e6';
    ctx.beginPath();
    ctx.moveTo(stripeW * i, roofY);
    ctx.lineTo(stripeW * (i + 1), roofY);
    ctx.lineTo(stripeW * (i + 1) + stripeW * 0.3, roofY + roofH);
    ctx.lineTo(stripeW * i + stripeW * 0.3, roofY + roofH);
    ctx.closePath();
    ctx.fill();
  }

  // 屋根の縁取り
  ctx.strokeStyle = '#8b0000';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, roofY);
  ctx.lineTo(w, roofY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, roofY + roofH);
  ctx.lineTo(w, roofY + roofH);
  ctx.stroke();

  // 提灯
  const lanternCount = 6;
  const lanternSpacing = w / (lanternCount + 1);
  for (let i = 0; i < lanternCount; i++) {
    const lx = lanternSpacing * (i + 1);
    const ly = roofY + roofH + 15;
    drawLantern(lx, ly, 18, 28);
  }
}

function drawLantern(x, y, rw, rh) {
  // 提灯本体
  const grad = ctx.createRadialGradient(x, y, 2, x, y, rw);
  grad.addColorStop(0, '#ffcc00');
  grad.addColorStop(0.5, '#ff6600');
  grad.addColorStop(1, '#cc3300');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
  ctx.fill();

  // 提灯の輪郭
  ctx.strokeStyle = '#8b0000';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 提灯の横線
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    const lineY = y + (rh / 3) * i;
    const lineW = rw * Math.sqrt(1 - Math.pow(i / 3, 2));
    ctx.beginPath();
    ctx.moveTo(x - lineW, lineY);
    ctx.lineTo(x + lineW, lineY);
    ctx.stroke();
  }

  // 上下の金具
  ctx.fillStyle = '#ffd700';
  ctx.beginPath();
  ctx.ellipse(x, y - rh, rw * 0.4, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y + rh, rw * 0.4, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 紐
  ctx.strokeStyle = '#8b0000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - rh - 4);
  ctx.lineTo(x, y - rh - 20);
  ctx.stroke();
}

// ===== 棚描画 =====
function drawShelves() {
  const w = canvas.width;
  const h = canvas.height;
  const shelfYs = [h * 0.30, h * 0.52, h * 0.72];
  const shelfThickness = 14;
  const shelfPadding = 20;

  shelfYs.forEach(sy => {
    // 棚板
    const woodGrad = ctx.createLinearGradient(0, sy + 10, 0, sy + shelfThickness + 10);
    woodGrad.addColorStop(0, '#c49a6c');
    woodGrad.addColorStop(0.5, '#8b5e3c');
    woodGrad.addColorStop(1, '#5c3d1e');
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(shelfPadding, sy + 10, w - shelfPadding * 2, shelfThickness, 4);
    ctx.fill();

    // 棚の影
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(shelfPadding + 4, sy + 10 + shelfThickness, w - shelfPadding * 2 - 4, 6, 2);
    ctx.fill();

    // 棚の木目
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const wx = shelfPadding + (w - shelfPadding * 2) / 5 * i + 20;
      ctx.beginPath();
      ctx.moveTo(wx, sy + 10);
      ctx.lineTo(wx + 30, sy + 10 + shelfThickness);
      ctx.stroke();
    }

    // 棚の支柱（左右）
    const pillarGrad = ctx.createLinearGradient(0, 0, 8, 0);
    pillarGrad.addColorStop(0, '#c49a6c');
    pillarGrad.addColorStop(1, '#5c3d1e');
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(shelfPadding, sy - 30, 12, 55);
    ctx.fillRect(w - shelfPadding - 12, sy - 30, 12, 55);
  });
}

// ===== 景品描画 =====
function drawPrize(prize) {
  if (!prize.alive && prize.alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = prize.alpha;

  const px = prize.x + prize.shakeX;
  const py = prize.y;
  const size = prize.size * prize.scaleAnim;

  // 落下中の回転
  if (prize.hit) {
    ctx.translate(px, py);
    ctx.rotate(prize.fallAngle);
    ctx.translate(-px, -py);
  }

  // 景品の背景円
  const bgGrad = ctx.createRadialGradient(px, py - size * 0.1, size * 0.1, px, py, size * 0.6);
  bgGrad.addColorStop(0, prize.type.color);
  bgGrad.addColorStop(1, prize.type.borderColor);
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(px, py, size * 0.55, 0, Math.PI * 2);
  ctx.fill();

  // 光沢
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(px - size * 0.15, py - size * 0.2, size * 0.2, size * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // 枠線
  ctx.strokeStyle = prize.type.borderColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, size * 0.55, 0, Math.PI * 2);
  ctx.stroke();

  // 絵文字
  const emojiSize = Math.round(size * 0.95);
  ctx.font = `${emojiSize}px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 絵文字の影
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;
  ctx.fillText(prize.type.emoji, px, py + 2);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // 点数ラベル（ホバー時）
  if (prize.hovered && prize.alive) {
    ctx.font = `bold ${Math.max(10, size * 0.35)}px sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeText(`${prize.points}pt`, px, py - size * 0.6);
    ctx.fillText(`${prize.points}pt`, px, py - size * 0.6);
  }

  ctx.restore();
}

// ===== 弾丸描画 =====
function drawBullets() {
  gameState.bullets.forEach(bullet => {
    if (!bullet.alive) return;
    const x = bullet.x + (bullet.targetX - bullet.x) * bullet.progress;
    const y = bullet.y + (bullet.targetY - bullet.y) * bullet.progress;

    // 弾の軌跡
    ctx.save();
    const trailLen = 20;
    const prevX = x - (bullet.targetX - bullet.x) * 0.05;
    const prevY = y - (bullet.targetY - bullet.y) * 0.05;
    const trailGrad = ctx.createLinearGradient(prevX, prevY, x, y);
    trailGrad.addColorStop(0, 'rgba(255,200,0,0)');
    trailGrad.addColorStop(1, 'rgba(255,200,0,0.8)');
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(prevX, prevY);
    ctx.lineTo(x, y);
    ctx.stroke();

    // 弾本体
    const bulletGrad = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
    bulletGrad.addColorStop(0, '#fff');
    bulletGrad.addColorStop(0.4, '#ffd700');
    bulletGrad.addColorStop(1, '#ff8c00');
    ctx.fillStyle = bulletGrad;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

// ===== パーティクル描画 =====
function drawParticles() {
  gameState.particles.forEach(p => {
    if (p.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = p.alpha;

    if (p.isStar) {
      // 星形
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      drawStar(ctx, p.x, p.y, 5, p.size / 2, p.size / 4);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerR);
  ctx.closePath();
  ctx.fill();
}

// ===== 照準描画 =====
function drawCrosshair(x, y) {
  const r = 20;
  const gap = 6;

  ctx.save();
  ctx.strokeStyle = 'rgba(255,50,50,0.9)';
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(255,0,0,0.5)';
  ctx.shadowBlur = 8;

  // 外円
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  // 十字線
  ctx.beginPath();
  ctx.moveTo(x - r - 8, y);
  ctx.lineTo(x - gap, y);
  ctx.moveTo(x + gap, y);
  ctx.lineTo(x + r + 8, y);
  ctx.moveTo(x, y - r - 8);
  ctx.lineTo(x, y - gap);
  ctx.moveTo(x, y + gap);
  ctx.lineTo(x, y + r + 8);
  ctx.stroke();

  // 中心点
  ctx.fillStyle = 'rgba(255,50,50,0.9)';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ===== ゲームロジック更新 =====
function update() {
  const prizes = gameState.prizes;
  const particles = gameState.particles;
  const bullets = gameState.bullets;

  // 弾丸更新
  bullets.forEach(bullet => {
    if (!bullet.alive) return;
    bullet.progress += bullet.speed;
    if (bullet.progress >= 1) {
      bullet.alive = false;
    }
  });

  // 景品更新
  prizes.forEach(prize => {
    if (!prize.alive) {
      // フェードアウト
      prize.alpha -= 0.04;
      if (prize.alpha < 0) prize.alpha = 0;
      // 落下
      prize.fallVY += 0.5;
      prize.y += prize.fallVY;
      prize.fallAngle += prize.fallAngularV;
      return;
    }

    // シェイクアニメーション
    if (prize.shakeTimer > 0) {
      prize.shakeTimer--;
      prize.shakeX = (Math.random() - 0.5) * 8;
    } else {
      prize.shakeX = 0;
    }

    // スケールアニメーション（ホバー）
    if (prize.hovered) {
      prize.scaleAnim += (1.1 - prize.scaleAnim) * 0.15;
    } else {
      prize.scaleAnim += (1.0 - prize.scaleAnim) * 0.15;
    }
  });

  // パーティクル更新
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.15; // 重力
    p.life -= p.decay;
    p.alpha = Math.max(0, p.life);
    p.size *= 0.97;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  // ホバー判定
  const mx = gameState.mouseX;
  const my = gameState.mouseY;
  prizes.forEach(prize => {
    if (!prize.alive) return;
    const dist = Math.hypot(mx - prize.x, my - prize.y);
    prize.hovered = dist < prize.size * 0.6;
  });

  // 弾丸の命中判定
  bullets.forEach(bullet => {
    if (!bullet.alive) return;
    const bx = bullet.x + (bullet.targetX - bullet.x) * bullet.progress;
    const by = bullet.y + (bullet.targetY - bullet.y) * bullet.progress;

    for (const prize of prizes) {
      if (!prize.alive) continue;
      const dist = Math.hypot(bx - prize.x, by - prize.y);
      if (dist < prize.size * 0.6) {
        // 命中！
        hitPrize(prize, bx, by);
        bullet.alive = false;
        break;
      }
    }
  });
}

// ===== 命中処理 =====
function hitPrize(prize, bx, by) {
  prize.alive = false;
  prize.hit = true;
  prize.fallVY = -3 + Math.random() * 2;
  prize.fallAngularV = (Math.random() - 0.5) * 0.3;

  // スコア加算
  gameState.score += prize.points;
  updateHUD();

  // パーティクル生成
  const newParticles = createHitParticles(prize.x, prize.y, prize.type.color);
  gameState.particles.push(...newParticles);

  // スコアポップアップ
  showScorePopup(prize.x, prize.y, prize.points);

  // 音
  playSound('hit');
}

// ===== メインループ =====
function gameLoop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawBackground();
  drawShelves();

  // 景品（死んだものも描画してフェードアウト）
  gameState.prizes.forEach(p => drawPrize(p));

  drawParticles();
  drawBullets();

  if (gameState.screen === 'game') {
    drawCrosshair(gameState.mouseX, gameState.mouseY);
  }

  update();

  gameState.animFrameId = requestAnimationFrame(gameLoop);
}

// ===== 発射処理 =====
function shoot(clientX, clientY) {
  if (gameState.bulletsLeft <= 0) return;
  if (gameState.screen !== 'game') return;

  // ユーザー操作後に音声初期化
  if (!gameState.userInteracted) {
    gameState.userInteracted = true;
    initAudio();
  }

  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;

  // 弾丸生成
  const bullet = createBullet(x, y);
  gameState.bullets.push(bullet);

  gameState.bulletsLeft--;
  updateHUD();
  playSound('shoot');

  // 命中チェック（クリック地点で即判定も追加）
  let hit = false;
  for (const prize of gameState.prizes) {
    if (!prize.alive) continue;
    const dist = Math.hypot(x - prize.x, y - prize.y);
    if (dist < prize.size * 0.6) {
      hit = true;
      break;
    }
  }
  if (!hit) {
    setTimeout(() => playSound('miss'), 100);
  }

  // 残り弾数が0になったらゲーム終了
  if (gameState.bulletsLeft <= 0) {
    setTimeout(() => endGame(), 1200);
  }
}

// ===== ゲーム終了 =====
function endGame() {
  if (gameState.animFrameId) {
    cancelAnimationFrame(gameState.animFrameId);
    gameState.animFrameId = null;
  }

  finalScoreEl.textContent = gameState.score;

  // 評価コメント
  const score = gameState.score;
  let comment, emoji;
  if (score >= 300) {
    comment = '🎊 完璧！全景品コンプリート！射的の達人だ！';
    emoji = '🏆';
    launchConfetti(80);
    setTimeout(() => playSound('fanfare'), 300);
  } else if (score >= 200) {
    comment = '🎉 すごい！かなりの腕前だね！';
    emoji = '🥇';
    launchConfetti(50);
    setTimeout(() => playSound('fanfare'), 300);
  } else if (score >= 100) {
    comment = '😊 なかなか上手！もう一回挑戦してみよう！';
    emoji = '🥈';
    launchConfetti(30);
  } else if (score >= 50) {
    comment = '🙂 惜しい！練習すればもっと上手くなれるよ！';
    emoji = '🥉';
    launchConfetti(10);
  } else if (score > 0) {
    comment = '😅 まだまだこれから！諦めずに挑戦しよう！';
    emoji = '🎯';
  } else {
    comment = '😢 残念…次は頑張ろう！';
    emoji = '😢';
  }

  resultCommentEl.textContent = comment;
  resultEmojiEl.textContent = emoji;

  showScreen('result');
}

// ===== 紙吹雪 =====
function launchConfetti(count) {
  confettiContainer.innerHTML = '';
  const colors = ['#ff6b6b', '#ffd700', '#ff9eb5', '#7ec8e3', '#98fb98', '#dda0dd', '#ff8c00'];

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + 'vw';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = (6 + Math.random() * 10) + 'px';
    piece.style.height = (6 + Math.random() * 10) + 'px';
    piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '0';
    piece.style.animationDuration = (1.5 + Math.random() * 2) + 's';
    piece.style.animationDelay = (Math.random() * 0.5) + 's';
    confettiContainer.appendChild(piece);
  }

  setTimeout(() => {
    confettiContainer.innerHTML = '';
  }, 3500);
}

// ===== ゲーム開始 =====
function startGame() {
  gameState.score = 0;
  gameState.bulletsLeft = TOTAL_BULLETS;
  gameState.particles = [];
  gameState.bullets = [];

  resizeCanvas();
  initStars(canvas.width, canvas.height);
  gameState.prizes = createPrizes();

  updateHUD();
  showScreen('game');

  if (gameState.animFrameId) {
    cancelAnimationFrame(gameState.animFrameId);
  }
  gameLoop();
}

// ===== イベントリスナー =====
document.getElementById('start-btn').addEventListener('click', () => {
  initAudio();
  gameState.userInteracted = true;
  startGame();
});

document.getElementById('retry-btn').addEventListener('click', () => {
  confettiContainer.innerHTML = '';
  startGame();
});

document.getElementById('title-btn').addEventListener('click', () => {
  confettiContainer.innerHTML = '';
  if (gameState.animFrameId) {
    cancelAnimationFrame(gameState.animFrameId);
    gameState.animFrameId = null;
  }
  showScreen('title');
});

// マウス移動
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  gameState.mouseX = e.clientX - rect.left;
  gameState.mouseY = e.clientY - rect.top;
});

// クリック（発射）
canvas.addEventListener('click', (e) => {
  shoot(e.clientX, e.clientY);
});

// タッチ対応
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  gameState.mouseX = touch.clientX - rect.left;
  gameState.mouseY = touch.clientY - rect.top;
  shoot(touch.clientX, touch.clientY);
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  gameState.mouseX = touch.clientX - rect.left;
  gameState.mouseY = touch.clientY - rect.top;
}, { passive: false });

// リサイズ対応
window.addEventListener('resize', () => {
  if (gameState.screen === 'game') {
    resizeCanvas();
    initStars(canvas.width, canvas.height);
    gameState.prizes = createPrizes();
  }
});

// ===== 初期化 =====
showScreen('title');
