import Phaser from "phaser";
import {
  clamp,
  circlesOverlap,
  waveForScore,
  enemySpeedForWave,
  spawnIntervalForWave
} from "./rules.js";
import {
  getArchetype,
  selectArchetype,
  applyEnemyDamage,
  enemyHorizontalPosition
} from "./enemy-archetypes.js";
import { createAudioBus } from "./audio.mjs";
import { createTouchControls } from "./touch-controls.js";
import { createBestScoreStore } from "./best-score.js";
import {
  BOSS_TELEGRAPH_MS,
  regularSpawnCount,
  maxActiveEnemies,
  nextBossWaveAfter,
  createBossState,
  applyBossDamage
} from "./boss-progression.js";

const WIDTH = 960;
const HEIGHT = 640;
const PLAYER_SPEED = 300;

export class SpaceShooterScene extends Phaser.Scene {
  constructor() {
    super("SpaceShooter");
    this.state = "menu";
    this.bullets = [];
    this.enemies = [];
    this.stars = [];
    this.score = 0;
    this.bestScore = 0;
    this.bestScoreStore = createBestScoreStore();
    this.lives = 3;
    this.wave = 1;
    this.lastShotAt = 0;
    this.lastSpawnAt = 0;
    this.invulnerableUntil = 0;
    this.lastBossWave = 0;
    this.bossState = null;
    this.bossEntity = null;
    this.bossTelegraphUntil = 0;
    this.audio = createAudioBus();
  }

  create() {
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x050914).setOrigin(0);
    this.createStars();
    this.bestScore = this.bestScoreStore.load();

    this.player = this.add
      .triangle(480, 548, 0, -25, 19, 20, -19, 20, 0x69e4ff)
      .setStrokeStyle(2, 0xe7fbff)
      .setDepth(10);
    this.playerRadius = 15;

    this.scoreText = this.add.text(24, 20, "SCORE 000000", {
      fontFamily: "Arial, sans-serif",
      fontSize: "18px",
      color: "#e7faff",
      fontStyle: "bold"
    }).setDepth(20);

    this.bestText = this.add.text(24, 46, "BEST " + String(this.bestScore).padStart(6, "0"), {
      fontFamily: "Arial, sans-serif",
      fontSize: "11px",
      color: "#8ba6b7",
      fontStyle: "bold"
    }).setDepth(20);

    this.waveText = this.add.text(WIDTH / 2, 22, "WAVE 01", {
      fontFamily: "Arial, sans-serif",
      fontSize: "15px",
      color: "#7ddff5",
      fontStyle: "bold"
    }).setOrigin(0.5, 0).setDepth(20);

    this.livesText = this.add.text(WIDTH - 24, 20, "HULL  ♥ ♥ ♥", {
      fontFamily: "Arial, sans-serif",
      fontSize: "16px",
      color: "#ff9cbd",
      fontStyle: "bold"
    }).setOrigin(1, 0).setDepth(20);
    this.soundText = this.add.text(WIDTH - 24, 46, "SOUND ON · M", {
      fontFamily: "Arial, sans-serif",
      fontSize: "11px",
      color: "#8ba6b7"
    }).setOrigin(1, 0).setDepth(20);

