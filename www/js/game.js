const CURRENT_VERSION = "1.2.0";
const VERSION_URL = "https://githubusercontent.com";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let width = (canvas.width = window.innerWidth);
let height = (canvas.height = window.innerHeight);

window.addEventListener("resize", () => {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
});

async function checkForUpdates() {
  try {
    const res = await fetch(VERSION_URL + "?t=" + Date.now());
    if (!res.ok) return;
    const data = await res.json();
    if (data.version && data.version !== CURRENT_VERSION) {
      document.getElementById("update-title").textContent = `Версия ${data.version}`;
      document.getElementById("update-notes").textContent = data.notes || "Доступно обновление!";
      document.getElementById("btn-download-update").href = data.url;
      document.getElementById("update-modal").classList.add("active");
    }
  } catch (e) {}
}
checkForUpdates();

document.getElementById("btn-skip-update").onclick = () => {
  document.getElementById("update-modal").classList.remove("active");
};

let gameState = "MENU";
let shakeTime = 0;
let shakePower = 0;
let frameTime = 0;

function addShake(power, time = 10) {
  shakePower = Math.max(shakePower, power);
  shakeTime = Math.max(shakeTime, time);
}

const CLASSES = {
  warrior: { hp: 150, mp: 80, atk: 16, speed: 3.6, range: 46, color: "#0ea5e9" },
  mage: { hp: 100, mp: 140, atk: 18, speed: 3.4, range: 195, color: "#a855f7" },
  hunter: { hp: 120, mp: 100, atk: 14, speed: 4.3, range: 175, color: "#10b981" }
};

let selectedClass = "warrior";
const player = {
  x: 0, y: 0, tx: 0, ty: 0,
  radius: 16, speed: 3.6, range: 46, color: "#0ea5e9",
  hp: 150, maxHp: 150, mp: 80, maxMp: 80,
  lvl: 1, xp: 0, nextXp: 60,
  gold: 0, potions: 3, bestWave: 1,
  bonusAtk: 0, bonusHp: 0,
  baseAtk: 16, critChance: 0.1,
  attackCooldown: 0, swingAnim: 0, invuln: 0,
  isMoving: false, targetEnemy: null,
  equip: {
    weapon: { name: "Ржавый клинок", stat: 14, rarity: "common" },
    armor: { name: "Кожаный плащ", stat: 20, rarity: "common" },
    ring: { name: "Осколок льда", stat: 10, rarity: "common" }
  }
};

function saveGame() {
  localStorage.setItem("frostveil_save", JSON.stringify({
    selectedClass,
    lvl: player.lvl, xp: player.xp, nextXp: player.nextXp,
    gold: player.gold, potions: player.potions, bestWave: player.bestWave,
    bonusAtk: player.bonusAtk, bonusHp: player.bonusHp,
    equip: player.equip
  }));
}

function loadGame() {
  try {
    const raw = localStorage.getItem("frostveil_save");
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.selectedClass) selectedClass = d.selectedClass;
    player.lvl = d.lvl || 1;
    player.xp = d.xp || 0;
    player.nextXp = d.nextXp || 60;
    player.gold = d.gold || 0;
    player.potions = d.potions ?? 3;
    player.bestWave = d.bestWave || 1;
    player.bonusAtk = d.bonusAtk || 0;
    player.bonusHp = d.bonusHp || 0;
    if (d.equip) player.equip = d.equip;
    document.getElementById("best-wave").textContent = player.bestWave;
  } catch (e) {}
}
loadGame();
function recalcStats() {
  const cls = CLASSES[selectedClass] || CLASSES.warrior;
  player.speed = cls.speed;
  player.range = cls.range;
  player.color = cls.color;
  player.maxHp = cls.hp + (player.lvl - 1) * 20 + player.equip.armor.stat + player.bonusHp;
  player.maxMp = cls.mp + (player.lvl - 1) * 10;
  player.baseAtk = cls.atk + (player.lvl - 1) * 4 + player.equip.weapon.stat + player.bonusAtk;
  player.critChance = Math.min(0.75, (player.equip.ring.stat || 10) / 100);

  for (const slot of ["weapon", "armor", "ring"]) {
    const it = player.equip[slot];
    const el = document.getElementById(`eq-${slot}`);
    const suf = slot === "weapon" ? "ATK" : slot === "armor" ? "HP" : "% CRIT";
    el.textContent = `${it.name} (+${it.stat} ${suf})`;
    el.className = `item-name rarity-${it.rarity}`;
  }
  document.getElementById("total-stats-text").textContent =
    `Урон: ${player.baseAtk} | Крит: ${Math.round(player.critChance * 100)}% | Макс HP: ${player.maxHp}`;
}

