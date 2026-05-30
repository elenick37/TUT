// Defensive sound manager fallback wrapper
const sounds = {
  init() { if (window.sounds) window.sounds.init(); },
  playJump() { if (window.sounds) window.sounds.playJump(); },
  playCoin() { if (window.sounds) window.sounds.playCoin(); },
  playStomp() { if (window.sounds) window.sounds.playStomp(); },
  playPowerup() { if (window.sounds) window.sounds.playPowerup(); },
  playDie() { if (window.sounds) window.sounds.playDie(); },
  playWin() { if (window.sounds) window.sounds.playWin(); },
  playShoot() { if (window.sounds) window.sounds.playShoot(); },
  playSkid() { if (window.sounds) window.sounds.playSkid(); },
  playThrow() { if (window.sounds) window.sounds.playThrow(); }
};

// Configuration constants
const TILE_SIZE = 32;
const GRAVITY = 0.45;
const FRICTION = 0.88;
const ACCEL_WALK = 0.12;
const ACCEL_RUN = 0.22;
const MAX_WALK = 3.8;
const MAX_RUN = 6.5;
const JUMP_FORCE = -11.5;
const TERMINAL_VELOCITY = 10.0;

class Game {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    // Game states
    this.score = 0;
    this.coins = 0;
    this.lives = 3;
    this.time = 400;
    this.level = 1; // 1 = Dinosaur Land, 2 = Chocolate Island
    this.state = 'MENU'; // MENU, PLAYING, GAMEOVER, WIN

    // Controls & Camera
    this.input = { left: false, right: false, jump: false, run: false, shoot: false };
    this.camera = { x: 0, y: 0, width: 960, height: 450 };

    this.setupInput();
    this.setupLevelSelectionUI();

    this.lastTime = 0;
    this.timeTimer = 0;

