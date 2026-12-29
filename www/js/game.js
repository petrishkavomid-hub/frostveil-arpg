const CURRENT_VERSION = "1.0.0";
const VERSION_URL = "https://githubusercontent.com";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let width = (canvas.width = window.innerWidth);
let height = (canvas.height = window.innerHeight);

window.addEventListener("resize", () => {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
});

// Проверка автообновления при запуске
async function checkForUpdates() {
  try {
    const res = await fetch(VERSION_URL + "?t=" + Date.now());
    if (!res.ok) return;
    const data = await res.json();
    if (data.version && data.version !== CURRENT_VERSION) {
      document.getElementById("update-title").textContent = `Версия ${data.version}`;
      document.getElementById("update-notes").textContent = data.notes || "Доступно новое обновление!";
      document.getElementById("btn-download-update").href = data.url;
      document.getElementById("update-modal").classList.add("active");
    }
  } catch (e) {
    // Нет сети — играем оффлайн без проблем
  }
}
checkForUpdates();

document.getElementById("btn-skip-update").onclick = () => {
  document.getElementById("update-modal").classList.remove("active");
};

// Состояние игры
let gameState = "MENU"; // MENU, PLAYING, PAUSED, DEAD
let shakeTime = 0;
let shakePower = 0;

function addShake(power, time = 10) {
  shakePower = Math.max(shakePower, power);
  shakeTime = Math.max(shakeTime, time);
}

// Игрок
const player = {
  x: 0,
  y: 0,
  tx: 0,
  ty: 0,
  radius: 16,
  speed: 3.6,
  hp: 120,
  maxHp: 120,
  mp: 100,
  maxMp: 100,
  lvl: 1,
  xp: 0,
  nextXp: 60,
  gold: 0,
  potions: 3,
  baseAtk: 14,
  critChance: 0.1,
  attackCooldown: 0,
  swingAnim: 0,
  invuln: 0,
  targetEnemy: null,
  equip: {
    weapon: { name: "Ржавый клинок", stat: 14, rarity: "common" },
    armor: { name: "Кожаный плащ", stat: 20, rarity: "common" },
    ring: { name: "Осколок льда", stat: 10, rarity: "common" }
  }
};

function recalcStats() {
  player.maxHp = 100 + (player.lvl - 1) * 20 + player.equip.armor.stat;
  player.baseAtk = 10 + (player.lvl - 1) * 4 + player.equip.weapon.stat;
  player.critChance = Math.min(0.75, (player.equip.ring.stat || 10) / 100);
  document.getElementById("total-stats-text").textContent =
    `Урон: ${player.baseAtk} | Крит: ${Math.round(player.critChance * 100)}% | Макс HP: ${player.maxHp}`;
}

// Списки сущностей
let enemies = [];
let particles = [];
let floatingTexts = [];
let lootDrops = [];
let lightnings = [];
let wave = 1;
let waveClearTimer = 0;

// Снег и декор арены
const snow = Array.from({ length: 70 }, () => ({
  x: Math.random() * 2000 - 1000,
  y: Math.random() * 2000 - 1000,
  r: Math.random() * 2 + 0.8,
  vx: (Math.random() - 0.5) * 0.6,
  vy: Math.random() * 0.9 + 0.4
}));

const pillars = Array.from({ length: 14 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 14;
  const dist = 340 + (i % 2) * 180;
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, r: 22 };
});