let enemies = [];
let projectiles = [];
let particles = [];
let floatingTexts = [];
let lootDrops = [];
let lightnings = [];
let props = [];
let wave = 1;
let waveClearTimer = 0;

const allies = [
  { role: "tank", x: -35, y: 20, radius: 13, color: "#38bdf8", cd: 0 },
  { role: "healer", x: 35, y: 20, radius: 12, color: "#4ade80", cd: 0 }
];

const pillars = Array.from({ length: 14 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 14;
  const dist = 340 + (i % 2) * 180;
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
});

function spawnWave(num) {
  enemies = [];
  props = [];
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
      hp: isBoss ? 240 + num * 60 : 30 + num * 12,
      maxHp: isBoss ? 240 + num * 60 : 30 + num * 12,
      speed: isBoss ? 1.35 : 1.7 + Math.min(1.2, num * 0.05),
      dmg: isBoss ? 18 + num * 3 : 6 + Math.floor(num * 1.5),
      atkCd: 0, freezeTimer: 0, hitFlash: 0, isBoss
    });
  }

  // Бочки и сундуки на этаже
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 140 + Math.random() * 260;
    props.push({
      x: player.x + Math.cos(a) * d,
      y: player.y + Math.sin(a) * d,
      type: i === 0 ? "chest" : "barrel",
      hp: 1
    });
  }
  addFloatingText(player.x, player.y - 55, isBossWave ? `ЭТАЖ ${num}: БОСС!` : `ЭТАЖ ${num}`, "#38bdf8", 18);
}

function addFloatingText(x, y, text, color = "#fff", size = 14) {
  floatingTexts.push({ x, y, text, color, size, life: 45, vy: -1.1 });
}

function spawnParticles(x, y, color, count = 10, speed = 3.5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * speed + 0.5;
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 25 + Math.random() * 15, maxLife: 40, color, size: Math.random() * 3 + 1.5
    });
  }
}

const RARITIES = [
  { id: "common", color: "#cbd5e1", mult: 1.0, weight: 52 },
  { id: "rare", color: "#38bdf8", mult: 1.5, weight: 30 },
  { id: "epic", color: "#c084fc", mult: 2.1, weight: 13 },
  { id: "legendary", color: "#fbbf24", mult: 3.0, weight: 5 }
];

function generateItem(bonusLuck = 0) {
  let rRoll = Math.random() * 100 - bonusLuck;
  let rarity = RARITIES[0];
  let acc = 0;
  for (const r of RARITIES) {
    acc += r.weight;
    if (rRoll <= acc) { rarity = r; break; }
  }
  const slots = ["weapon", "armor", "ring"];
  const slot = slots[Math.floor(Math.random() * slots.length)];
  const baseVal = Math.round((9 + wave * 3 + player.lvl * 2) * rarity.mult);
  const names = {
    weapon: ["Клинок Инея", "Коса Тени", "Ледяной Потрошитель", "Грань Бездны"],
    armor: ["Доспех Стужи", "Плащ Призрака", "Панцирь Вечной Зимы", "Покров Тени"],
    ring: ["Печать Мороза", "Око Лича", "Руна Хлада", "Сердце Ледника"]
  };
  return {
    slot, rarity: rarity.id, color: rarity.color,
    item: { name: names[slot][Math.floor(Math.random() * 4)], stat: baseVal, rarity: rarity.id }
  };
}