    this.resetLevel();
  }

  setupLevelSelectionUI() {
    const card1 = document.getElementById('lvlCard1');
    const card2 = document.getElementById('lvlCard2');

    if (card1 && card2) {
      card1.addEventListener('click', () => {
        sounds.init();
        this.level = 1;
        card1.classList.add('active');
        card2.classList.remove('active');
      });
      card2.addEventListener('click', () => {
        sounds.init();
        this.level = 2;
        card2.classList.add('active');
        card1.classList.remove('active');
      });
    }
  }

  resetLevel() {
    this.camera.x = 0;
    this.time = 400;
    this.timeTimer = 0;

    // 16-Bit Player State Machine
    this.player = {
      x: TILE_SIZE * 2,
      y: TILE_SIZE * 9,
      vx: 0,
      vy: 0,
      width: 26,
      height: 30,
      isGrounded: false,
      state: 'small', // 'small', 'super', 'fire'
      invincibilityFrames: 0,
      facing: 'right',
      direction: 1,
      isJumping: false,
      crouching: false,
      skidding: false,
      skidTimer: 0,
      carriedEntity: null, // shell currently held
      deathTimer: 0,
      frame: 0,
      frameTimer: 0
    };

    this.enemies = [];
    this.powerups = [];
    this.projectiles = [];
    this.particles = [];
    this.movingPlatforms = [];

    this.mapCols = 220;
    this.mapRows = 14;
    this.mapWidth = this.mapCols * TILE_SIZE;
    this.mapHeight = this.mapRows * TILE_SIZE;

    this.tilemap = [];
    this.generateLevel();
  }

  generateLevel() {
    // Fill with sky/air
    for (let r = 0; r < this.mapRows; r++) {
      this.tilemap[r] = new Array(this.mapCols).fill(0);
    }

    // Set Level Name
    const lvlLabel = document.getElementById('hudLevelName');
    if (lvlLabel) {
      lvlLabel.innerText = this.level === 1 ? '1-1' : '1-2';
    }

    // Ground & Pit generation based on Level Selection
    for (let c = 0; c < this.mapCols; c++) {
      if (this.level === 1) {
        // Level 1: Grassland with standard gaps
        if ((c >= 32 && c <= 34) || (c >= 75 && c <= 78) || (c >= 125 && c <= 128) || (c >= 165 && c <= 168)) {
          continue;
        }
      } else {
        // Level 2: Chocolate Island (More sky, larger gaps, athletic focus)
        if ((c >= 25 && c <= 29) || (c >= 60 && c <= 65) || (c >= 100 && c <= 106) || (c >= 140 && c <= 146) || (c >= 172 && c <= 178)) {
          continue;
        }
      }
      this.tilemap[12][c] = 2; // Grass cap
      this.tilemap[13][c] = 1; // Dirt block
    }

    // Flagpole Course Complete Gate at Column 205
    const flagCol = 205;
    for (let r = 2; r <= 11; r++) {
      this.tilemap[r][flagCol] = 99; // Flagpole Rod
    }
    this.tilemap[11][flagCol] = 7; // Base

    if (this.level === 1) {
      // LEVEL 1: Dinosaur Land Elements
      this.addPipe(18, 10, 2);
      this.addPipe(48, 9, 3);
      this.addPipe(88, 10, 2);
      this.addPipe(132, 9, 3);

      // Question blocks and Bricks
      this.addBrickLine(24, 8, 4);
      this.tilemap[8][25] = 4; // Coin
      this.tilemap[8][26] = 5; // Mushroom

      this.addBrickLine(56, 8, 6);
      this.tilemap[8][58] = 12; // Fireflower
      this.tilemap[8][59] = 4;

      this.addStairs(98, 11, 4, true);
      this.addStairs(105, 11, 4, false);

      // Distribute standard walking enemies
      const goombas = [22, 38, 54, 70, 84, 94, 112, 120, 138, 150, 160, 180, 192];
      goombas.forEach(col => {
        this.enemies.push({
          x: col * TILE_SIZE, y: TILE_SIZE * 11,
          vx: -1.2, vy: 0, width: 28, height: 28,
          type: 'goomba', state: 'walk', direction: -1,
          animFrame: 0, animTimer: 0
        });
      });

      const koopas = [40, 78, 116, 156, 185];
      koopas.forEach(col => {
        this.enemies.push({
          x: col * TILE_SIZE, y: TILE_SIZE * 10.5,
          vx: -1.0, vy: 0, width: 28, height: 36,
          type: 'koopa', state: 'walk', direction: -1,
          animFrame: 0, animTimer: 0, shellTimer: 0
        });
      });

    } else {
      // LEVEL 2: Chocolate Island Elements (Athletic, Cave, Winged Koopas & Moving Logs)
      this.addPipe(16, 10, 2);
      this.addPipe(80, 10, 2);

      // Floating athletic blocks
      this.addBrickLine(34, 7, 5);
      this.tilemap[7][36] = 5; // Mushroom
      this.tilemap[7][37] = 12; // Fireflower

      // Moving Platforms (Logs)
      this.movingPlatforms.push({
        x: 44 * TILE_SIZE, y: 7 * TILE_SIZE,
        startX: 44 * TILE_SIZE, endX: 52 * TILE_SIZE,
        vy: 0, vx: 2, width: 96, height: 20, direction: 1
      });

      this.movingPlatforms.push({
        x: 108 * TILE_SIZE, y: 8 * TILE_SIZE,
        startY: 5 * TILE_SIZE, endY: 10 * TILE_SIZE,
        vy: 1.5, vx: 0, width: 96, height: 20, direction: 1
      });

      this.movingPlatforms.push({
        x: 148 * TILE_SIZE, y: 7 * TILE_SIZE,
        startX: 148 * TILE_SIZE, endX: 158 * TILE_SIZE,
        vy: 0, vx: 2.5, width: 96, height: 20, direction: 1
      });

      // Winged Flying Koopas (Hops up and down rhythmically)
      const wingedKoopaCols = [30, 56, 74, 92, 115, 134, 150, 168, 188];
      wingedKoopaCols.forEach(col => {
        this.enemies.push({
          x: col * TILE_SIZE, y: TILE_SIZE * 7,
          vx: -1.0, vy: 0, width: 28, height: 36,
          type: 'winged_koopa', state: 'fly', direction: -1,
          wingFrame: 0, wingTimer: 0, flyTimer: Math.random() * Math.PI
        });
      });

      // Floating log block runs
      for (let c = 120; c <= 124; c++) {
        this.tilemap[6][c] = 7;
      }
      this.tilemap[6][122] = 12;
    }
  }

  addPipe(col, topRow, height) {
    this.tilemap[topRow][col] = 8;
    this.tilemap[topRow][col + 1] = 9;
    for (let r = topRow + 1; r < 12; r++) {
      this.tilemap[r][col] = 10;
      this.tilemap[r][col + 1] = 11;
    }
  }

  addBrickLine(startCol, row, count) {
    for (let c = startCol; c < startCol + count; c++) {
      this.tilemap[row][c] = 3;
    }
  }

  addStairs(startCol, bottomRow, height, ascending = true) {
    for (let step = 1; step <= height; step++) {
      const col = ascending ? (startCol + step - 1) : (startCol + height - step);
      for (let r = bottomRow; r > bottomRow - step; r--) {
        this.tilemap[r][col] = 7;
      }
    }
  }

  setupInput() {
    const handleKey = (e, isPressed) => {
      const code = e.code;
      const key = e.key ? e.key.toLowerCase() : '';

      if (code === 'ArrowLeft' || code === 'KeyA' || key === 'arrowleft' || key === 'a') {
        this.input.left = isPressed;
      }
      if (code === 'ArrowRight' || code === 'KeyD' || key === 'arrowright' || key === 'd') {
        this.input.right = isPressed;
      }
      if (code === 'Space' || code === 'KeyZ' || code === 'Enter' || key === ' ' || key === 'z' || key === 'enter') {
        this.input.jump = isPressed;
        if (isPressed) {
          if (this.state === 'PLAYING') {
            this.playerJump();
          } else if (this.state === 'MENU') {
            this.startGame();
          } else if (this.state === 'GAMEOVER' || this.state === 'WIN') {
            this.state = 'MENU';
          }
        }
      }
      if (code === 'KeyX' || key === 'x') {
        this.input.shoot = isPressed;
        
        // Handle shooting or throwing held shell
        if (isPressed && this.state === 'PLAYING') {
          if (this.player.state === 'fire' && !this.player.carriedEntity) {
            this.shootFireball();
          }
        } else if (!isPressed && this.player.carriedEntity) {
          // Release Shift/X throws the shell!
          this.throwCarriedShell();
        }
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
        this.input.run = isPressed;
        if (!isPressed && this.player.carriedEntity) {
          this.throwCarriedShell();
        }
      }
    };

    window.addEventListener('keydown', (e) => {
      sounds.init();
      handleKey(e, true);
    });

    window.addEventListener('keyup', (e) => {
      handleKey(e, false);
    });

    window.addEventListener('blur', () => {
      if (this.player.carriedEntity) {
        this.throwCarriedShell();
      }
      this.input.left = false;
      this.input.right = false;
      this.input.jump = false;
      this.input.run = false;
      this.input.shoot = false;
    });

    // Menu click bindings
    const startBtn = document.getElementById('btnStartGame');
    const tryAgainBtn = document.getElementById('btnTryAgain');
    const playAgainBtn = document.getElementById('btnPlayAgain');

    if (startBtn) {
      startBtn.addEventListener('click', () => {
        console.log("Start button clicked!");
        try {
          sounds.init();
        } catch (err) {
          console.warn("Audio init failed:", err);
        }
        this.startGame();
      });
    }
    if (tryAgainBtn) {
      tryAgainBtn.addEventListener('click', () => {
        console.log("Try again button clicked!");
        try {
          sounds.init();
        } catch (err) {
          console.warn("Audio init failed:", err);
        }
        this.startGame();
      });
    }
    if (playAgainBtn) {
      playAgainBtn.addEventListener('click', () => {
        console.log("Play again button clicked!");
        try {
          sounds.init();
        } catch (err) {
          console.warn("Audio init failed:", err);
        }
        this.startGame();
      });
    }

    // Touch controls D-pad
    const leftBtn = document.getElementById('btnLeft');
    const rightBtn = document.getElementById('btnRight');
    const jumpBtn = document.getElementById('btnJump');
    const actionBtn = document.getElementById('btnAction');

    if (leftBtn) {
      const startLeft = (e) => { e.preventDefault(); this.input.left = true; sounds.init(); };
      const endLeft = (e) => { e.preventDefault(); this.input.left = false; };
      leftBtn.addEventListener('touchstart', startLeft);
      leftBtn.addEventListener('touchend', endLeft);
      leftBtn.addEventListener('touchcancel', endLeft);
      leftBtn.addEventListener('mousedown', startLeft);
      leftBtn.addEventListener('mouseup', endLeft);
      leftBtn.addEventListener('mouseleave', endLeft);
    }
    if (rightBtn) {
      const startRight = (e) => { e.preventDefault(); this.input.right = true; sounds.init(); };
      const endRight = (e) => { e.preventDefault(); this.input.right = false; };
      rightBtn.addEventListener('touchstart', startRight);
      rightBtn.addEventListener('touchend', endRight);
      rightBtn.addEventListener('touchcancel', endRight);
      rightBtn.addEventListener('mousedown', startRight);
      rightBtn.addEventListener('mouseup', endRight);
      rightBtn.addEventListener('mouseleave', endRight);
    }
    if (jumpBtn) {
      const doJump = (e) => {
        e.preventDefault();
        sounds.init();
        if (this.state === 'PLAYING') this.playerJump();
        else if (this.state === 'MENU') this.startGame();
        else if (this.state === 'GAMEOVER' || this.state === 'WIN') this.state = 'MENU';
      };
      jumpBtn.addEventListener('touchstart', doJump);
      jumpBtn.addEventListener('mousedown', doJump);
    }
    if (actionBtn) {
      const startAct = (e) => {
        e.preventDefault();
        sounds.init();
        this.input.shoot = true;
        this.input.run = true;
        if (this.state === 'PLAYING' && this.player.state === 'fire' && !this.player.carriedEntity) {
          this.shootFireball();
        }
      };
      const endAct = (e) => {
        e.preventDefault();
        this.input.shoot = false;
        this.input.run = false;
        if (this.player.carriedEntity) {
          this.throwCarriedShell();
        }
      };
      actionBtn.addEventListener('touchstart', startAct);
      actionBtn.addEventListener('touchend', endAct);
      actionBtn.addEventListener('mousedown', startAct);
      actionBtn.addEventListener('mouseup', endAct);
      actionBtn.addEventListener('mouseleave', endAct);
    }
  }

  startGame() {
    this.score = 0;
    this.coins = 0;
    this.lives = 3;
    this.resetLevel();
    this.state = 'PLAYING';
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('gameOverScreen').classList.add('hidden');
    document.getElementById('winScreen').classList.add('hidden');
  }

  playerJump() {
    if (this.player.isGrounded && !this.player.crouching) {
      this.player.vy = JUMP_FORCE;
      this.player.isGrounded = false;
      this.player.isJumping = true;
      sounds.playJump();
      this.createDust(this.player.x + this.player.width / 2, this.player.y + this.player.height, 5);
    }
  }

  shootFireball() {
    sounds.playShoot();
    this.projectiles.push({
      x: this.player.facing === 'right' ? this.player.x + this.player.width : this.player.x - 12,
      y: this.player.y + this.player.height / 2,
      vx: this.player.facing === 'right' ? 7.5 : -7.5,
      vy: 1.5,
      width: 12,
      height: 12,
      exploded: false
    });
  }

  throwCarriedShell() {
    const shell = this.player.carriedEntity;
    if (!shell) return;

    sounds.playThrow();
    shell.carried = false;
    shell.state = 'kicked';
    // Throw in facing direction
    shell.vx = this.player.facing === 'right' ? 9.0 : -9.0;
    shell.vy = -3.5; // slight upward arch on throw
    
    this.player.carriedEntity = null;
    this.createDust(shell.x + 14, shell.y + 24, 6);
  }

  createDust(x, y, count = 3) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 3,
        vy: -Math.random() * 2.5,
        color: 'rgba(255, 255, 255, 0.45)',
        size: Math.random() * 5 + 3,
        life: 0.35 + Math.random() * 0.15
      });
    }
  }

  createBrickDebris(x, y) {
    const offsets = [
      { vx: -2.5, vy: -7 }, { vx: 2.5, vy: -7 },
      { vx: -1.5, vy: -4 }, { vx: 1.5, vy: -4 }
    ];
    offsets.forEach(offset => {
      this.particles.push({
        x: x + TILE_SIZE / 2, y: y + TILE_SIZE / 2,
        vx: offset.vx, vy: offset.vy,
        color: '#d84e1b', size: 9, life: 1.0, isGravity: true
      });
    });
  }

  createSparkles(x, y) {
    for (let i = 0; i < 7; i++) {
      this.particles.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 5,
        vy: (Math.random() - 0.5) * 5,
        color: '#ffdf3a', size: Math.random() * 4 + 2, life: 0.4
      });
    }
  }

  update(dt) {
    if (this.state !== 'PLAYING') return;

    if (this.player.invincibilityFrames > 0) {
      this.player.invincibilityFrames--;
    }

    // Game Timer ticking
    this.timeTimer += dt;
    if (this.timeTimer >= 1.0) {
      this.timeTimer = 0;
      this.time--;
      if (this.time <= 0) {
        this.killPlayer();
      }
    }

    // Update Moving Platforms
    this.updateMovingPlatforms(dt);

    // Apply Player Physics
    this.updatePlayerMovement(dt);

    // Update Entities
    this.updateEntities(dt);

    // Smooth horizontal camera with parallax offsets
    this.camera.x = Math.max(this.camera.x, Math.floor(this.player.x - 260));
    this.camera.x = Math.min(this.camera.x, this.mapWidth - this.camera.width);

    if (this.player.x < this.camera.x) {
      this.player.x = this.camera.x;
      this.player.vx = 0;
    }

    if (this.player.y > this.canvas.height) {
      this.killPlayer();
    }

    // Update particles
    this.particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.isGravity) p.vy += GRAVITY;
      p.life -= dt;
    });
    this.particles = this.particles.filter(p => p.life > 0);

    // Write HUD counters
    document.getElementById('hudScore').innerText = String(this.score).padStart(6, '0');
    document.getElementById('hudCoins').innerText = String(this.coins).padStart(2, '0');
    document.getElementById('hudLives').innerText = this.lives;
    document.getElementById('hudTime').innerText = String(this.time).padStart(3, '0');
  }

  updateMovingPlatforms(dt) {
    this.movingPlatforms.forEach(plat => {
      if (plat.vx !== 0) {
        plat.x += plat.vx;
        if (plat.x > plat.endX) {
          plat.x = plat.endX;
          plat.vx = -plat.vx;
        } else if (plat.x < plat.startX) {
          plat.x = plat.startX;
          plat.vx = -plat.vx;
        }
      } else if (plat.vy !== 0) {
        plat.y += plat.vy;
        if (plat.y > plat.endY) {
          plat.y = plat.endY;
          plat.vy = -plat.vy;
        } else if (plat.y < plat.startY) {
          plat.y = plat.startY;
          plat.vy = -plat.vy;
        }
      }
    });
  }

  updatePlayerMovement(dt) {
    if (this.player.deathTimer > 0) {
      this.player.deathTimer -= dt;
      this.player.y += 3.5;
      if (this.player.deathTimer <= 0) {
        this.finishDeath();
      }
      return;
    }

    // 16-Bit Momentum Physics
    const isRunningMode = this.input.run || this.input.shoot;
    const accel = isRunningMode ? ACCEL_RUN : ACCEL_WALK;
    const maxSpeed = isRunningMode ? MAX_RUN : MAX_WALK;

    this.player.isRunning = (Math.abs(this.player.vx) > MAX_WALK);

    // Left/Right directional inertia
    if (this.input.left) {
      // Skid detection: if moving right quickly but pressing left
      if (this.player.vx > 1.0) {
        if (!this.player.skidding) {
          this.player.skidding = true;
          sounds.playSkid();
        }
        this.player.vx -= accel * 2.2; // heavier deceleration on skidding
        this.createDust(this.player.x + this.player.width / 2, this.player.y + this.player.height, 1);
      } else {
        this.player.skidding = false;
        this.player.vx -= accel;
      }
      this.player.facing = 'left';
      this.player.direction = -1;
    } else if (this.input.right) {
      // Skid detection: if moving left quickly but pressing right
      if (this.player.vx < -1.0) {
        if (!this.player.skidding) {
          this.player.skidding = true;
          sounds.playSkid();
        }
        this.player.vx += accel * 2.2;
        this.createDust(this.player.x + this.player.width / 2, this.player.y + this.player.height, 1);
      } else {
        this.player.skidding = false;
        this.player.vx += accel;
      }
      this.player.facing = 'right';
      this.player.direction = 1;
    } else {
      this.player.skidding = false;
      this.player.vx *= FRICTION;
      if (Math.abs(this.player.vx) < 0.05) this.player.vx = 0;
    }

    // Cap horizontal velocity
    if (this.player.vx > maxSpeed) this.player.vx = maxSpeed;
    if (this.player.vx < -maxSpeed) this.player.vx = -maxSpeed;

    // Apply gravity
    this.player.vy += GRAVITY;
    if (this.player.vy > TERMINAL_VELOCITY) this.player.vy = TERMINAL_VELOCITY;

    // Horizontal & Vertical step collision resolvers
    this.player.x += this.player.vx;
    this.checkCollisionsX();

    // Check riding on moving platforms
    let ridingPlatform = null;
    this.movingPlatforms.forEach(plat => {
      if (this.player.vx + this.player.x + this.player.width > plat.x &&
          this.player.x < plat.x + plat.width &&
          this.player.y + this.player.height <= plat.y + 4 &&
          this.player.y + this.player.height + this.player.vy >= plat.y) {
        ridingPlatform = plat;
      }
    });

    if (ridingPlatform) {
      this.player.y = ridingPlatform.y - this.player.height;
      this.player.vy = 0;
      this.player.isGrounded = true;
      this.player.isJumping = false;
      // Carry platform's velocity!
      this.player.x += ridingPlatform.vx;
    }

    this.player.y += this.player.vy;
    this.checkCollisionsY();

    // Animation frame ticks
    if (this.player.vx !== 0 && this.player.isGrounded) {
      this.player.frameTimer += dt * Math.abs(this.player.vx) * 2.5;
      if (this.player.frameTimer > 1) {
        this.player.frame = (this.player.frame + 1) % 4; // detailed 4 frame run cycle
        this.player.frameTimer = 0;
      }
    } else {
      this.player.frame = 0;
    }
  }

  checkCollisionsX() {
    const left = Math.floor(this.player.x / TILE_SIZE);
    const right = Math.floor((this.player.x + this.player.width) / TILE_SIZE);
    const top = Math.floor(this.player.y / TILE_SIZE);
    const bottom = Math.floor((this.player.y + this.player.height) / TILE_SIZE);

    for (let r = top; r <= bottom; r++) {
      if (r < 0 || r >= this.mapRows) continue;
      for (let c = left; c <= right; c++) {
        if (c < 0 || c >= this.mapCols) continue;
        if (this.isSolidTile(this.tilemap[r][c])) {
          if (this.player.vx > 0) {
            this.player.x = c * TILE_SIZE - this.player.width;
            this.player.vx = 0;
          } else if (this.player.vx < 0) {
            this.player.x = (c + 1) * TILE_SIZE;
            this.player.vx = 0;
          }
        }
      }
    }
  }

  checkCollisionsY() {
    const left = Math.floor(this.player.x / TILE_SIZE);
    const right = Math.floor((this.player.x + this.player.width) / TILE_SIZE);
    const top = Math.floor(this.player.y / TILE_SIZE);
    const bottom = Math.floor((this.player.y + this.player.height) / TILE_SIZE);

    this.player.isGrounded = false;

    for (let r = top; r <= bottom; r++) {
      if (r < 0 || r >= this.mapRows) continue;
      for (let c = left; c <= right; c++) {
        if (c < 0 || c >= this.mapCols) continue;
        const tileVal = this.tilemap[r][c];

        if (this.isSolidTile(tileVal)) {
          if (this.player.vy > 0) {
            this.player.y = r * TILE_SIZE - this.player.height;
            this.player.vy = 0;
            this.player.isGrounded = true;
            this.player.isJumping = false;
          } else if (this.player.vy < 0) {
            this.player.y = (r + 1) * TILE_SIZE;
            this.player.vy = 0;
            this.handleCeilingHit(c, r);
          }
        } else if (tileVal === 99) {
          this.completeLevel();
        }
      }
    }
  }

  isSolidTile(tile) {
    return tile >= 1 && tile <= 12;
  }

  handleCeilingHit(col, row) {
    const tileVal = this.tilemap[row][col];
    if (tileVal === 3) {
      if (this.player.state !== 'small') {
        this.tilemap[row][col] = 0;
        sounds.playStomp();
        this.createBrickDebris(col * TILE_SIZE, row * TILE_SIZE);
        this.score += 50;
      } else {
        sounds.playStomp();
      }
    } else if (tileVal === 4 || tileVal === 5 || tileVal === 12) {
      this.tilemap[row][col] = 6;
      sounds.playStomp();
      this.score += 100;

      if (tileVal === 4) {
        this.coins++;
        sounds.playCoin();
        this.createSparkles(col * TILE_SIZE + 16, row * TILE_SIZE);
      } else if (tileVal === 5) {
        sounds.playPowerup();
        this.powerups.push({
          x: col * TILE_SIZE, y: row * TILE_SIZE - TILE_SIZE,
          vx: 1.6, vy: 0, width: 28, height: 28, type: 'mushroom',
          collected: false
        });
      } else if (tileVal === 12) {
        sounds.playPowerup();
        this.powerups.push({
          x: col * TILE_SIZE, y: row * TILE_SIZE - TILE_SIZE,
          vx: 0, vy: 0, width: 28, height: 28, type: 'fireflower',
          collected: false
        });
      }
    }
  }

  updateEntities(dt) {
    // 1. Update Powerups
    this.powerups.forEach(p => {
      if (p.type === 'mushroom') {
        p.vy += GRAVITY;
        p.x += p.vx;
        this.checkEnemyWallCollision(p);
        p.y += p.vy;
        this.checkEnemyFloorCollision(p);
      }
      if (this.checkAABB(this.player, p)) {
        this.collectPowerup(p);
      }
    });
    this.powerups = this.powerups.filter(p => !p.collected);

    // 2. Update Projectiles
    this.projectiles.forEach(f => {
      f.vy += GRAVITY;
      f.x += f.vx;
      this.checkEnemyWallCollision(f);
      f.y += f.vy;
      
      const fLeftY = Math.floor(f.x / TILE_SIZE);
      const fRightY = Math.floor((f.x + f.width) / TILE_SIZE);
      const fBottomY = Math.floor((f.y + f.height) / TILE_SIZE);
      if (fBottomY >= 0 && fBottomY < this.mapRows) {
        for (let c = fLeftY; c <= fRightY; c++) {
          if (this.isSolidTile(this.tilemap[fBottomY][c])) {
            f.y = fBottomY * TILE_SIZE - f.height;
            f.vy = -6; // bounce up
          }
        }
      }

      this.enemies.forEach(e => {
        if (e.state !== 'squashed' && e.state !== 'kicked' && this.checkAABB(f, e)) {
          f.exploded = true;
          e.state = 'squashed';
          e.vy = -6.5;
          e.vx = f.vx * 0.4;
          sounds.playStomp();
          this.score += 200;
        }
      });
    });
    this.projectiles = this.projectiles.filter(f => !f.exploded && f.y < this.canvas.height);

    // 3. Update Enemies
    this.enemies.forEach(e => {
      // If shell is carried, lock it to player's front!
      if (e.carried) {
        e.vy = 0;
        e.vx = 0;
        e.x = this.player.x + (this.player.facing === 'right' ? this.player.width - 4 : -24);
        e.y = this.player.y + this.player.height - 24;
        return;
      }

      if (e.type === 'winged_koopa') {
        // Rhythmic hop calculations
        e.flyTimer += dt * 4;
        e.vy = Math.sin(e.flyTimer) * 3;
        e.x += e.vx;
        this.checkEnemyWallCollision(e);
        e.y += e.vy;

        e.wingTimer += dt * 8;
        e.wingFrame = Math.floor(e.wingTimer) % 2;

        if (this.checkAABB(this.player, e) && this.player.deathTimer <= 0) {
          if (this.player.vy > 0 && this.player.y + this.player.height - this.player.vy <= e.y + 12) {
            // Clip wings and turn into a regular walking Koopa!
            this.player.vy = -7.5;
            sounds.playStomp();
            e.type = 'koopa';
            e.state = 'walk';
            e.vx = -1.0;
            this.createDust(e.x + 14, e.y + 18, 5);
          } else {
            this.hurtPlayer();
          }
        }
        return;
      }

      if (e.state === 'squashed') {
        e.vy += GRAVITY;
        e.x += e.vx;
        e.y += e.vy;
        return;
      }

      if (e.state === 'shell') {
        e.vy += GRAVITY;
        e.y += e.vy;
        this.checkEnemyFloorCollision(e);

        // Standard shell picking up mechanics!
        if (this.checkAABB(this.player, e)) {
          if ((this.input.run || this.input.shoot) && !this.player.carriedEntity) {
            e.carried = true;
            this.player.carriedEntity = e;
          } else {
            // Kick shell
            e.state = 'kicked';
            e.vx = this.player.facing === 'right' ? 9.0 : -9.0;
            sounds.playThrow();
            this.createDust(e.x + 14, e.y + 14, 4);
          }
        }
        return;
      }

      if (e.state === 'kicked') {
        e.vy += GRAVITY;
        e.x += e.vx;
        this.checkEnemyWallCollision(e);
        e.y += e.vy;
        this.checkEnemyFloorCollision(e);

        // Kicked shell can stomp other enemies
        this.enemies.forEach(other => {
          if (other !== e && other.state !== 'squashed' && this.checkAABB(e, other)) {
            other.state = 'squashed';
            other.vy = -6;
            other.vx = e.vx * 0.4;
            sounds.playStomp();
            this.score += 200;
          }
        });

        // Hitting player
        if (this.checkAABB(this.player, e) && this.player.deathTimer <= 0) {
          // If falling onto shell
          if (this.player.vy > 0 && this.player.y + this.player.height - this.player.vy <= e.y + 10) {
            this.stompEnemy(e);
          } else {
            this.hurtPlayer();
          }
        }
        return;
      }

      // Normal walking physics
      e.vy += GRAVITY;
      e.x += e.vx;
      this.checkEnemyWallCollision(e);
      e.y += e.vy;
      this.checkEnemyFloorCollision(e);

      e.animTimer += dt * 6.5;
      e.animFrame = Math.floor(e.animTimer) % 2;

      if (this.checkAABB(this.player, e) && this.player.deathTimer <= 0) {
        if (this.player.vy > 0 && this.player.y + this.player.height - this.player.vy <= e.y + 10) {
          this.stompEnemy(e);
        } else {
          this.hurtPlayer();
        }
      }
    });

    this.enemies = this.enemies.filter(e => e.y < this.canvas.height);
  }

  checkEnemyWallCollision(e) {
    const left = Math.floor(e.x / TILE_SIZE);
    const right = Math.floor((e.x + e.width) / TILE_SIZE);
    const top = Math.floor(e.y / TILE_SIZE);
    const bottom = Math.floor((e.y + e.height) / TILE_SIZE);

    for (let r = top; r <= bottom; r++) {
      if (r < 0 || r >= this.mapRows) continue;
      for (let c = left; c <= right; c++) {
        if (this.isSolidTile(this.tilemap[r][c])) {
          if (e.vx > 0) {
            e.x = c * TILE_SIZE - e.width;
            e.vx = -e.vx;
          } else if (e.vx < 0) {
            e.x = (c + 1) * TILE_SIZE;
            e.vx = -e.vx;
          }
        }
      }
    }
  }

  checkEnemyFloorCollision(e) {
    const left = Math.floor(e.x / TILE_SIZE);
    const right = Math.floor((e.x + e.width) / TILE_SIZE);
    const top = Math.floor(e.y / TILE_SIZE);
    const bottom = Math.floor((e.y + e.height) / TILE_SIZE);

    for (let r = top; r <= bottom; r++) {
      if (r < 0 || r >= this.mapRows) continue;
      for (let c = left; c <= right; c++) {
        if (this.isSolidTile(this.tilemap[r][c])) {
          if (e.vy > 0) {
            e.y = r * TILE_SIZE - e.height;
            e.vy = 0;
          }
        }
      }
    }
  }

  stompEnemy(e) {
    this.player.vy = -7.5;
    sounds.playStomp();

    if (e.type === 'goomba') {
      e.state = 'squashed';
      e.vy = -3.5;
      e.vx = 0;
      this.score += 100;
      this.createDust(e.x + 14, e.y + 14, 5);
    } else if (e.type === 'koopa') {
      if (e.state === 'walk') {
        e.state = 'shell';
        e.vx = 0;
        e.vy = 0;
        e.width = 28;
        e.height = 28;
        e.y += 8;
        e.shellTimer = 0;
        this.score += 100;
      } else if (e.state === 'shell') {
        // Kick
        e.state = 'kicked';
        e.vx = this.player.facing === 'right' ? 9.0 : -9.0;
        sounds.playThrow();
      } else if (e.state === 'kicked') {
        // Stop
        e.state = 'shell';
        e.vx = 0;
      }
    }
  }

  collectPowerup(p) {
    p.collected = true;
    sounds.playPowerup();
    this.score += 1000;

    if (p.type === 'mushroom') {
      if (this.player.state === 'small') {
        this.player.state = 'super';
        this.player.y -= 14;
        this.player.height = 44; // grow taller
      }
    } else if (p.type === 'fireflower') {
      this.player.state = 'fire';
      if (this.player.height === 30) {
        this.player.y -= 14;
        this.player.height = 44;
      }
    }
    this.createSparkles(p.x + 14, p.y + 14);
  }

  hurtPlayer() {
    if (this.player.invincibilityFrames > 0) return;

    if (this.player.carriedEntity) {
      this.throwCarriedShell();
    }

    if (this.player.state === 'fire') {
      this.player.state = 'super';
      this.player.invincibilityFrames = 60;
      sounds.playDie();
    } else if (this.player.state === 'super') {
      this.player.state = 'small';
      this.player.height = 30;
      this.player.invincibilityFrames = 60;
      sounds.playDie();
    } else {
      this.killPlayer();
    }
  }

  killPlayer() {
    if (this.player.deathTimer > 0) return;
    this.player.deathTimer = 2.0;
    this.player.vy = -10.5;
    this.player.vx = 0;
    sounds.playDie();
    this.lives--;
  }

  finishDeath() {
    if (this.lives > 0) {
      this.resetLevel();
    } else {
      this.state = 'GAMEOVER';
      document.getElementById('gameOverScreen').classList.remove('hidden');
    }
  }

  completeLevel() {
    this.state = 'WIN';
    sounds.playWin();
    document.getElementById('winScreen').classList.remove('hidden');
  }

  checkAABB(a, b) {
    return a.x < b.x + b.width &&
           a.x + a.width > b.x &&
           a.y < b.y + b.height &&
           a.y + a.height > b.y;
  }

  draw() {
    // 16-Bit Gradients Background Layer 1
    const skyGrad = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    skyGrad.addColorStop(0, '#0c0728'); // deep indigo
    skyGrad.addColorStop(1, '#3a225d'); // rich violet
    this.ctx.fillStyle = skyGrad;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Save camera translate matrix
    this.ctx.save();
    this.ctx.translate(-this.camera.x, 0);

    // Draw Parallax Layer 2: Distant Mountains (0.22x Scroll Speed)
    this.drawParallaxMountains(0.22);

    // Draw Parallax Layer 3: Closer Green Hills (0.45x Scroll Speed)
    this.drawParallaxHills(0.45);

    // Draw Foreground Tilemap
    this.drawTilemap();

    // Draw Platforms
    this.movingPlatforms.forEach(plat => {
      this.ctx.fillStyle = '#fca044'; // Orange/Wood logs
      this.ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
      this.ctx.strokeStyle = '#000000';
      this.ctx.lineWidth = 3;
      this.ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);
      // Ring splits on log
      this.ctx.beginPath();
      this.ctx.moveTo(plat.x + 32, plat.y);
      this.ctx.lineTo(plat.x + 32, plat.y + plat.height);
      this.ctx.moveTo(plat.x + 64, plat.y);
      this.ctx.lineTo(plat.x + 64, plat.y + plat.height);
      this.ctx.stroke();
    });

    // Draw Entities
    this.drawEntities();

    // Draw Particles
    this.particles.forEach(p => {
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(p.x, p.y, p.size, p.size);
    });

    this.ctx.restore();
  }

  drawParallaxMountains(scrollRatio) {
    const startX = this.camera.x * scrollRatio;
    this.ctx.save();
    this.ctx.translate(startX, 0);

    // Dynamic mountains layout
    for (let i = -1; i < 6; i++) {
      const x = i * 280;
      this.ctx.fillStyle = 'rgba(54, 30, 84, 0.65)'; // Distant purple mountain
      this.ctx.beginPath();
      this.ctx.moveTo(x - 140, 420);
      this.ctx.lineTo(x + 70, 200);
      this.ctx.lineTo(x + 280, 420);
      this.ctx.fill();

      this.ctx.fillStyle = 'rgba(42, 22, 68, 0.8)'; // Overlay darker mountain
      this.ctx.beginPath();
      this.ctx.moveTo(x, 420);
      this.ctx.lineTo(x + 160, 250);
      this.ctx.lineTo(x + 320, 420);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  drawParallaxHills(scrollRatio) {
    const startX = this.camera.x * scrollRatio;
    this.ctx.save();
    this.ctx.translate(startX, 0);

    for (let i = -1; i < 7; i++) {
      const x = i * 180;
      this.ctx.fillStyle = '#0f612d'; // Forest green hill
      this.ctx.beginPath();
      this.ctx.arc(x + 90, 420, 100, Math.PI, 0);
      this.ctx.fill();

      // Mini bushes/trees
      this.ctx.fillStyle = '#1c8845';
      this.ctx.fillRect(x + 30, 310, 16, 20);
      this.ctx.fillStyle = '#0f612d';
      this.ctx.beginPath();
      this.ctx.arc(x + 38, 300, 16, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  drawTilemap() {
    const startCol = Math.floor(this.camera.x / TILE_SIZE);
    const endCol = startCol + Math.ceil(this.camera.width / TILE_SIZE) + 1;

    for (let r = 0; r < this.mapRows; r++) {
      for (let c = startCol; c <= endCol; c++) {
        if (c < 0 || c >= this.mapCols) continue;
        const tileVal = this.tilemap[r][c];
        if (tileVal === 0) continue;

        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        switch (tileVal) {
          case 1: // Dirt
            this.ctx.fillStyle = '#a6542d'; // 16-bit Chocolate clay dirt
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 2: // Grass top cap
            this.ctx.fillStyle = '#a6542d';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#10943a'; // Vibrant green top
            this.ctx.fillRect(x, y, TILE_SIZE, 10);
            this.ctx.fillStyle = '#4ae64a'; // Grass highlight line
            this.ctx.fillRect(x, y, TILE_SIZE, 4);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 3: // 16-Bit Brick (Detailed 3D borders)
            this.ctx.fillStyle = '#d84e1b';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            // 3D bevel shade lines
            this.ctx.fillStyle = '#ff9e7f';
            this.ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, 3);
            this.ctx.fillRect(x + 2, y + 2, 3, TILE_SIZE - 4);
            break;

          case 4: // Question block
          case 5: // Question block
          case 12: // Question block
            this.ctx.fillStyle = '#fcb014'; // Bright yellow orange block
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.lineWidth = 2.5;
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            // question details
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 18px monospace';
            this.ctx.fillText('?', x + 11, y + 23);
            break;

          case 6: // Hit block (empty dark block)
            this.ctx.fillStyle = '#5c3a21';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 7: // Solid Beveled Block (Stairs)
            this.ctx.fillStyle = '#cca064';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 8: // Pipe Top-Left
            this.ctx.fillStyle = '#10943a';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#4ae64a'; // Glow shine
            this.ctx.fillRect(x + 6, y, 6, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 9: // Pipe Top-Right
            this.ctx.fillStyle = '#10943a';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#065c1e'; // Shadow
            this.ctx.fillRect(x + 18, y, TILE_SIZE - 18, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 10: // Pipe Shaft-Left
            this.ctx.fillStyle = '#10943a';
            this.ctx.fillRect(x + 4, y, TILE_SIZE - 4, TILE_SIZE);
            this.ctx.fillStyle = '#4ae64a';
            this.ctx.fillRect(x + 8, y, 6, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x + 4, y, TILE_SIZE - 4, TILE_SIZE);
            break;

          case 11: // Pipe Shaft-Right
            this.ctx.fillStyle = '#10943a';
            this.ctx.fillRect(x, y, TILE_SIZE - 4, TILE_SIZE);
            this.ctx.fillStyle = '#065c1e';
            this.ctx.fillRect(x + 14, y, TILE_SIZE - 18, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE - 4, TILE_SIZE);
            break;

          case 99: // Flagpole rod
            this.ctx.fillStyle = '#e6e6e6';
            this.ctx.fillRect(x + 14, y, 4, TILE_SIZE);
            // draw horizontal moving clear tape at r === 3
            if (r === 3) {
              this.ctx.fillStyle = '#fff';
              this.ctx.fillRect(x - 20, y + 8, 44, 12);
              this.ctx.fillStyle = '#ff0000';
              this.ctx.fillRect(x - 20, y + 10, 44, 2);
            }
            break;
        }
      }
    }
  }

  drawEntities() {
    // 1. Draw Player
    if (this.player.deathTimer > 0 || this.player.invincibilityFrames % 4 < 2) {
      this.ctx.save();
      if (this.player.facing === 'left') {
        this.ctx.translate(this.player.x + this.player.width / 2, this.player.y + this.player.height / 2);
        this.ctx.scale(-1, 1);
        this.ctx.translate(-(this.player.x + this.player.width / 2), -(this.player.y + this.player.height / 2));
      }

      // Detailed 16-bit color palettes
      let colorPalette = ['#e60012', '#0044ff', '#ffbfa5', '#fcb014']; // Vibrant red, deep blue, clean peach skin, gold belt
      if (this.player.state === 'fire') {
        colorPalette = ['#ffffff', '#e60012', '#ffbfa5', '#fcb014']; // Fire white cap/shirt
      }

      // Draw Cap
      this.ctx.fillStyle = colorPalette[0];
      this.ctx.fillRect(this.player.x + 3, this.player.y, this.player.width - 6, 7); // Hat
      this.ctx.fillStyle = '#000000';
      this.ctx.fillRect(this.player.x + this.player.width - 7, this.player.y + 3, 4, 3); // Brim shadow
      
      // Draw Face details (rounded eyes, mustache)
      this.ctx.fillStyle = colorPalette[2];
      this.ctx.fillRect(this.player.x + 5, this.player.y + 7, this.player.width - 10, 8); // Face
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(this.player.x + this.player.width - 8, this.player.y + 9, 2, 3); // Detailed eye
      this.ctx.fillStyle = '#653a00';
      this.ctx.fillRect(this.player.x + this.player.width - 9, this.player.y + 12, 5, 2); // Mustache

      // Draw Shirt & Overalls
      this.ctx.fillStyle = colorPalette[0]; // Shirt
      this.ctx.fillRect(this.player.x + 3, this.player.y + 15, this.player.width - 6, 8);

      // Overalls with straps
      this.ctx.fillStyle = colorPalette[1];
      this.ctx.fillRect(this.player.x + 5, this.player.y + 18, this.player.width - 10, 12);
      // Yellow buttons
      this.ctx.fillStyle = colorPalette[3];
      this.ctx.fillRect(this.player.x + 8, this.player.y + 20, 2, 2);
      this.ctx.fillRect(this.player.x + 16, this.player.y + 20, 2, 2);

      if (this.player.height > 30) {
        // Legs expansion for Super Mario
        this.ctx.fillStyle = colorPalette[1];
        this.ctx.fillRect(this.player.x + 4, this.player.y + 30, this.player.width - 8, 14);
      }

      this.ctx.restore();
    }

    // 2. Draw Enemies
    this.enemies.forEach(e => {
      if (e.type === 'goomba') {
        this.ctx.fillStyle = '#8b5a2b';
        if (e.state === 'squashed') {
          this.ctx.fillRect(e.x, e.y + 22, e.width, 6);
        } else {
          this.ctx.fillRect(e.x + 2, e.y, e.width - 4, 18); // Head
          // Eye highlights
          this.ctx.fillStyle = '#fff';
          this.ctx.fillRect(e.x + 6, e.y + 4, 3, 5);
          this.ctx.fillRect(e.x + 18, e.y + 4, 3, 5);
          this.ctx.fillStyle = '#000';
          this.ctx.fillRect(e.x + 7, e.y + 6, 2, 3);
          this.ctx.fillRect(e.x + 19, e.y + 6, 2, 3);
          // Dark feet
          this.ctx.fillStyle = '#1c1c1c';
          this.ctx.fillRect(e.x + 3 + (e.animFrame * 5), e.y + 24, 7, 4);
          this.ctx.fillRect(e.x + 17 - (e.animFrame * 5), e.y + 24, 7, 4);
        }
      } else if (e.type === 'koopa' || e.type === 'winged_koopa') {
        if (e.state === 'shell' || e.state === 'kicked') {
          this.ctx.fillStyle = '#10943a';
          this.ctx.fillRect(e.x, e.y, e.width, e.height);
          this.ctx.strokeStyle = '#000000';
          this.ctx.strokeRect(e.x, e.y, e.width, e.height);
          // Shell lines
          this.ctx.fillStyle = '#fff';
          this.ctx.fillRect(e.x + 4, e.y + 4, 20, 4);
        } else {
          this.ctx.fillStyle = '#fca044'; // Yellow body
          this.ctx.fillRect(e.x + 6, e.y, 16, 20); // Head/Neck
          this.ctx.fillStyle = '#fff';
          this.ctx.fillRect(e.x + 12, e.y + 4, 4, 6); // Eye
          this.ctx.fillStyle = '#10943a'; // Green shell back
          this.ctx.fillRect(e.x + 2, e.y + 14, 24, 18);
          // Orange feet
          this.ctx.fillStyle = '#fca044';
          this.ctx.fillRect(e.x + 3 + (e.animFrame * 5), e.y + 32, 6, 4);
          this.ctx.fillRect(e.x + 17 - (e.animFrame * 5), e.y + 32, 6, 4);

          // Draw Wings if flying!
          if (e.type === 'winged_koopa') {
            this.ctx.fillStyle = '#ffffff';
            if (e.wingFrame === 0) {
              this.ctx.fillRect(e.x - 10, e.y + 10, 12, 10);
            } else {
              this.ctx.fillRect(e.x - 10, e.y + 4, 12, 10);
            }
          }
        }
      }
    });

    // 3. Draw Powerups
    this.powerups.forEach(p => {
      if (p.type === 'mushroom') {
        this.ctx.fillStyle = '#e60012';
        this.ctx.fillRect(p.x, p.y, p.width, 16);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(p.x + 4, p.y + 4, 6, 6);
        this.ctx.fillRect(p.x + 18, p.y + 4, 6, 6);
        this.ctx.fillStyle = '#ffdfca';
        this.ctx.fillRect(p.x + 8, p.y + 16, 12, 12);
      } else if (p.type === 'fireflower') {
        this.ctx.fillStyle = '#e60012';
        this.ctx.fillRect(p.x + 6, p.y, 16, 16);
        this.ctx.fillStyle = '#ffdf3a';
        this.ctx.fillRect(p.x + 10, p.y + 4, 8, 8);
        this.ctx.fillStyle = '#10943a'; // leaves
        this.ctx.fillRect(p.x + 12, p.y + 16, 4, 12);
      }
    });

    // 4. Draw Projectiles
    this.projectiles.forEach(f => {
      this.ctx.fillStyle = '#ff3300';
      this.ctx.fillRect(f.x, f.y, f.width, f.height);
      this.ctx.fillStyle = '#ffff00';
      this.ctx.fillRect(f.x + 3, f.y + 3, 6, 6);
    });
  }
}

// Start game system with page load check
function initGame() {
  const game = new Game('gameCanvas');

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    game.update(dt);
    game.draw();

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  initGame();
} else {
  window.addEventListener('DOMContentLoaded', initGame);
}