// Спавн волны врагов
function spawnWave(num) {
  enemies = [];
  const isBossWave = num % 5 === 0;
  const count = isBossWave ? 4 : Math.min(18, 4 + num * 2);

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 260 + Math.random() * 160;
    const isBoss = isBossWave && i === 0;

    enemies.push({
      x: player.x + Math.cos(angle) * dist,
      y: player.y + Math.sin(angle) * dist,
      radius: isBoss ? 30 : 15,
      hp: isBoss ? 220 + num * 55 : 28 + num * 12,
      maxHp: isBoss ? 220 + num * 55 : 28 + num * 12,
      speed: isBoss ? 1.35 : 1.7 + Math.min(1.2, num * 0.05),
      dmg: isBoss ? 18 + num * 3 : 6 + Math.floor(num * 1.5),
      atkCd: 0,
      freezeTimer: 0,
      hitFlash: 0,
      isBoss,
      name: isBoss ? "ЛЕДЯНОЙ ЛИЧ" : "Скелет-страж"
    });
  }

  addFloatingText(player.x, player.y - 50, isBossWave ? `ЭТАЖ ${num}: БОСС!` : `ЭТАЖ ${num}`, "#38bdf8", 18);
}

function addFloatingText(x, y, text, color = "#fff", size = 14) {
  floatingTexts.push({ x, y, text, color, size, life: 45, vy: -1.1 });
}

function spawnParticles(x, y, color, count = 10, speed = 3.5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed + 0.5;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 25 + Math.random() * 15,
      maxLife: 40,
      color,
      size: Math.random() * 3 + 1.5
    });
  }
}

// Генерация лута
const RARITIES = [
  { id: "common", name: "Обычный", color: "#cbd5e1", mult: 1.0, weight: 55 },
  { id: "rare", name: "Редкий", color: "#38bdf8", mult: 1.45, weight: 28 },
  { id: "epic", name: "Эпический", color: "#c084fc", mult: 2.0, weight: 12 },
  { id: "legendary", name: "Легендарный", color: "#fbbf24", mult: 2.8, weight: 5 }
];

function rollLoot(x, y, isBoss) {
  lootDrops.push({ x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20, type: "gold", amount: (isBoss ? 50 : 8) + wave * 3 });

  if (Math.random() < (isBoss ? 1.0 : 0.35)) {
    let rRoll = Math.random() * 100 - (isBoss ? 25 : 0);
    let rarity = RARITIES[0];
    let acc = 0;
    for (const r of RARITIES) {
      acc += r.weight;
      if (rRoll <= acc) { rarity = r; break; }
    }

    const slots = ["weapon", "armor", "ring"];
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const baseVal = Math.round((8 + wave * 3) * rarity.mult);

    const names = {
      weapon: ["Клинок Инея", "Коса Тени", "Ледяной Потрошитель", "Грань Бездны"],
      armor: ["Доспех Стужи", "Плащ Призрака", "Панцирь Вечной Зимы", "Покров Тени"],
      ring: ["Печать Мороза", "Око Лича", "Руна Хлада", "Сердце Ледника"]
    };
    const itemName = names[slot][Math.floor(Math.random() * names[slot].length)];

    lootDrops.push({
      x, y,
      type: "item",
      slot,
      rarity: rarity.id,
      color: rarity.color,
      item: { name: itemName, stat: baseVal, rarity: rarity.id }
    });
  }
}

// Нанесение урона врагу
function damageEnemy(e, rawDmg, forceCrit = false, color = "#fff") {
  const isCrit = forceCrit || Math.random() < player.critChance;
  const dmg = Math.round(rawDmg * (isCrit ? 1.85 : 1));
  e.hp -= dmg;
  e.hitFlash = 6;

  addFloatingText(
    e.x + (Math.random() - 0.5) * 16,
    e.y - e.radius - 6,
    isCrit ? `${dmg}!` : `${dmg}`,
    isCrit ? "#fbbf24" : color,
    isCrit ? 18 : 13
  );
  spawnParticles(e.x, e.y, isCrit ? "#fbbf24" : "#7dd3fc", isCrit ? 12 : 6, 3);

  if (e.hp <= 0) {
    spawnParticles(e.x, e.y, "#38bdf8", e.isBoss ? 35 : 14, 4.5);
    addShake(e.isBoss ? 10 : 4, 8);
    player.xp += e.isBoss ? 60 : 14;
    if (Math.random() < 0.14) {
      player.potions++;
      addFloatingText(e.x, e.y, "+1 Зелье", "#f43f5e", 13);
    }
    rollLoot(e.x, e.y, e.isBoss);

    if (player.xp >= player.nextXp) {
      player.lvl++;
      player.xp -= player.nextXp;
      player.nextXp = Math.round(player.nextXp * 1.35);
      recalcStats();
      player.hp = player.maxHp;
      player.mp = player.maxMp;
      addFloatingText(player.x, player.y - 40, "НОВЫЙ УРОВЕНЬ!", "#fbbf24", 18);
      spawnParticles(player.x, player.y, "#fbbf24", 28, 5);
    }
  }
}