function rollLoot(x, y, isBoss) {
  lootDrops.push({ x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20, type: "gold", amount: (isBoss ? 60 : 10) + wave * 3 });
  if (Math.random() < (isBoss ? 1.0 : 0.38)) {
    const drop = generateItem(isBoss ? 30 : 0);
    lootDrops.push({ x, y, type: "item", ...drop });
  }
}

function damageEnemy(e, rawDmg, forceCrit = false, color = "#fff") {
  const isCrit = forceCrit || Math.random() < player.critChance;
  const dmg = Math.round(rawDmg * (isCrit ? 1.85 : 1));
  e.hp -= dmg;
  e.hitFlash = 6;
  AudioSys.play("hit");

  addFloatingText(e.x + (Math.random() - 0.5) * 16, e.y - e.radius - 10, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? "#fbbf24" : color, isCrit ? 18 : 13);
  spawnParticles(e.x, e.y, isCrit ? "#fbbf24" : "#7dd3fc", isCrit ? 12 : 6, 3);

  if (e.hp <= 0) {
    spawnParticles(e.x, e.y, "#38bdf8", e.isBoss ? 35 : 14, 4.5);
    addShake(e.isBoss ? 10 : 4, 8);
    player.xp += e.isBoss ? 65 : 15;
    if (Math.random() < 0.15) {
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
      addFloatingText(player.x, player.y - 45, "НОВЫЙ УРОВЕНЬ!", "#fbbf24", 18);
      spawnParticles(player.x, player.y, "#fbbf24", 28, 5);
    }
    saveGame();
  }
}
// Виртуальный джойстик
let joyDX = 0, joyDY = 0, joyActive = false;
const joyZone = document.getElementById("joystick-zone");
const joyStick = document.getElementById("joystick-stick");

joyZone.addEventListener("touchstart", (e) => { e.stopPropagation(); joyActive = true; updateJoy(e.touches[0]); });
joyZone.addEventListener("touchmove", (e) => { e.stopPropagation(); if (joyActive) updateJoy(e.touches[0]); });
joyZone.addEventListener("touchend", (e) => {
  e.stopPropagation();
  joyActive = false; joyDX = 0; joyDY = 0;
  joyStick.style.transform = "translate(0px, 0px)";
});

function updateJoy(touch) {
  const rect = joyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = touch.clientX - cx;
  let dy = touch.clientY - cy;
  const dist = Math.hypot(dx, dy);
  const maxR = 38;
  if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
  joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
  joyDX = dx / maxR;
  joyDY = dy / maxR;
  player.targetEnemy = null;
  player.tx = player.x;
  player.ty = player.y;
}

// Жесты и тапы по экрану
let gesturePoints = [];
let isPointerDown = false;

function getWorldPos(clientX, clientY) {
  return { x: clientX - width / 2 + player.x, y: clientY - height / 2 + player.y };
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

  if (gesturePoints.length < 2) { handleTap(e.clientX, e.clientY); gesturePoints = []; return; }

  let totalLen = 0;
  for (let i = 1; i < gesturePoints.length; i++) {
    totalLen += Math.hypot(gesturePoints[i].x - gesturePoints[i - 1].x, gesturePoints[i].y - gesturePoints[i - 1].y);
  }
  if (totalLen < 45) { handleTap(e.clientX, e.clientY); gesturePoints = []; return; }

  const start = gesturePoints[0], end = gesturePoints[gesturePoints.length - 1];
  const directDist = Math.hypot(end.x - start.x, end.y - start.y);

  if (directDist < totalLen * 0.42 && totalLen > 120) castFrostNova();
  else if (directDist > totalLen * 0.82) castShadowDash(end.x - start.x, end.y - start.y);
  else castChainLightning();

  setTimeout(() => { gesturePoints = []; }, 140);
});