    this.bossLabel = this.add.text(WIDTH / 2, 58, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "12px",
      color: "#ff8a9a",
      fontStyle: "bold"
    }).setOrigin(0.5, 0).setDepth(20).setVisible(false);
    this.bossHealthBarBack = this.add.rectangle(40, 82, WIDTH - 80, 8, 0x263344)
      .setOrigin(0, 0.5)
      .setDepth(19)
      .setVisible(false);
    this.bossHealthBar = this.add.rectangle(40, 82, WIDTH - 80, 8, 0xff4757)
      .setOrigin(0, 0.5)
      .setDepth(20)
      .setVisible(false);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys("W,A,S,D,SPACE,M");
    if (this.sys.game.device.input.touch) this.input.addPointer(1);
    this.touchControls = createTouchControls(this, { width: WIDTH, height: HEIGHT });
    this.input.once("pointerdown", () => {
      void this.audio.unlock();
    });
    this.input.keyboard.once("keydown", () => {
      void this.audio.unlock();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.touchControls.destroy();
      void this.audio.dispose();
    });

    this.input.keyboard.on("keydown-SPACE", () => {
      if (this.state !== "playing") this.startGame();
    });
    this.input.on("pointerdown", () => {
      if (this.state !== "playing") this.startGame();
    });

    this.showOverlay(
      "STARFALL",
      "A quiet sector. A very loud problem.",
      "MOVE  WASD / ARROWS / STICK     FIRE  SPACE / BUTTON",
      "PRESS SPACE OR CLICK TO START"
    );
  }

  createStars() {
    for (let index = 0; index < 85; index += 1) {
      const star = this.add.circle(
        Phaser.Math.Between(4, WIDTH - 4),
        Phaser.Math.Between(4, HEIGHT - 4),
        Phaser.Math.FloatBetween(0.7, 1.8),
        0x9ac9e8,
        Phaser.Math.FloatBetween(0.25, 0.8)
      );
      star.speed = Phaser.Math.FloatBetween(12, 42);
      this.stars.push(star);
    }
  }

  showOverlay(title, subtitle, controls, action) {
    this.overlay?.destroy();
    const shade = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x030713, 0.78);
    const titleText = this.add.text(WIDTH / 2, 238, title, {
      fontFamily: "Arial, sans-serif",
      fontSize: "58px",
      fontStyle: "bold",
      color: "#e9fbff",
      stroke: "#2b9cb8",
      strokeThickness: 2
    }).setOrigin(0.5);
    const subtitleText = this.add.text(WIDTH / 2, 310, subtitle, {
      fontFamily: "Arial, sans-serif",
      fontSize: "18px",
      color: "#a9c5d5"
    }).setOrigin(0.5);
    const controlsText = this.add.text(WIDTH / 2, 372, controls, {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#6edff4",
      fontStyle: "bold"
    }).setOrigin(0.5);
    const actionText = this.add.text(WIDTH / 2, 446, action, {
      fontFamily: "Arial, sans-serif",
      fontSize: "15px",
      color: "#ffffff",
      fontStyle: "bold"
    }).setOrigin(0.5);
    this.overlay = this.add.container(0, 0, [
      shade,
      titleText,
      subtitleText,
      controlsText,
      actionText
    ]).setDepth(100);
  }

  startGame() {
    if (this.state === "playing") return;
    this.overlay?.destroy();
    this.overlay = null;
    this.clearEntities();
    this.state = "playing";
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.lastShotAt = 0;
    this.lastSpawnAt = this.time.now;
    this.invulnerableUntil = 0;
    this.lastBossWave = 0;
    this.bossState = null;
    this.bossEntity = null;
    this.bossTelegraphUntil = 0;
    this.setBossUiVisible(false);
    this.player.setPosition(WIDTH / 2, HEIGHT - 92).setVisible(true).setAlpha(1);
    this.updateHud();
  }

  clearEntities() {
    for (const entity of [...this.bullets, ...this.enemies]) entity.destroy();
    this.bullets = [];
    this.enemies = [];
    this.bossState = null;
    this.bossEntity = null;
    this.bossTelegraphUntil = 0;
    this.setBossUiVisible(false);
  }

  update(time, delta) {
    const seconds = Math.min(delta, 50) / 1000;
    for (const star of this.stars) {
      star.y += star.speed * seconds;
      if (star.y > HEIGHT + 3) {
        star.y = -3;
        star.x = Phaser.Math.Between(4, WIDTH - 4);
      }
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) {
      this.audio.setMuted(!this.audio.isMuted());
      this.soundText.setText(this.audio.isMuted() ? "SOUND OFF · M" : "SOUND ON · M");
    }

    if (this.state !== "playing") return;

    let moveX = 0;
    let moveY = 0;
    if (this.cursors.left.isDown || this.keys.A.isDown) moveX -= 1;
    if (this.cursors.right.isDown || this.keys.D.isDown) moveX += 1;
    if (this.cursors.up.isDown || this.keys.W.isDown) moveY -= 1;
    if (this.cursors.down.isDown || this.keys.S.isDown) moveY += 1;

    const touchMovement = this.touchControls.getMovementVector();
    moveX += touchMovement.x;
    moveY += touchMovement.y;

    const length = Math.hypot(moveX, moveY);
    if (length > 1) {
      moveX /= length;
      moveY /= length;
    }
    this.player.x = clamp(this.player.x + moveX * PLAYER_SPEED * seconds, 24, WIDTH - 24);
    this.player.y = clamp(this.player.y + moveY * PLAYER_SPEED * seconds, 110, HEIGHT - 30);

    if ((this.keys.SPACE.isDown || this.touchControls.isFiring()) && time - this.lastShotAt >= 210) {
      this.fireBullet(time);
    }

    this.updateBossEncounter(time);
    if (!this.bossState && time - this.lastSpawnAt >= spawnIntervalForWave(this.wave)) {
      this.spawnEnemyBatch();
      this.lastSpawnAt = time;
    }

    this.updateBullets(seconds, time);
    this.updateEnemies(seconds, time);
  }

  fireBullet(time) {
    const bullet = this.add.rectangle(this.player.x, this.player.y - 23, 4, 15, 0x9cf6ff);
    bullet.radius = 4;
    bullet.setDepth(8);
    this.bullets.push(bullet);
    this.lastShotAt = time;
    this.audio.laser();
  }

  setBossUiVisible(visible) {
    this.bossLabel?.setVisible(visible);
    this.bossHealthBarBack?.setVisible(visible);
    this.bossHealthBar?.setVisible(visible);
  }

  setBossHealthVisible(visible) {
    this.bossHealthBarBack.setVisible(visible);
    this.bossHealthBar.setVisible(visible);
  }

  clearWaveEntities() {
    for (const entity of [...this.bullets, ...this.enemies]) entity.destroy();
    this.bullets.length = 0;
    this.enemies.length = 0;
    this.bossEntity = null;
  }

  updateBossEncounter(time) {
    if (!this.bossState) {
      const scheduledWave = nextBossWaveAfter(this.lastBossWave);
      if (this.wave >= scheduledWave) {
        this.lastBossWave = scheduledWave;
        this.bossState = createBossState(scheduledWave);
        this.bossTelegraphUntil = time + BOSS_TELEGRAPH_MS;
        this.clearWaveEntities();
        this.bossLabel
          .setText("BOSS INCOMING · WAVE " + String(scheduledWave).padStart(2, "0"))
          .setAlpha(1)
          .setVisible(true);
        this.setBossHealthVisible(false);
        this.lastSpawnAt = time;
        return;
      }
    }

    if (this.bossState && !this.bossEntity) {
      if (time >= this.bossTelegraphUntil) {
        this.spawnBoss();
      } else {
        this.bossLabel.setAlpha(Math.sin(time * 0.02) > 0 ? 1 : 0.35);
      }
    }
  }

  spawnBoss() {
    if (!this.bossState || this.bossEntity) return;
    const boss = this.add.rectangle(WIDTH / 2, 112, 72, 48, 0xff4757)
      .setStrokeStyle(3, 0xff8a9a)
      .setDepth(7);
    boss.archetype = "boss";
    boss.radius = 34;
    boss.health = this.bossState.hp;
    boss.scoreValue = this.bossState.score;
    boss.speed = 0;
    boss.drift = 0;
    boss.baseFill = 0xff4757;
    boss.baseStroke = 0xff8a9a;
    boss.flashUntil = 0;
    this.bossEntity = boss;
    this.enemies.push(boss);
    this.bossTelegraphUntil = 0;
    this.updateBossHud();
  }

  updateBossHud() {
    if (!this.bossState) {
      this.setBossUiVisible(false);
      return;
    }
    this.bossLabel
      .setText(
        "BOSS · WAVE " +
        String(this.bossState.wave).padStart(2, "0") +
        " · HP " +
        this.bossState.hp +
        "/" +
        this.bossState.maxHp
      )
      .setAlpha(1)
      .setVisible(true);
    this.bossHealthBar.width = (WIDTH - 80) * (this.bossState.hp / this.bossState.maxHp);
    this.setBossHealthVisible(true);
  }

  spawnEnemyBatch() {
    const capacity = maxActiveEnemies(this.wave) - this.enemies.length;
    const count = Math.min(regularSpawnCount(this.wave), Math.max(0, capacity));
    for (let index = 0; index < count; index += 1) {
      this.spawnEnemy();
    }
  }

  awardScore(points) {
    this.score += points;
    this.bestScore = this.bestScoreStore.save(this.score);
    this.wave = waveForScore(this.score);
    this.updateHud();
  }

  flashEnemy(enemy, time) {
    enemy.setFillStyle(0xffffff);
    enemy.setStrokeStyle(2, 0xffffff);
    enemy.flashUntil = time + 90;
  }

  spawnEnemy() {
    const x = Phaser.Math.Between(28, WIDTH - 28);
    const archetypeName = selectArchetype(this.wave);
    const archetype = getArchetype(archetypeName);
    const baseSpeed = enemySpeedForWave(this.wave);

    const enemy = this.add
      .triangle(x, -25, 0, -18, 17, 15, -17, 15, 0xff6384)
      .setStrokeStyle(2, 0xffc0d0)
      .setDepth(6);

    if (archetype.tint !== 0xffffff) {
      enemy.setFillStyle(archetype.tint);
      enemy.setStrokeStyle(2, archetype.tint);
    }
    enemy.setScale(archetype.radius / 14);

    enemy.radius = archetype.radius;
    enemy.health = archetype.health;
    enemy.scoreValue = archetype.score;
    enemy.speed = Math.min(260, baseSpeed * archetype.speedMultiplier);
    enemy.drift = Phaser.Math.FloatBetween(-42, 42);
    enemy.archetype = archetypeName;
    enemy.spawnX = x;
    enemy.spawnTime = this.time.now;
    enemy.zigzagPhase = Phaser.Math.FloatBetween(0, Math.PI * 2);
    enemy.baseFill = archetype.tint === 0xffffff ? 0xff6384 : archetype.tint;
    enemy.baseStroke = archetype.tint === 0xffffff ? 0xffc0d0 : archetype.tint;
    enemy.flashUntil = 0;

    this.enemies.push(enemy);
  }

  updateBullets(seconds, time) {
    for (let index = this.bullets.length - 1; index >= 0; index -= 1) {
      const bullet = this.bullets[index];
      bullet.y -= 560 * seconds;

      let hit = false;
      for (let enemyIndex = this.enemies.length - 1; enemyIndex >= 0; enemyIndex -= 1) {
        const enemy = this.enemies[enemyIndex];
        if (!circlesOverlap(bullet.x, bullet.y, bullet.radius, enemy.x, enemy.y, enemy.radius)) {
          continue;
        }

        if (enemy.archetype === "boss") {
          const result = applyBossDamage(this.bossState, 1);
          this.bossState = result.state;
          enemy.health = this.bossState.hp;
          if (result.defeated) {
            enemy.destroy();
            this.enemies.splice(enemyIndex, 1);
            this.bossEntity = null;
            this.bossState = null;
            this.bossTelegraphUntil = 0;
            this.setBossUiVisible(false);
            this.audio.explosion();
            this.awardScore(result.state.score);
            this.lastSpawnAt = time;
          } else {
            this.flashEnemy(enemy, time);
            this.updateBossHud();
          }
        } else {
          const hitResult = applyEnemyDamage(enemy.health);
          enemy.health = hitResult.health;
          if (hitResult.destroyed) {
            enemy.destroy();
            this.enemies.splice(enemyIndex, 1);
            this.audio.explosion();
            this.awardScore(enemy.scoreValue);
          } else {
            this.flashEnemy(enemy, time);
          }
        }

        hit = true;
        break;
      }

      if (hit || bullet.y < -20) {
        bullet.destroy();
        this.bullets.splice(index, 1);
      }
    }
  }

  updateEnemies(seconds, time) {
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index];
      if (enemy.flashUntil && time >= enemy.flashUntil) {
        enemy.setFillStyle(enemy.baseFill);
        enemy.setStrokeStyle(2, enemy.baseStroke);
        enemy.flashUntil = 0;
      }

      if (enemy.archetype === "boss") {
        enemy.x = WIDTH / 2 + Math.sin(time * 0.001) * 180;
        enemy.y = 112 + Math.sin(time * 0.0018) * 12;
      } else {
        const elapsed = (time - enemy.spawnTime) / 1000;
        enemy.x = enemyHorizontalPosition(
          enemy.archetype,
          enemy.spawnX,
          enemy.x,
          enemy.drift,
          elapsed,
          seconds,
          enemy.zigzagPhase,
          enemy.radius,
          WIDTH - enemy.radius
        );
        enemy.y += enemy.speed * seconds;
      }

      if (
        time >= this.invulnerableUntil &&
        circlesOverlap(this.player.x, this.player.y, this.playerRadius, enemy.x, enemy.y, enemy.radius)
      ) {
        if (enemy.archetype !== "boss") {
          enemy.destroy();
          this.enemies.splice(index, 1);
        } else {
          this.flashEnemy(enemy, time);
        }
        this.lives -= 1;
        this.audio.damage();
        this.invulnerableUntil = time + 950;
        this.updateHud();
        if (this.lives <= 0) {
          this.endGame();
          return;
        }
      } else if (enemy.archetype !== "boss" && enemy.y > HEIGHT + 28) {
        enemy.destroy();
        this.enemies.splice(index, 1);
      }
    }

    this.player.setAlpha(time < this.invulnerableUntil ? 0.45 : 1);
  }

  updateHud() {
    this.scoreText.setText("SCORE " + String(this.score).padStart(6, "0"));
    this.bestText.setText("BEST " + String(this.bestScore).padStart(6, "0"));
    this.waveText.setText("WAVE " + String(this.wave).padStart(2, "0"));
    this.livesText.setText("HULL  " + ("♥ ".repeat(this.lives).trim() || "—"));
  }

  endGame() {
    this.state = "gameover";
    this.audio.gameOver();
    this.player.setVisible(false);
    this.showOverlay(
      "SECTOR LOST",
      "Final score: " + this.score.toLocaleString("en-US") + " · Best: " + this.bestScore.toLocaleString("en-US"),
      "YOU REACHED WAVE " + this.wave,
      "PRESS SPACE OR CLICK TO TRY AGAIN"
    );
  }
}