// Распознавание жестов (рун) пальцем
let gesturePoints = [];
let isPointerDown = false;

function getWorldPos(clientX, clientY) {
  return {
    x: clientX - width / 2 + player.x,
    y: clientY - height / 2 + player.y
  };
}

canvas.addEventListener("pointerdown", (e) => {
  if (gameState !== "PLAYING") return;
  isPointerDown = true;
  gesturePoints = [{ x: e.clientX, y: e.clientY }];
});

canvas.addEventListener("pointermove", (e) => {
  if (!isPointerDown || gameState !== "PLAYING") return;
  gesturePoints.push({ x: e.clientX, y: e.clientY });
});

canvas.addEventListener("pointerup", (e) => {
  if (!isPointerDown || gameState !== "PLAYING") return;
  isPointerDown = false;

  if (gesturePoints.length < 2) {
    handleTap(e.clientX, e.clientY);
    gesturePoints = [];
    return;
  }

  let totalLen = 0;
  for (let i = 1; i < gesturePoints.length; i++) {
    totalLen += Math.hypot(
      gesturePoints[i].x - gesturePoints[i - 1].x,
      gesturePoints[i].y - gesturePoints[i - 1].y
    );
  }

  // Если короткий тап — движение / выбор цели
  if (totalLen < 45) {
    handleTap(e.clientX, e.clientY);
    gesturePoints = [];
    return;
  }

  // Анализ нарисованной руны
  const start = gesturePoints[0];
  const end = gesturePoints[gesturePoints.length - 1];
  const directDist = Math.hypot(end.x - start.x, end.y - start.y);

  // 1. Круг (начало и конец близко при длинной линии) -> Ледяная Нова
  if (directDist < totalLen * 0.42 && totalLen > 120) {
    castFrostNova();
  }
  // 2. Прямая линия (свайп) -> Теневой рывок
  else if (directDist > totalLen * 0.82) {
    castShadowDash(end.x - start.x, end.y - start.y);
  }
  // 3. Ломаная линия (V / Z / молния) -> Цепная молния
  else {
    castChainLightning();
  }

  setTimeout(() => { gesturePoints = []; }, 140);
});

function handleTap(cx, cy) {
  const world = getWorldPos(cx, cy);
  let clickedEnemy = null;
  for (const en of enemies) {
    if (Math.hypot(en.x - world.x, en.y - world.y) <= en.radius + 26) {
      clickedEnemy = en;
      break;
    }
  }
  if (clickedEnemy) {
    player.targetEnemy = clickedEnemy;
  } else {
    player.targetEnemy = null;
    player.tx = world.x;
    player.ty = world.y;
    spawnParticles(world.x, world.y, "#38bdf8", 5, 1.8);
  }
}