function handleTap(cx, cy) {
  const world = getWorldPos(cx, cy);
  for (const en of enemies) {
    if (Math.hypot(en.x - world.x, en.y - world.y) <= en.radius + 28) {
      player.targetEnemy = en;
      return;
    }
  }
  player.targetEnemy = null;
  player.tx = world.x;
  player.ty = world.y;
  spawnParticles(world.x, world.y, "#38bdf8", 5, 1.8);
}
function castShadowDash(dx, dy) {
  if (player.mp < 15) { addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13); return; }
  player.mp -= 15;
  AudioSys.play("magic");
  const len = Math.hypot(dx, dy) || 1;
  const oldX = player.x, oldY = player.y;
  player.x += (dx / len) * 165;
  player.y += (dy / len) * 165;
  player.tx = player.x; player.ty = player.y;
  player.invuln = 28;
  spawnParticles(oldX, oldY, "#38bdf8", 14, 3);
  spawnParticles(player.x, player.y, "#c084fc", 16, 3.5);
  addShake(5, 8);
  for (const en of enemies) {
    if (Math.hypot(en.x - (oldX + player.x) / 2, en.y - (oldY + player.y) / 2) < 95) {
      damageEnemy(en, player.baseAtk * 1.7, true, "#c084fc");
    }
  }
}

function castFrostNova() {
  if (player.mp < 30) { addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13); return; }
  player.mp -= 30;
  AudioSys.play("magic");
  addShake(8, 12);
  spawnParticles(player.x, player.y, "#38bdf8", 38, 6);
  for (const en of enemies) {
    if (Math.hypot(en.x - player.x, en.y - player.y) < 185) {
      en.freezeTimer = 160;
      damageEnemy(en, player.baseAtk * 2.2, false, "#38bdf8");
    }
  }
}

function castChainLightning() {
  if (player.mp < 25) { addFloatingText(player.x, player.y - 30, "Мало маны!", "#94a3b8", 13); return; }
  if (enemies.length === 0) return;
  player.mp -= 25;
  AudioSys.play("magic");
  addShake(7, 10);
  const targets = [...enemies].sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y)).slice(0, 4);
  let prevX = player.x, prevY = player.y;
  for (const t of targets) {
    lightnings.push({ x1: prevX, y1: prevY, x2: t.x, y2: t.y, life: 14 });
    damageEnemy(t, player.baseAtk * 2.0, true, "#7dd3fc");
    prevX = t.x; prevY = t.y;
  }
}

// Кнопки скиллов справа
document.getElementById("sk-dash").onclick = (e) => {
  e.stopPropagation();
  const dx = joyDX !== 0 || joyDY !== 0 ? joyDX : 1;
  const dy = joyDX !== 0 || joyDY !== 0 ? joyDY : 0;
  castShadowDash(dx, dy);
};
document.getElementById("sk-nova").onclick = (e) => { e.stopPropagation(); castFrostNova(); };
document.getElementById("sk-bolt").onclick = (e) => { e.stopPropagation(); castChainLightning(); };

