// Defensive sound manager fallback wrapper
const sounds = {
  init() { if (window.sounds) window.sounds.init(); },
  playJump() { if (window.sounds) window.sounds.playJump(); },
  playCoin() { if (window.sounds) window.sounds.playCoin(); },
  playStomp() { if (window.sounds) window.sounds.playStomp(); },
  playPowerup() { if (window.sounds) window.sounds.playPowerup(); },
  playDie() { if (window.sounds) window.sounds.playDie(); },
  playWin() { if (window.sounds) window.sounds.playWin(); },
  playShoot() { if (window.sounds) window.sounds.playShoot(); }
};

// Configuration constants
const TILE_SIZE = 32;
const GRAVITY = 0.5;
const FRICTION = 0.85;
const WALK_SPEED = 0.25;
const RUN_SPEED = 0.45;
const MAX_WALK_SPEED = 3.5;
const MAX_RUN_SPEED = 6.0;
const JUMP_FORCE = -11.0;
const TERMINAL_VELOCITY = 10.0;

class Game {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    // Game state
    this.score = 0;
    this.coins = 0;
    this.lives = 3;
    this.time = 400;
    this.level = 1;
    this.state = 'MENU'; // MENU, PLAYING, GAMEOVER, WIN

    // Controls
    this.keys = {};
    this.camera = { x: 0, y: 0, width: 800, height: 480 };

    // Setup input listeners
    this.setupInput();

    // Game loop timers
    this.lastTime = 0;
    this.timeTimer = 0;