// Скилл 1: Теневой рывок (свайп —)
function castShadowDash(dx, dy) {
  if (player.mp < 15) {
    addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13);
    return;
  }
  player.mp -= 15;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const dashDist = 155;

  const oldX = player.x;
  const oldY = player.y;
  player.x += nx * dashDist;
  player.y += ny * dashDist;
  player.tx = player.x;
  player.ty = player.y;
  player.invuln = 25;

  spawnParticles(oldX, oldY, "#38bdf8", 14, 3);
  spawnParticles(player.x, player.y, "#c084fc", 16, 3.5);
  addShake(5, 8);

  for (const en of enemies) {
    const midX = (oldX + player.x) / 2;
    const midY = (oldY + player.y) / 2;
    if (Math.hypot(en.x - midX, en.y - midY) < 95) {
      damageEnemy(en, player.baseAtk * 1.6, true, "#c084fc");
    }
  }
}

function castFrostNova() {
  if (player.mp < 30) {
    addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13);
    return;
  }
  player.mp -= 30;
  addShake(8, 12);
  spawnParticles(player.x, player.y, "#38bdf8", 36, 6);

  for (const en of enemies) {
    if (Math.hypot(en.x - player.x, en.y - player.y) < 175) {
      en.freezeTimer = 150;
      damageEnemy(en, player.baseAtk * 2.1, false, "#38bdf8");
    }
  }
}

function castChainLightning() {
  if (player.mp < 25) {
    addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13);
    return;
  }
  if (enemies.length === 0) return;
  player.mp -= 25;
  addShake(7, 10);

  const sorted = [...enemies].sort(
    (a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y)
  );
  const targets = sorted.slice(0, 4);
  let prevX = player.x;
  let prevY = player.y;

  for (const t of targets) {
    lightnings.push({ x1: prevX, y1: prevY, x2: t.x, y2: t.y, life: 14 });
    damageEnemy(t, player.baseAtk * 1.9, true, "#7dd3fc");
    prevX = t.x;
    prevY = t.y;
  }
}

document.getElementById("btn-play").onclick = () => {
  document.getElementById("main-menu").classList.remove("active");
  document.getElementById("hud").classList.remove("hidden");
  startNewRun();
};

document.getElementById("btn-potion").onclick = () => {
  if (player.potions > 0 && player.hp < player.maxHp && gameState === "PLAYING") {
    player.potions--;
    const heal = Math.round(player.maxHp * 0.45);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    addFloatingText(player.x, player.y - 30, `+${heal} HP`, "#4ade80", 16);
    spawnParticles(player.x, player.y, "#4ade80", 15, 3);
  }
};

document.getElementById("btn-bag").onclick = () => {
  if (gameState !== "PLAYING") return;
  gameState = "PAUSED";
  document.getElementById("bag-modal").classList.add("active");
};

document.getElementById("btn-close-bag").onclick = () => {
  document.getElementById("bag-modal").classList.remove("active");
  gameState = "PLAYING";
};

document.getElementById("btn-pause").onclick = () => {
  if (gameState !== "PLAYING") return;
  gameState = "PAUSED";
  document.getElementById("pause-title").textContent = "ПАУЗА";
  document.getElementById("pause-desc").textContent = "Отдохни перед новой волной нежити";
  document.getElementById("btn-resume").textContent = "ПРОДОЛЖИТЬ";
  document.getElementById("pause-modal").classList.add("active");
};

document.getElementById("btn-resume").onclick = () => {
  document.getElementById("pause-modal").classList.remove("active");
  if (gameState === "DEAD") {
    startNewRun();
  } else {
    gameState = "PLAYING";
  }
};

function startNewRun() {
  wave = 1;
  player.x = 0;
  player.y = 0;
  player.tx = 0;
  player.ty = 0;
  recalcStats();
  player.hp = player.maxHp;
  player.mp = player.maxMp;
  player.potions = Math.max(3, player.potions);
  player.targetEnemy = null;
  lootDrops = [];
  gameState = "PLAYING";
  spawnWave(wave);
}