document.querySelectorAll(".class-btn").forEach(btn => {
  if (btn.dataset.class === selectedClass) btn.classList.add("active");
  else btn.classList.remove("active");
  btn.onclick = () => {
    document.querySelectorAll(".class-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedClass = btn.dataset.class;
    saveGame();
  };
});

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
    AudioSys.play("magic");
    addFloatingText(player.x, player.y - 30, `+${heal} HP`, "#4ade80", 16);
    spawnParticles(player.x, player.y, "#4ade80", 15, 3);
    saveGame();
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

document.getElementById("upg-atk").onclick = () => {
  if (player.gold >= 50) {
    player.gold -= 50;
    player.bonusAtk += 5;
    recalcStats();
    AudioSys.play("coin");
    saveGame();
  }
};

document.getElementById("upg-hp").onclick = () => {
  if (player.gold >= 50) {
    player.gold -= 50;
    player.bonusHp += 25;
    player.hp += 25;
    recalcStats();
    AudioSys.play("coin");
    saveGame();
  }
};

document.getElementById("buy-chest").onclick = () => {
  if (player.gold >= 100) {
    player.gold -= 100;
    const drop = generateItem(35);
    if (drop.item.stat > player.equip[drop.slot].stat) player.equip[drop.slot] = drop.item;
    else player.bonusAtk += 4;
    recalcStats();
    AudioSys.play("coin");
    saveGame();
  }
};

document.getElementById("btn-pause").onclick = () => {
  if (gameState !== "PLAYING") return;
  gameState = "PAUSED";
  document.getElementById("pause-title").textContent = "ПАУЗА";
  document.getElementById("pause-desc").textContent = "Прогресс сохранён";
  document.getElementById("btn-resume").textContent = "ПРОДОЛЖИТЬ";
  document.getElementById("pause-modal").classList.add("active");
};

document.getElementById("btn-resume").onclick = () => {
  document.getElementById("pause-modal").classList.remove("active");
  if (gameState === "DEAD") startNewRun();
  else gameState = "PLAYING";
};

function startNewRun() {
  wave = 1;
  player.x = 0; player.y = 0; player.tx = 0; player.ty = 0;
  allies[0].x = -35; allies[0].y = 20;
  allies[1].x = 35; allies[1].y = 20;
  recalcStats();
  player.hp = player.maxHp;
  player.mp = player.maxMp;
  player.potions = Math.max(3, player.potions);
  player.targetEnemy = null;
  lootDrops = [];
  projectiles = [];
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

  frameTime++;
  player.mp = Math.min(player.maxMp, player.mp + 0.16);
  if (player.invuln > 0) player.invuln--;
  if (player.attackCooldown > 0) player.attackCooldown--;
  if (player.swingAnim > 0) player.swingAnim--;

  if (player.targetEnemy && player.targetEnemy.hp <= 0) player.targetEnemy = null;

  // Движение от джойстика или по тапу
  if (joyActive && (joyDX !== 0 || joyDY !== 0)) {
    player.x += joyDX * player.speed;
    player.y += joyDY * player.speed;
    player.isMoving = true;
  } else {
    let destX = player.targetEnemy ? player.targetEnemy.x : player.tx;
    let destY = player.targetEnemy ? player.targetEnemy.y : player.ty;
    let stopDist = player.targetEnemy ? player.radius + player.targetEnemy.radius + player.range : 6;
    const dist = Math.hypot(destX - player.x, destY - player.y);

    if (dist > stopDist) {
      player.x += ((destX - player.x) / dist) * player.speed;
      player.y += ((destY - player.y) / dist) * player.speed;
      player.isMoving = true;
    } else {
      player.isMoving = false;
    }
  }

  // Атака по цели или ближайшему врагу в радиусе
  if (!player.targetEnemy) {
    for (const en of enemies) {
      if (Math.hypot(en.x - player.x, en.y - player.y) <= player.radius + en.radius + player.range + 20) {
        player.targetEnemy = en;
        break;
      }
    }
  }

  if (player.targetEnemy && player.attackCooldown <= 0) {
    const dToTarget = Math.hypot(player.targetEnemy.x - player.x, player.targetEnemy.y - player.y);
    if (dToTarget <= player.radius + player.targetEnemy.radius + player.range + 15) {
      player.attackCooldown = selectedClass === "hunter" ? 20 : 26;
      player.swingAnim = 10;
      if (selectedClass === "warrior") {
        damageEnemy(player.targetEnemy, player.baseAtk);
      } else {
        const ang = Math.atan2(player.targetEnemy.y - player.y, player.targetEnemy.x - player.x);
        projectiles.push({
          x: player.x, y: player.y,
          vx: Math.cos(ang) * 8.5, vy: Math.sin(ang) * 8.5,
          dmg: player.baseAtk, color: player.color, life: 45
        });
      }
    }
  }

  // Разбивание бочек и сундуков при касании или ударе
  for (let i = props.length - 1; i >= 0; i--) {
    const pr = props[i];
    if (Math.hypot(pr.x - player.x, pr.y - player.y) < 34) {
      AudioSys.play("break");
      spawnParticles(pr.x, pr.y, pr.type === "chest" ? "#fbbf24" : "#92400e", 16, 4);
      if (pr.type === "chest") {
        rollLoot(pr.x, pr.y, true);
        addFloatingText(pr.x, pr.y - 20, "СУНДУК ОТКРЫТ!", "#fbbf24", 15);
      } else {
        lootDrops.push({ x: pr.x, y: pr.y, type: "gold", amount: 6 + wave * 2 });
      }
      props.splice(i, 1);
    }
  }

  // Снаряды
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.x += pr.vx; pr.y += pr.vy; pr.life--;
    let hit = false;
    for (const en of enemies) {
      if (Math.hypot(en.x - pr.x, en.y - pr.y) < en.radius + 8) {
        damageEnemy(en, pr.dmg, false, pr.color);
        hit = true; break;
      }
    }
    if (hit || pr.life <= 0) projectiles.splice(i, 1);
  }
  // Напарники: Танк и Жрица
  for (const al of allies) {
    if (al.cd > 0) al.cd--;
    if (al.role === "tank") {
      const target = enemies[0];
      const tx = target ? target.x : player.x - 36;
      const ty = target ? target.y : player.y + 24;
      const d = Math.hypot(tx - al.x, ty - al.y) || 1;
      if (d > 28) { al.x += ((tx - al.x) / d) * 3.1; al.y += ((ty - al.y) / d) * 3.1; }
      else if (target && al.cd <= 0) {
        al.cd = 40;
        damageEnemy(target, Math.max(5, Math.round(player.baseAtk * 0.45)), false, "#38bdf8");
      }
    } else {
      const tx = player.x + 36, ty = player.y + 24;
      const d = Math.hypot(tx - al.x, ty - al.y) || 1;
      if (d > 14) { al.x += ((tx - al.x) / d) * 3.2; al.y += ((ty - al.y) / d) * 3.2; }
      if (al.cd <= 0 && player.hp < player.maxHp) {
        al.cd = 180;
        const heal = Math.round(player.maxHp * 0.12);
        player.hp = Math.min(player.maxHp, player.hp + heal);
        addFloatingText(player.x, player.y - 28, `+${heal}`, "#4ade80", 13);
        spawnParticles(player.x, player.y, "#4ade80", 8, 2);
      }
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i];
    if (en.hp <= 0) { enemies.splice(i, 1); continue; }
    if (en.hitFlash > 0) en.hitFlash--;
    if (en.freezeTimer > 0) { en.freezeTimer--; continue; }

    const edist = Math.hypot(player.x - en.x, player.y - en.y) || 1;
    if (edist > player.radius + en.radius + 10) {
      en.x += ((player.x - en.x) / edist) * en.speed;
      en.y += ((player.y - en.y) / edist) * en.speed;
    } else if (en.atkCd <= 0 && player.invuln <= 0) {
      en.atkCd = 55;
      player.hp -= en.dmg;
      addShake(5, 8);
      addFloatingText(player.x, player.y - 24, `-${en.dmg}`, "#f43f5e", 14);
      if (player.hp <= 0) {
        player.hp = 0;
        gameState = "DEAD";
        saveGame();
        document.getElementById("pause-title").textContent = "ТЫ ПАЛ В БОЮ";
        document.getElementById("pause-desc").textContent = `Этаж ${wave} • Золото, уровень и шмот сохранены!`;
        document.getElementById("btn-resume").textContent = "ВОЗРОДИТЬСЯ";
        document.getElementById("pause-modal").classList.add("active");
      }
    }
    if (en.atkCd > 0) en.atkCd--;
  }

  for (let i = lootDrops.length - 1; i >= 0; i--) {
    const drop = lootDrops[i];
    const d = Math.hypot(drop.x - player.x, drop.y - player.y);
    if (d < 95) { drop.x += (player.x - drop.x) * 0.14; drop.y += (player.y - drop.y) * 0.14; }
    if (d < 24) {
      AudioSys.play("coin");
      if (drop.type === "gold") {
        player.gold += drop.amount;
        addFloatingText(player.x, player.y - 20, `+${drop.amount} G`, "#fbbf24", 12);
      } else {
        if (drop.item.stat > player.equip[drop.slot].stat) {
          player.equip[drop.slot] = drop.item;
          recalcStats();
          addFloatingText(player.x, player.y - 36, `НОВОЕ: ${drop.item.name}!`, drop.color, 14);
        } else {
          player.gold += 15;
          addFloatingText(player.x, player.y - 20, `Разобрано (+15 G)`, "#94a3b8", 12);
        }
      }
      saveGame();
      lootDrops.splice(i, 1);
    }
  }

  if (enemies.length === 0 && ++waveClearTimer > 65) {
    waveClearTimer = 0;
    wave++;
    if (wave > player.bestWave) {
      player.bestWave = wave;
      document.getElementById("best-wave").textContent = wave;
    }
    saveGame();
    spawnWave(wave);
  }

  particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; return --p.life > 0; });
  lightnings = lightnings.filter(l => --l.life > 0);
  floatingTexts = floatingTexts.filter(f => { f.y += f.vy; return --f.life > 0; });
  updateHUD();
}