    // Reset/Setup level
    this.resetLevel();
  }

  resetLevel() {
    this.camera.x = 0;
    this.time = 400;
    this.timeTimer = 0;
    
    // Player settings
    this.player = {
      x: TILE_SIZE * 2,
      y: TILE_SIZE * 10,
      vx: 0,
      vy: 0,
      width: 24,
      height: 28,
      isGrounded: false,
      state: 'small', // 'small', 'super', 'fire'
      invincibilityFrames: 0,
      direction: 1, // 1 = right, -1 = left
      isJumping: false,
      jumpTimer: 0,
      isRunning: false,
      facing: 'right',
      frame: 0,
      frameTimer: 0,
      deathTimer: 0,
      crouching: false
    };

    // Arrays of entities
    this.enemies = [];
    this.powerups = [];
    this.projectiles = [];
    this.particles = [];
    this.coinsList = [];

    // Map size
    this.mapCols = 200;
    this.mapRows = 15;
    this.mapWidth = this.mapCols * TILE_SIZE;
    this.mapHeight = this.mapRows * TILE_SIZE;

    // Generate Tilemap
    this.tilemap = [];
    this.generateLevel();
  }

  generateLevel() {
    // Fill with empty space
    for (let r = 0; r < this.mapRows; r++) {
      this.tilemap[r] = new Array(this.mapCols).fill(0);
    }

    // Tile Legend:
    // 0 = air, 1 = solid dirt ground, 2 = top grass, 3 = brick, 4 = question mark block (coin), 
    // 5 = question mark block (mushroom), 6 = block hit/empty, 7 = solid stone block, 
    // 8 = green pipe top-left, 9 = green pipe top-right, 10 = green pipe shaft-left, 11 = green pipe shaft-right
    // 12 = question mark block (fireflower)

    // Draw Ground
    for (let c = 0; c < this.mapCols; c++) {
      // Create holes/gaps in the ground for platforming fun
      if ((c >= 30 && c <= 32) || (c >= 70 && c <= 72) || (c >= 120 && c <= 123) || (c >= 155 && c <= 157)) {
        continue;
      }
      this.tilemap[13][c] = 2; // Grass top
      this.tilemap[14][c] = 1; // Dirt bottom
    }

    // Set Flagpole ending
    const flagCol = 190;
    for (let r = 2; r <= 12; r++) {
      // Flagpole rod
      this.tilemap[r][flagCol] = 99; // Flagpole trigger / sprite
    }
    // Block base for flag
    this.tilemap[12][flagCol] = 7;

    // Add pipes
    this.addPipe(16, 11, 2);
    this.addPipe(42, 10, 3);
    this.addPipe(60, 11, 2);
    this.addPipe(90, 10, 3);
    this.addPipe(110, 11, 2);
    this.addPipe(135, 9, 4);
    this.addPipe(170, 11, 2);

    // Place bricks and question blocks
    // First section
    this.addBrickLine(22, 9, 5);
    this.tilemap[9][24] = 4; // Coin block
    this.tilemap[9][25] = 5; // Mushroom block

    // Second section (overlapping stairs)
    this.tilemap[9][48] = 4;
    this.tilemap[9][49] = 12; // Fire flower block
    this.tilemap[9][50] = 3;
    this.tilemap[5][49] = 4; // High question block

    // Pyramids/Staircases (stone blocks 7)
    this.addStairs(65, 12, 4, true);
    this.addStairs(74, 12, 4, false);

    this.addStairs(140, 12, 5, true);
    this.addStairs(147, 12, 5, false);

    // High brick run
    for (let c = 80; c <= 88; c++) {
      if (c % 2 === 0) {
        this.tilemap[9][c] = 3; // brick
      } else {
        this.tilemap[9][c] = 4; // coin block
      }
    }
    // Mushroom block in high brick run
    this.tilemap[5][84] = 5;

    // Final castle staircase
    this.addStairs(180, 12, 8, true);

    // Populate Enemies
    // Goombas (squashable)
    const goombaCols = [20, 26, 35, 45, 52, 68, 82, 86, 95, 102, 115, 128, 142, 150, 163, 178];
    goombaCols.forEach(col => {
      this.enemies.push({
        x: col * TILE_SIZE,
        y: TILE_SIZE * 12,
        vx: -1,
        vy: 0,
        width: 28,
        height: 28,
        type: 'goomba',
        state: 'walk',
        direction: -1,
        animFrame: 0,
        animTimer: 0
      });
    });

    // Koopas (turn into shells)
    const koopaCols = [38, 55, 78, 105, 131, 148, 167];
    koopaCols.forEach(col => {
      this.enemies.push({
        x: col * TILE_SIZE,
        y: TILE_SIZE * 11.5,
        vx: -0.8,
        vy: 0,
        width: 28,
        height: 36,
        type: 'koopa',
        state: 'walk',
        direction: -1,
        animFrame: 0,
        animTimer: 0,
        shellTimer: 0
      });
    });
  }

  addPipe(col, topRow, height) {
    this.tilemap[topRow][col] = 8;
    this.tilemap[topRow][col + 1] = 9;
    for (let r = topRow + 1; r < 13; r++) {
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
    this.input = {
      left: false,
      right: false,
      jump: false,
      run: false,
      shoot: false
    };

    const handleKey = (e, isPressed) => {
      const code = e.code;
      const key = e.key ? e.key.toLowerCase() : '';

      // Left controls (ArrowLeft, KeyA, a)
      if (code === 'ArrowLeft' || code === 'KeyA' || key === 'arrowleft' || key === 'a') {
        this.input.left = isPressed;
      }
      // Right controls (ArrowRight, KeyD, d)
      if (code === 'ArrowRight' || code === 'KeyD' || key === 'arrowright' || key === 'd') {
        this.input.right = isPressed;
      }
      // Jump/Start controls (Space, KeyZ, z, Enter)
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
      // Shoot controls (KeyX, x)
      if (code === 'KeyX' || key === 'x') {
        this.input.shoot = isPressed;
        if (isPressed && this.state === 'PLAYING' && this.player.state === 'fire') {
          this.shootFireball();
        }
      }
      // Run controls (Shift)
      if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
        this.input.run = isPressed;
      }
    };

    window.addEventListener('keydown', (e) => {
      sounds.init();
      handleKey(e, true);
    });

    window.addEventListener('keyup', (e) => {
      handleKey(e, false);
    });

    // Reset keys on blur to prevent stuck keys
    window.addEventListener('blur', () => {
      this.input.left = false;
      this.input.right = false;
      this.input.jump = false;
      this.input.run = false;
      this.input.shoot = false;
    });

    // Button event listeners
    const startBtn = document.getElementById('btnStartGame');
    const tryAgainBtn = document.getElementById('btnTryAgain');
    const playAgainBtn = document.getElementById('btnPlayAgain');

    if (startBtn) {
      startBtn.addEventListener('click', () => {
        sounds.init();
        this.startGame();
      });
    }
    if (tryAgainBtn) {
      tryAgainBtn.addEventListener('click', () => {
        sounds.init();
        this.startGame();
      });
    }
    if (playAgainBtn) {
      playAgainBtn.addEventListener('click', () => {
        sounds.init();
        this.startGame();
      });
    }

    // Touch controls setup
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
      const doAction = (e) => {
        e.preventDefault();
        sounds.init();
        if (this.state === 'PLAYING' && this.player.state === 'fire') {
          this.shootFireball();
        }
      };
      actionBtn.addEventListener('touchstart', doAction);
      actionBtn.addEventListener('mousedown', doAction);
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
      this.player.jumpTimer = 0.2;
      sounds.playJump();
      
      // Spawn jumping dust particle
      this.createDust(this.player.x + this.player.width/2, this.player.y + this.player.height);
    }
  }

  shootFireball() {
    sounds.playShoot();
    this.projectiles.push({
      x: this.player.facing === 'right' ? this.player.x + this.player.width : this.player.x - 12,
      y: this.player.y + this.player.height/2,
      vx: this.player.facing === 'right' ? 6 : -6,
      vy: 2,
      width: 12,
      height: 12,
      bounceCount: 0
    });
  }

  createDust(x, y, count = 3) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 2,
        vy: -Math.random() * 2,
        color: 'rgba(255,255,255,0.4)',
        size: Math.random() * 4 + 2,
        life: 0.3 + Math.random() * 0.2
      });
    }
  }

  createBrickDebris(x, y) {
    const offsets = [
      { vx: -2, vy: -6 },
      { vx: 2, vy: -6 },
      { vx: -1.5, vy: -3 },
      { vx: 1.5, vy: -3 }
    ];
    offsets.forEach(offset => {
      this.particles.push({
        x: x + TILE_SIZE/2,
        y: y + TILE_SIZE/2,
        vx: offset.vx,
        vy: offset.vy,
        color: '#b84418', // Brick color
        size: 8,
        life: 1.0,
        isGravity: true
      });
    });
  }

  createSparkles(x, y) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        color: '#ffd700',
        size: Math.random() * 3 + 2,
        life: 0.4
      });
    }
  }

  update(dt) {
    if (this.state !== 'PLAYING') return;

    // Invincibility frame decay
    if (this.player.invincibilityFrames > 0) {
      this.player.invincibilityFrames--;
    }

    // Time decay
    this.timeTimer += dt;
    if (this.timeTimer >= 1.0) {
      this.timeTimer = 0;
      this.time--;
      if (this.time <= 0) {
        this.killPlayer();
      }
    }

    // Apply inputs & player physics
    this.updatePlayerMovement(dt);

    // Apply entity updates
    this.updateEntities(dt);

    // Camera following
    this.camera.x = Math.max(this.camera.x, Math.floor(this.player.x - 200));
    this.camera.x = Math.min(this.camera.x, this.mapWidth - this.camera.width);

    // Prevent player from scrolling off left edge
    if (this.player.x < this.camera.x) {
      this.player.x = this.camera.x;
      this.player.vx = 0;
    }

    // Fall in pit check
    if (this.player.y > this.canvas.height) {
      this.killPlayer();
    }

    // Update particles
    this.particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.isGravity) {
        p.vy += GRAVITY;
      }
      p.life -= dt;
    });
    this.particles = this.particles.filter(p => p.life > 0);

    // Update HUD display
    document.getElementById('hudScore').innerText = String(this.score).padStart(6, '0');
    document.getElementById('hudCoins').innerText = String(this.coins).padStart(2, '0');
    document.getElementById('hudLives').innerText = this.lives;
    document.getElementById('hudTime').innerText = String(this.time).padStart(3, '0');
  }

  updatePlayerMovement(dt) {
    if (this.player.deathTimer > 0) {
      this.player.deathTimer -= dt;
      this.player.y += 3; // Drop dead player down screen
      if (this.player.deathTimer <= 0) {
        this.finishDeath();
      }
      return;
    }

    const accel = this.input.run || this.input.shoot ? RUN_SPEED : WALK_SPEED;
    const maxSpeed = this.input.run || this.input.shoot ? MAX_RUN_SPEED : MAX_WALK_SPEED;

    this.player.isRunning = (Math.abs(this.player.vx) > MAX_WALK_SPEED);

    // Left/Right Controls
    if (this.input.left) {
      this.player.vx -= accel;
      this.player.facing = 'left';
      this.player.direction = -1;
    } else if (this.input.right) {
      this.player.vx += accel;
      this.player.facing = 'right';
      this.player.direction = 1;
    } else {
      // Friction
      this.player.vx *= FRICTION;
      if (Math.abs(this.player.vx) < 0.05) this.player.vx = 0;
    }

    // Cap velocity
    if (this.player.vx > maxSpeed) this.player.vx = maxSpeed;
    if (this.player.vx < -maxSpeed) this.player.vx = -maxSpeed;

    // Apply gravity
    this.player.vy += GRAVITY;
    if (this.player.vy > TERMINAL_VELOCITY) this.player.vy = TERMINAL_VELOCITY;

    // Perform sub-pixel/axis physical step with collision check
    this.player.x += this.player.vx;
    this.checkCollisionsX();

    this.player.y += this.player.vy;
    this.checkCollisionsY();

    // Animation frames update
    if (this.player.vx !== 0 && this.player.isGrounded) {
      this.player.frameTimer += dt * Math.abs(this.player.vx) * 2;
      if (this.player.frameTimer > 1) {
        this.player.frame = (this.player.frame + 1) % 3; // 3 frame run cycle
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
      
      // Left/Right collisions with tiles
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
          if (this.player.vy > 0) { // landing
            this.player.y = r * TILE_SIZE - this.player.height;
            this.player.vy = 0;
            this.player.isGrounded = true;
            this.player.isJumping = false;
          } else if (this.player.vy < 0) { // hitting ceiling
            this.player.y = (r + 1) * TILE_SIZE;
            this.player.vy = 0;
            this.handleCeilingHit(c, r);
          }
        } else if (tileVal === 99) { // Flagpole collision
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
    
    // Shattering bricks
    if (tileVal === 3) {
      if (this.player.state !== 'small') {
        this.tilemap[row][col] = 0;
        sounds.playStomp();
        this.createBrickDebris(col * TILE_SIZE, row * TILE_SIZE);
        this.score += 50;
      } else {
        // Just bump brick
        sounds.playStomp();
      }
    } 
    // Hit question blocks
    else if (tileVal === 4 || tileVal === 5 || tileVal === 12) {
      this.tilemap[row][col] = 6; // turn to empty block
      sounds.playStomp();
      this.score += 100;

      if (tileVal === 4) { // Coin block
        this.coins++;
        sounds.playCoin();
        // Coin spawning effect
        this.createSparkles(col * TILE_SIZE + 16, row * TILE_SIZE);
      } else if (tileVal === 5) { // Mushroom block
        sounds.playPowerup();
        this.powerups.push({
          x: col * TILE_SIZE,
          y: row * TILE_SIZE - TILE_SIZE,
          vx: 1.5,
          vy: 0,
          width: 28,
          height: 28,
          type: 'mushroom',
          isGrounded: false
        });
      } else if (tileVal === 12) { // Fireflower block
        sounds.playPowerup();
        this.powerups.push({
          x: col * TILE_SIZE,
          y: row * TILE_SIZE - TILE_SIZE,
          vx: 0,
          vy: 0,
          width: 28,
          height: 28,
          type: 'fireflower',
          isGrounded: true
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
        
        // Horizontal check
        const pLeft = Math.floor(p.x / TILE_SIZE);
        const pRight = Math.floor((p.x + p.width) / TILE_SIZE);
        const pTop = Math.floor(p.y / TILE_SIZE);
        const pBottom = Math.floor((p.y + p.height) / TILE_SIZE);

        for (let r = pTop; r <= pBottom; r++) {
          if (r < 0 || r >= this.mapRows) continue;
          for (let c = pLeft; c <= pRight; c++) {
            if (this.isSolidTile(this.tilemap[r][c])) {
              if (p.vx > 0) {
                p.x = c * TILE_SIZE - p.width;
                p.vx = -p.vx;
              } else if (p.vx < 0) {
                p.x = (c + 1) * TILE_SIZE;
                p.vx = -p.vx;
              }
            }
          }
        }

        p.y += p.vy;
        
        // Vertical check
        const pLeftY = Math.floor(p.x / TILE_SIZE);
        const pRightY = Math.floor((p.x + p.width) / TILE_SIZE);
        const pTopY = Math.floor(p.y / TILE_SIZE);
        const pBottomY = Math.floor((p.y + p.height) / TILE_SIZE);

        for (let r = pTopY; r <= pBottomY; r++) {
          if (r < 0 || r >= this.mapRows) continue;
          for (let c = pLeftY; c <= pRightY; c++) {
            if (this.isSolidTile(this.tilemap[r][c])) {
              if (p.vy > 0) {
                p.y = r * TILE_SIZE - p.height;
                p.vy = 0;
              }
            }
          }
        }
      }

      // Check collision with player
      if (this.checkAABB(this.player, p)) {
        this.collectPowerup(p);
      }
    });
    // Remove collected powerups
    this.powerups = this.powerups.filter(p => !p.collected);

    // 2. Update Projectiles (Fireballs)
    this.projectiles.forEach(f => {
      f.vy += GRAVITY;
      f.x += f.vx;
      
      // Horizontal check
      const fLeft = Math.floor(f.x / TILE_SIZE);
      const fRight = Math.floor((f.x + f.width) / TILE_SIZE);
      const fTop = Math.floor(f.y / TILE_SIZE);
      const fBottom = Math.floor((f.y + f.height) / TILE_SIZE);

      for (let r = fTop; r <= fBottom; r++) {
        if (r < 0 || r >= this.mapRows) continue;
        for (let c = fLeft; c <= fRight; c++) {
          if (this.isSolidTile(this.tilemap[r][c])) {
            f.exploded = true;
          }
        }
      }

      f.y += f.vy;
      
      // Vertical bounce check
      const fLeftY = Math.floor(f.x / TILE_SIZE);
      const fRightY = Math.floor((f.x + f.width) / TILE_SIZE);
      const fTopY = Math.floor(f.y / TILE_SIZE);
      const fBottomY = Math.floor((f.y + f.height) / TILE_SIZE);

      for (let r = fTopY; r <= fBottomY; r++) {
        if (r < 0 || r >= this.mapRows) continue;
        for (let c = fLeftY; c <= fRightY; c++) {
          if (this.isSolidTile(this.tilemap[r][c])) {
            if (f.vy > 0) {
              f.y = r * TILE_SIZE - f.height;
              f.vy = -6; // bounce up
            }
          }
        }
      }

      // Hit enemies check
      this.enemies.forEach(e => {
        if (e.state !== 'squashed' && e.state !== 'kicked' && this.checkAABB(f, e)) {
          f.exploded = true;
          e.state = 'squashed';
          e.vy = -5;
          e.vx = f.vx * 0.5;
          sounds.playStomp();
          this.score += 200;
        }
      });
    });
    // Remove exploded fireballs
    this.projectiles = this.projectiles.filter(f => !f.exploded && f.y < this.canvas.height);

    // 3. Update Enemies
    this.enemies.forEach(e => {
      if (e.state === 'squashed') {
        // Let squashed enemies fly off screen under gravity
        e.vy += GRAVITY;
        e.x += e.vx;
        e.y += e.vy;
        return;
      }

      // Shell mechanics for Koopa
      if (e.state === 'shell') {
        e.vy += GRAVITY;
        e.y += e.vy;
        this.checkEnemyFloorCollision(e);
        e.shellTimer += dt;
        return;
      }

      if (e.state === 'kicked') {
        e.vy += GRAVITY;
        e.x += e.vx;
        this.checkEnemyWallCollision(e);
        e.y += e.vy;
        this.checkEnemyFloorCollision(e);

        // Kicked shell can destroy other enemies!
        this.enemies.forEach(other => {
          if (other !== e && other.state !== 'squashed' && this.checkAABB(e, other)) {
            other.state = 'squashed';
            other.vy = -5;
            other.vx = e.vx * 0.5;
            sounds.playStomp();
            this.score += 200;
          }
        });
        return;
      }

      // Normal walking movement
      e.vy += GRAVITY;
      e.x += e.vx;
      this.checkEnemyWallCollision(e);
      e.y += e.vy;
      this.checkEnemyFloorCollision(e);

      // Animation frame
      e.animTimer += dt * 5;
      if (e.animTimer > 1) {
        e.animFrame = (e.animFrame + 1) % 2;
        e.animTimer = 0;
      }

      // Collsion with player
      if (this.checkAABB(this.player, e) && this.player.deathTimer <= 0) {
        // Stomp check: player is falling onto enemy's top portion
        if (this.player.vy > 0 && this.player.y + this.player.height - this.player.vy <= e.y + 10) {
          this.stompEnemy(e);
        } else {
          this.hurtPlayer();
        }
      }
    });

    // Filter out entities falling off screen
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
            e.direction = -1;
          } else if (e.vx < 0) {
            e.x = (c + 1) * TILE_SIZE;
            e.vx = -e.vx;
            e.direction = 1;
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
    this.player.vy = -7.5; // Bounce player up
    sounds.playStomp();

    if (e.type === 'goomba') {
      e.state = 'squashed';
      e.vy = -3;
      e.vx = 0;
      this.score += 100;
      this.createDust(e.x + 14, e.y + 14, 5);
    } else if (e.type === 'koopa') {
      if (e.state === 'walk') {
        e.state = 'shell';
        e.vx = 0;
        e.vy = 0;
        e.width = 28;
        e.height = 28; // shrinks to shell
        e.y += 8;
        e.shellTimer = 0;
        this.score += 100;
      } else if (e.state === 'shell') {
        // Kick shell
        e.state = 'kicked';
        e.vx = this.player.facing === 'right' ? 8 : -8;
        sounds.playStomp();
      } else if (e.state === 'kicked') {
        // Stop shell
        e.state = 'shell';
        e.vx = 0;
        e.shellTimer = 0;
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
        this.player.height = 42; // grow bigger
      }
    } else if (p.type === 'fireflower') {
      this.player.state = 'fire';
      if (this.player.height === 28) {
        this.player.y -= 14;
        this.player.height = 42;
      }
    }

    this.createSparkles(p.x + 14, p.y + 14);
  }

  hurtPlayer() {
    if (this.player.invincibilityFrames > 0) return;

    if (this.player.state === 'fire') {
      this.player.state = 'super';
      this.player.invincibilityFrames = 60;
      sounds.playDie(); // play mini damage tone
    } else if (this.player.state === 'super') {
      this.player.state = 'small';
      this.player.height = 28;
      this.player.invincibilityFrames = 60;
      sounds.playDie();
    } else {
      this.killPlayer();
    }
  }

  killPlayer() {
    if (this.player.deathTimer > 0) return;
    this.player.deathTimer = 2.0; // 2 seconds death animation
    this.player.vy = -10;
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
    // Clear canvas
    this.ctx.fillStyle = '#5c94fc'; // Retro Sky blue
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Save context for camera transformation
    this.ctx.save();
    this.ctx.translate(-this.camera.x, 0);

    // Draw Background Scenery (Clouds, Mountains, Bushes)
    this.drawDecorations();

    // Draw Tilemap
    this.drawTilemap();

    // Draw Entities
    this.drawEntities();

    // Draw Particles
    this.particles.forEach(p => {
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(p.x, p.y, p.size, p.size);
    });

    // Restore camera matrix
    this.ctx.restore();
  }

  drawDecorations() {
    // Procedural cute 8-bit clouds/hills
    for (let c = 0; c < this.mapCols; c += 15) {
      // Hill / Mountain
      this.ctx.fillStyle = '#00a200';
      this.ctx.beginPath();
      this.ctx.moveTo(c * TILE_SIZE - 64, 13 * TILE_SIZE);
      this.ctx.lineTo(c * TILE_SIZE, 10 * TILE_SIZE);
      this.ctx.lineTo(c * TILE_SIZE + 64, 13 * TILE_SIZE);
      this.ctx.fill();

      // Clouds
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillRect(c * TILE_SIZE + 100, 2 * TILE_SIZE, 80, 20);
      this.ctx.fillRect(c * TILE_SIZE + 120, 2 * TILE_SIZE - 10, 40, 20);
    }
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
            this.ctx.fillStyle = '#b84418';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#782800';
            this.ctx.fillRect(x, y + TILE_SIZE - 4, TILE_SIZE, 4);
            break;

          case 2: // Grass Top
            this.ctx.fillStyle = '#b84418';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#00a200'; // Green cap
            this.ctx.fillRect(x, y, TILE_SIZE, 8);
            this.ctx.fillStyle = '#00e600'; // Light details
            this.ctx.fillRect(x + 4, y, 4, 4);
            this.ctx.fillRect(x + 16, y, 4, 4);
            break;

          case 3: // Brick
            this.ctx.fillStyle = '#b84418';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            // Brick lines
            this.ctx.beginPath();
            this.ctx.moveTo(x, y + 16);
            this.ctx.lineTo(x + TILE_SIZE, y + 16);
            this.ctx.moveTo(x + 16, y);
            this.ctx.lineTo(x + 16, y + 16);
            this.ctx.moveTo(x + 8, y + 16);
            this.ctx.lineTo(x + 8, y + TILE_SIZE);
            this.ctx.moveTo(x + 24, y + 16);
            this.ctx.lineTo(x + 24, y + TILE_SIZE);
            this.ctx.stroke();
            break;

          case 4: // Question Coin
          case 5: // Question Mushroom
          case 12: // Question Flower
            this.ctx.fillStyle = '#fc9838'; // orange block
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            // Draw a quick retro question mark
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = 'bold 16px monospace';
            this.ctx.fillText('?', x + 10, y + 22);
            break;

          case 6: // Hit block (empty brown)
            this.ctx.fillStyle = '#782800';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 7: // Solid Stone Block (Stairs)
            this.ctx.fillStyle = '#fce4a0';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 8: // Pipe top-left
            this.ctx.fillStyle = '#00a200';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#00e600';
            this.ctx.fillRect(x + 4, y, 4, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 9: // Pipe top-right
            this.ctx.fillStyle = '#00a200';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            this.ctx.fillStyle = '#005c00'; // darker shade
            this.ctx.fillRect(x + 20, y, TILE_SIZE - 20, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            break;

          case 10: // Pipe shaft-left
            this.ctx.fillStyle = '#00a200';
            this.ctx.fillRect(x + 4, y, TILE_SIZE - 4, TILE_SIZE);
            this.ctx.fillStyle = '#00e600';
            this.ctx.fillRect(x + 8, y, 4, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x + 4, y, TILE_SIZE - 4, TILE_SIZE);
            break;

          case 11: // Pipe shaft-right
            this.ctx.fillStyle = '#00a200';
            this.ctx.fillRect(x, y, TILE_SIZE - 4, TILE_SIZE);
            this.ctx.fillStyle = '#005c00';
            this.ctx.fillRect(x + 16, y, TILE_SIZE - 20, TILE_SIZE);
            this.ctx.strokeStyle = '#000000';
            this.ctx.strokeRect(x, y, TILE_SIZE - 4, TILE_SIZE);
            break;

          case 99: // Flagpole
            this.ctx.fillStyle = '#ffffff';
            this.ctx.fillRect(x + 14, y, 4, TILE_SIZE);
            // Draw flag at row 3
            if (r === 3) {
              this.ctx.fillStyle = '#ff0000';
              this.ctx.fillRect(x - 12, y, 26, 16);
              // Draw white skull/circle in flag center
              this.ctx.fillStyle = '#ffffff';
              this.ctx.fillRect(x - 4, y + 4, 8, 8);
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
      // Mirror if facing left
      if (this.player.facing === 'left') {
        this.ctx.translate(this.player.x + this.player.width/2, this.player.y + this.player.height/2);
        this.ctx.scale(-1, 1);
        this.ctx.translate(-(this.player.x + this.player.width/2), -(this.player.y + this.player.height/2));
      }

      // Draw custom 8-bit Mario style sprites
      let colorPalette = ['#ff0000', '#0000ff', '#fca044']; // Red hat/shirt, blue overalls, peach skin
      if (this.player.state === 'fire') {
        colorPalette = ['#ffffff', '#ff0000', '#fca044']; // White hat/shirt, red overalls
      }

      this.ctx.fillStyle = colorPalette[0]; // Primary (Red/White)
      this.ctx.fillRect(this.player.x + 4, this.player.y, this.player.width - 8, 6); // Hat
      
      this.ctx.fillStyle = colorPalette[2]; // Peach skin
      this.ctx.fillRect(this.player.x + 6, this.player.y + 6, this.player.width - 12, 8); // Face
      this.ctx.fillStyle = '#000000';
      this.ctx.fillRect(this.player.x + this.player.width - 8, this.player.y + 8, 2, 2); // Eye

      this.ctx.fillStyle = colorPalette[0]; // Shirt
      this.ctx.fillRect(this.player.x + 4, this.player.y + 14, this.player.width - 8, 8);
      
      this.ctx.fillStyle = colorPalette[1]; // Overalls
      this.ctx.fillRect(this.player.x + 6, this.player.y + 18, this.player.width - 12, 10);
      
      if (this.player.height > 28) {
        // Legs extension for Big Mario
        this.ctx.fillRect(this.player.x + 4, this.player.y + 28, this.player.width - 8, 14);
      }

      this.ctx.restore();
    }

    // 2. Draw Enemies
    this.enemies.forEach(e => {
      if (e.type === 'goomba') {
        this.ctx.fillStyle = '#782800'; // Brown body
        if (e.state === 'squashed') {
          this.ctx.fillRect(e.x, e.y + 20, e.width, 8);
        } else {
          this.ctx.fillRect(e.x + 2, e.y, e.width - 4, 18); // Head
          this.ctx.fillStyle = '#fca044'; // Mouth area
          this.ctx.fillRect(e.x + 6, e.y + 18, e.width - 12, 6);
          this.ctx.fillStyle = '#000000'; // Feet
          this.ctx.fillRect(e.x + 2 + (e.animFrame * 4), e.y + 24, 8, 4);
          this.ctx.fillRect(e.x + 18 - (e.animFrame * 4), e.y + 24, 8, 4);
        }
      } else if (e.type === 'koopa') {
        if (e.state === 'shell' || e.state === 'kicked') {
          this.ctx.fillStyle = '#00a200'; // Green shell
          this.ctx.fillRect(e.x, e.y, 28, 28);
          this.ctx.strokeStyle = '#000000';
          this.ctx.strokeRect(e.x, e.y, 28, 28);
        } else {
          this.ctx.fillStyle = '#ffd700'; // Yellow body
          this.ctx.fillRect(e.x + 6, e.y, 16, 20); // Head/neck
          this.ctx.fillStyle = '#00a200'; // Green shell back
          this.ctx.fillRect(e.x + 2, e.y + 12, 24, 20);
          this.ctx.fillStyle = '#ffd700'; // Feet
          this.ctx.fillRect(e.x + 4 + (e.animFrame * 4), e.y + 32, 6, 4);
          this.ctx.fillRect(e.x + 16 - (e.animFrame * 4), e.y + 32, 6, 4);
        }
      }
    });

    // 3. Draw Powerups
    this.powerups.forEach(p => {
      if (p.type === 'mushroom') {
        this.ctx.fillStyle = '#ff0000'; // Red top
        this.ctx.fillRect(p.x, p.y, p.width, 16);
        this.ctx.fillStyle = '#ffffff'; // White spots
        this.ctx.fillRect(p.x + 4, p.y + 4, 6, 6);
        this.ctx.fillRect(p.x + 18, p.y + 4, 6, 6);
        this.ctx.fillStyle = '#fca044'; // Peach stem
        this.ctx.fillRect(p.x + 8, p.y + 16, 12, 12);
      } else if (p.type === 'fireflower') {
        // Animated glowing ring flower
        this.ctx.fillStyle = '#ff0000';
        this.ctx.fillRect(p.x + 6, p.y, 16, 16);
        this.ctx.fillStyle = '#ffd700';
        this.ctx.fillRect(p.x + 10, p.y + 4, 8, 8);
        this.ctx.fillStyle = '#00a200'; // Green leaves
        this.ctx.fillRect(p.x + 12, p.y + 16, 4, 12);
      }
    });

    // 4. Draw Projectiles
    this.projectiles.forEach(f => {
      this.ctx.fillStyle = '#ff4500'; // Orange fire
      this.ctx.fillRect(f.x, f.y, f.width, f.height);
      this.ctx.fillStyle = '#ffd700'; // Yellow core
      this.ctx.fillRect(f.x + 3, f.y + 3, 6, 6);
    });
  }
}

// Start Game system with bulletproof page load state check
function initGame() {
  const game = new Game('gameCanvas');

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1); // cap elapsed time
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
