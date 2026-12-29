const Sprites = {
  // Каменный пол подземелья с трещинами и инеем
  drawFloor(ctx, player, width, height) {
    const gs = 96;
    const startX = Math.floor((player.x - width / 2) / gs) * gs - gs;
    const startY = Math.floor((player.y - height / 2) / gs) * gs - gs;
    const endX = player.x + width / 2 + gs * 2;
    const endY = player.y + height / 2 + gs * 2;

    for (let x = startX; x < endX; x += gs) {
      for (let y = startY; y < endY; y += gs) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        ctx.fillStyle = hash > 0.5 ? "#080e1a" : "#0a1220";
        ctx.fillRect(x, y, gs - 2, gs - 2);

        // Тёмный шов между плитами
        ctx.strokeStyle = "#03060c";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, gs, gs);

        // Блик инея на некоторых плитах
        if (hash > 0.78) {
          ctx.fillStyle = "rgba(56, 189, 248, 0.04)";
          ctx.fillRect(x + 8, y + 8, gs - 18, gs - 18);
        }
      }
    }
  },

  // Колонна с горящим факелом
  drawTorchPillar(ctx, x, y, time) {
    // Тень колонны
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.ellipse(x + 6, y + 10, 24, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Каменное основание
    ctx.fillStyle = "#162033";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Живой огонь факела
    const flicker = Math.sin(time * 0.25 + x) * 3;
    const fireGlow = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 85 + flicker * 2);
    fireGlow.addColorStop(0, "rgba(251, 146, 60, 0.28)");
    fireGlow.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(x, y - 6, 90, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(x, y - 6, 6 + flicker * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(x, y - 7, 3, 0, Math.PI * 2);
    ctx.fill();
  },

  // Разрушаемая бочка или сундук
  drawProp(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(3, 8, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (prop.type === "barrel") {
      ctx.fillStyle = "#451a03";
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Сундук с золотой окантовкой
      ctx.fillStyle = "#3b1d0e";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2;
      ctx.fillRect(-16, -12, 32, 24);
      ctx.strokeRect(-16, -12, 32, 24);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(-3, -3, 6, 6);
    }
    ctx.restore();
  },

  // Главный герой (в капюшоне, с плащом и светящимся оружием)
  drawHero(ctx, player, cls, time) {
    ctx.save();
    ctx.translate(player.x, player.y);

    // Тень под ногами
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Аура неуязвимости при рывке
    if (player.invuln > 0) {
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
    }

    const walkBob = Math.sin(time * 0.25) * (player.isMoving ? 2.5 : 0.6);

    // Развевающийся плащ
    ctx.fillStyle = cls === "warrior" ? "#0369a1" : cls === "mage" ? "#581c87" : "#065f46";
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(10, -4);
    ctx.lineTo(14, 16 + walkBob);
    ctx.lineTo(-14, 16 - walkBob);
    ctx.closePath();
    ctx.fill();

    // Броня / тело
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = player.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, walkBob * 0.3, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Капюшон и светящиеся глаза
    ctx.fillStyle = "#090d16";
    ctx.beginPath();
    ctx.arc(0, -6 + walkBob * 0.3, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-4, -7 + walkBob * 0.3, 3, 2);
    ctx.fillRect(2, -7 + walkBob * 0.3, 3, 2);

    // Оружие в руке (ледяной клинок / посох / арбалет)
    ctx.save();
    const swingAngle = player.swingAnim > 0 ? (10 - player.swingAnim) * 0.35 - 1.2 : 0.3;
    ctx.rotate(swingAngle);
    ctx.strokeStyle = "#7dd3fc";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(28, -8);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  },

  // Враги: скелет-воин с топором и рогатый Ледяной Лич-босс
  drawEnemy(ctx, en, isTargeted, time) {
    ctx.save();
    ctx.translate(en.x, en.y);

    // Кольцо цели
    if (isTargeted) {
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 12, en.radius + 8, (en.radius + 8) * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Тень
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(0, en.radius * 0.8, en.radius, en.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = Math.sin(time * 0.2 + en.x) * 1.5;

    if (en.isBoss) {
      // Балахон Ледяного Лича
      ctx.fillStyle = en.hitFlash > 0 ? "#fff" : "#3b0764";
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-22, -10);
      ctx.lineTo(22, -10);
      ctx.lineTo(28, 28 + bob);
      ctx.lineTo(-28, 28 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Череп с рогами и ледяной короной
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.arc(0, -14 + bob, 14, 0, Math.PI * 2);
      ctx.fill();

      // Рога
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -22); ctx.lineTo(-22, -36);
      ctx.moveTo(10, -22); ctx.lineTo(22, -36);
      ctx.stroke();

      // Горящие глаза босса
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-6, -16 + bob, 4, 3);
      ctx.fillRect(3, -16 + bob, 4, 3);
    } else {
      // Скелет-воин в тёмной броне
      ctx.fillStyle = en.hitFlash > 0 ? "#fff" : en.freezeTimer > 0 ? "#0284c7" : "#1e293b";
      ctx.beginPath();
      ctx.arc(0, bob, en.radius, 0, Math.PI * 2);
      ctx.fill();

      // Череп скелета
      ctx.fillStyle = en.freezeTimer > 0 ? "#bae6fd" : "#cbd5e1";
      ctx.beginPath();
      ctx.arc(0, -6 + bob, 8, 0, Math.PI * 2);
      ctx.fill();

      // Глазницы
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-4, -7 + bob, 2.5, 2.5);
      ctx.fillRect(2, -7 + bob, 2.5, 2.5);

      // Топор в руке
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.lineTo(20, -10);
      ctx.stroke();
    }

    // Полоска HP
    const bw = en.radius * 2.4;
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(-bw / 2, -en.radius - 22, bw, 5);
    ctx.fillStyle = en.isBoss ? "#c084fc" : "#f43f5e";
    ctx.fillRect(-bw / 2, -en.radius - 22, bw * Math.max(0, en.hp / en.maxHp), 5);

    ctx.restore();
  }
};