function draw() {
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  let sx = shakeTime > 0 ? (Math.random() - 0.5) * shakePower : 0;
  let sy = shakeTime > 0 ? (Math.random() - 0.5) * shakePower : 0;
  if (shakeTime > 0) shakeTime--;
  ctx.translate(width / 2 - player.x + sx, height / 2 - player.y + sy);

  // Каменный пол подземелья
  Sprites.drawFloor(ctx, player, width, height);

  // Колонны с живыми факелами
  for (const pil of pillars) {
    Sprites.drawTorchPillar(ctx, pil.x, pil.y, frameTime);
  }

  // Бочки и сундуки
  for (const pr of props) {
    Sprites.drawProp(ctx, pr);
  }

  // Лут со световыми лучами
  for (const drop of lootDrops) {
    if (drop.type === "gold") {
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath(); ctx.arc(drop.x, drop.y, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      const beam = ctx.createLinearGradient(drop.x, drop.y, drop.x, drop.y - 42);
      beam.addColorStop(0, drop.color); beam.addColorStop(1, "transparent");
      ctx.fillStyle = beam; ctx.fillRect(drop.x - 3, drop.y - 42, 6, 42);
      ctx.fillStyle = drop.color;
      ctx.beginPath(); ctx.arc(drop.x, drop.y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Напарники
  for (const al of allies) {
    ctx.fillStyle = al.color;
    ctx.beginPath(); ctx.arc(al.x, al.y, al.radius, 0, Math.PI * 2); ctx.fill();
  }

  // Снаряды
  for (const pr of projectiles) {
    ctx.fillStyle = pr.color;
    ctx.shadowColor = pr.color; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Враги и босс
  for (const en of enemies) {
    Sprites.drawEnemy(ctx, en, player.targetEnemy === en, frameTime);
  }

  // Герой
  Sprites.drawHero(ctx, player, selectedClass, frameTime);

  for (const l of lightnings) {
    ctx.strokeStyle = `rgba(125, 211, 252, ${l.life / 14})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
  }
  for (const p of particles) {
    ctx.globalAlpha = p.life / p.maxLife; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const ft of floatingTexts) {
    ctx.font = `bold ${ft.size}px sans-serif`; ctx.fillStyle = ft.color; ctx.textAlign = "center";
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();

  if (gesturePoints.length > 1) {
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(gesturePoints[0].x, gesturePoints[0].y);
    for (let i = 1; i < gesturePoints.length; i++) ctx.lineTo(gesturePoints[i].x, gesturePoints[i].y);
    ctx.stroke();
  }
  requestAnimationFrame(() => { update(); draw(); });
}
draw();