function updateHUD() {
  document.getElementById("hp-bar").style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
  document.getElementById("hp-text").textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  document.getElementById("mp-bar").style.width = `${Math.max(0, (player.mp / player.maxMp) * 100)}%`;
  document.getElementById("mp-text").textContent = `${Math.ceil(player.mp)} / ${player.maxMp}`;
  document.getElementById("lvl-val").textContent = player.lvl;
  document.getElementById("wave-val").textContent = wave;
  document.getElementById("gold-val").textContent = player.gold;
  document.getElementById("potions-count").textContent = player.potions;
}

function update() {
  if (gameState !== "PLAYING") return;

  player.mp = Math.min(player.maxMp, player.mp + 0.14);
  if (player.invuln > 0) player.invuln--;
  if (player.attackCooldown > 0) player.attackCooldown--;
  if (player.swingAnim > 0) player.swingAnim--;

  if (player.targetEnemy && player.targetEnemy.hp <= 0) {
    player.targetEnemy = null;
  }

  let destX = player.tx;
  let destY = player.ty;
  let stopDist = 6;

  if (player.targetEnemy) {
    destX = player.targetEnemy.x;
    destY = player.targetEnemy.y;
    stopDist = player.radius + player.targetEnemy.radius + 24;
  }

  const dx = destX - player.x;
  const dy = destY - player.y;
  const dist = Math.hypot(dx, dy);

  if (dist > stopDist) {
    player.x += (dx / dist) * player.speed;
    player.y += (dy / dist) * player.speed;
  } else if (player.targetEnemy && player.attackCooldown <= 0) {
    player.attackCooldown = 26;
    player.swingAnim = 10;
    damageEnemy(player.targetEnemy, player.baseAtk);
  }

  if (!player.targetEnemy && player.attackCooldown <= 0) {
    for (const en of enemies) {
      if (Math.hypot(en.x - player.x, en.y - player.y) <= player.radius + en.radius + 28) {
        player.targetEnemy = en;
        break;
      }
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i];
    if (en.hp <= 0) {
      enemies.splice(i, 1);
      continue;
    }
    if (en.hitFlash > 0) en.hitFlash--;
    if (en.freezeTimer > 0) {
      en.freezeTimer--;
      continue;
    }

    const edx = player.x - en.x;
    const edy = player.y - en.y;
    const edist = Math.hypot(edx, edy) || 1;

    if (edist > player.radius + en.radius + 10) {
      en.x += (edx / edist) * en.speed;
      en.y += (edy / edist) * en.speed;
    } else {
      if (en.atkCd <= 0 && player.invuln <= 0) {
        en.atkCd = 55;
        player.hp -= en.dmg;
        addShake(5, 8);
        addFloatingText(player.x, player.y - 24, `-${en.dmg}`, "#f43f5e", 14);
        if (player.hp <= 0) {
          player.hp = 0;
          gameState = "DEAD";
          document.getElementById("pause-title").textContent = "ТЫ ПАЛ В БОЮ";
          document.getElementById("pause-desc").textContent = `Достигнут этаж ${wave} • Золото и экипировка сохранены!`;
          document.getElementById("btn-resume").textContent = "ВОЗРОДИТЬСЯ";
          document.getElementById("pause-modal").classList.add("active");
        }
      }
    }
    if (en.atkCd > 0) en.atkCd--;
  }

  for (let i = lootDrops.length - 1; i >= 0; i--) {
    const drop = lootDrops[i];
    const d = Math.hypot(drop.x - player.x, drop.y - player.y);
    if (d < 90) {
      drop.x += (player.x - drop.x) * 0.14;
      drop.y += (player.y - drop.y) * 0.14;
    }
    if (d < 24) {
      if (drop.type === "gold") {
        player.gold += drop.amount;
        addFloatingText(player.x, player.y - 20, `+${drop.amount} G`, "#fbbf24", 12);
      } else if (drop.type === "item") {
        const cur = player.equip[drop.slot];
        if (drop.item.stat > cur.stat) {
          player.equip[drop.slot] = drop.item;
          const el = document.getElementById(`eq-${drop.slot}`);
          const suffix = drop.slot === "weapon" ? "ATK" : drop.slot === "armor" ? "HP" : "% CRIT";
          el.textContent = `${drop.item.name} (+${drop.item.stat} ${suffix})`;
          el.className = `item-name rarity-${drop.item.rarity}`;
          recalcStats();
          addFloatingText(player.x, player.y - 36, `НОВОЕ: ${drop.item.name}!`, drop.color, 14);
        } else {
          player.gold += 15;
          addFloatingText(player.x, player.y - 20, `Разобрано (+15 G)`, "#94a3b8", 12);
        }
      }
      lootDrops.splice(i, 1);
    }
  }

  if (enemies.length === 0) {
    waveClearTimer++;
    if (waveClearTimer > 65) {
      waveClearTimer = 0;
      wave++;
      spawnWave(wave);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = lightnings.length - 1; i >= 0; i--) {
    lightnings[i].life--;
    if (lightnings[i].life <= 0) lightnings.splice(i, 1);
  }
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y += ft.vy;
    ft.life--;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  updateHUD();
}

function draw() {
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, width, height);

  ctx.save();

  let sx = 0, sy = 0;
  if (shakeTime > 0) {
    sx = (Math.random() - 0.5) * shakePower;
    sy = (Math.random() - 0.5) * shakePower;
    shakeTime--;
  }

  ctx.translate(width / 2 - player.x + sx, height / 2 - player.y + sy);

  const gridSize = 64;
  const startX = Math.floor((player.x - width / 2) / gridSize) * gridSize;
  const startY = Math.floor((player.y - height / 2) / gridSize) * gridSize;
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.lineWidth = 1;
  for (let x = startX; x < player.x + width / 2 + gridSize; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, player.y - height / 2);
    ctx.lineTo(x, player.y + height / 2);
    ctx.stroke();
  }
  for (let y = startY; y < player.y + height / 2 + gridSize; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(player.x - width / 2, y);
    ctx.lineTo(player.x + width / 2, y);
    ctx.stroke();
  }

  const aura = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, 260);
  aura.addColorStop(0, "rgba(56, 189, 248, 0.14)");
  aura.addColorStop(1, "rgba(4, 7, 13, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 260, 0, Math.PI * 2);
  ctx.fill();

  for (const pil of pillars) {
    ctx.fillStyle = "#0b1424";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pil.x, pil.y, pil.r, 0, Math.PI * 2);
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.fillStyle = player.invuln > 0 ? "#c084fc" : "#0ea5e9";
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (player.swingAnim > 0) {
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 16, -0.8, 0.8);
    ctx.stroke();
  }
  ctx.restore();

  for (const l of lightnings) {
    ctx.strokeStyle = `rgba(125, 211, 252, ${l.life / 14})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo((l.x1 + l.x2) / 2 + (Math.random() - 0.5) * 24, (l.y1 + l.y2) / 2 + (Math.random() - 0.5) * 24);
    ctx.lineTo(l.x2, l.y2);
    ctx.stroke();
  }

  for (const p of particles) {
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const ft of floatingTexts) {
    ctx.font = `bold ${ft.size}px sans-serif`;
    ctx.fillStyle = ft.color;
    ctx.textAlign = "center";
    ctx.fillText(ft.text, ft.x, ft.y);
  }

  ctx.fillStyle = "rgba(224, 242, 254, 0.45)";
  for (const s of snow) {
    s.x += s.vx;
    s.y += s.vy;
    if (s.y > player.y + height) s.y = player.y - height;
    if (s.x > player.x + width) s.x = player.x - width;
    if (s.x < player.x - width) s.x = player.x + width;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (gesturePoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 15;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(gesturePoints[0].x, gesturePoints[0].y);
    for (let i = 1; i < gesturePoints.length; i++) {
      ctx.lineTo(gesturePoints[i].x, gesturePoints[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  requestAnimationFrame(() => {
    update();
    draw();
  });
}

draw();
