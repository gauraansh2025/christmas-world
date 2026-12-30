import {
  AudioSettings,
  GameHUDState,
  GraphicsQuality,
  MAP_MARKERS,
  TimeOfDayPreset,
  WeatherPreset,
  WORLD_CONFIG,
} from '../types';

export interface GameUICallbacks {
  onPlay: () => void;
  onResume: () => void;
  onRestartMenu: () => void;
  onSetGraphics: (q: GraphicsQuality) => void;
  onSetTime: (t: TimeOfDayPreset) => void;
  onSetWeather: (w: WeatherPreset) => void;
  onSetAudio: (a: Partial<AudioSettings>) => void;
  onImportPlayer: (file: File) => void;
  onImportSUV: (file: File) => void;
  onCloseSantaModal: () => void;
  onTogglePause: () => void;
}

type ActiveDrawer = 'none' | 'settings' | 'assets' | 'inventory' | 'map';

export class GameUI {
  private root: HTMLElement;
  private drawer: ActiveDrawer = 'none';
  private graphics: GraphicsQuality = 'high';
  private audio: AudioSettings = { master: 0.72, music: 0.45, sfx: 0.75, ambience: 0.52, muted: false };
  private miniCanvas: HTMLCanvasElement | null = null;
  private bigMapCanvas: HTMLCanvasElement | null = null;
  private lastKeySignature = '';

  constructor(private container: HTMLElement, private cb: GameUICallbacks) {
    this.root = container;
  }

  public toggleDrawer(d: ActiveDrawer): void {
    this.drawer = this.drawer === d ? 'none' : d;
    this.lastKeySignature = ''; // force re-render
  }

  public closeDrawers(): void {
    if (this.drawer !== 'none') {
      this.drawer = 'none';
      this.lastKeySignature = '';
    }
  }

  public hasOpenDrawer(): boolean {
    return this.drawer !== 'none';
  }

  private drawMapToCanvas(canvas: HTMLCanvasElement, s: GameHUDState, detailed: boolean): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const worldSpan = 340;
    const scale = w / worldSpan;
    const cx = w / 2;
    const cy = h / 2;
    const toMX = (wx: number) => cx + wx * scale;
    const toMY = (wz: number) => cy + wz * scale;

    // Snowy ground background
    ctx.fillStyle = '#182436';
    ctx.fillRect(0, 0, w, h);

    // Forest ring tint
    ctx.fillStyle = '#142c28';
    ctx.fillRect(toMX(-165), toMY(-100), 80 * scale, 220 * scale);
    ctx.fillRect(toMX(-110), toMY(92), 210 * scale, 75 * scale);

    // Frozen Lake
    ctx.fillStyle = '#3f7ea3';
    ctx.beginPath();
    ctx.ellipse(
      toMX(WORLD_CONFIG.lakeCenterX),
      toMY(WORLD_CONFIG.lakeCenterZ),
      WORLD_CONFIG.lakeRadiusX * scale,
      WORLD_CONFIG.lakeRadiusZ * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Central Town Square plaza
    ctx.fillStyle = '#3c4654';
    ctx.fillRect(toMX(-22), toMY(-22), 44 * scale, 44 * scale);

    // Christmas Market
    ctx.fillStyle = '#5e2c30';
    ctx.fillRect(toMX(-70), toMY(-22), 28 * scale, 44 * scale);

    // Road Grid
    ctx.strokeStyle = '#6c798c';
    ctx.lineWidth = Math.max(3, 10 * scale);
    for (const r of WORLD_CONFIG.roadCoords) {
      ctx.beginPath();
      ctx.moveTo(toMX(r), toMY(-85));
      ctx.lineTo(toMX(r), toMY(85));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toMX(-85), toMY(r));
      ctx.lineTo(toMX(85), toMY(r));
      ctx.stroke();
    }
    // Bridge road & Mountain viewpoint ramp
    ctx.beginPath();
    ctx.moveTo(toMX(80), toMY(32));
    ctx.lineTo(toMX(122), toMY(32));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(toMX(0), toMY(-80));
    ctx.lineTo(toMX(0), toMY(-146));
    ctx.stroke();

    // Chaiwala highlight dot (amber)
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(toMX(WORLD_CONFIG.chaiwalaPos.x), toMY(WORLD_CONFIG.chaiwalaPos.z), detailed ? 6 : 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Giant Tree dot (green/gold)
    ctx.fillStyle = '#3fe07d';
    ctx.beginPath();
    ctx.arc(toMX(0), toMY(0), detailed ? 7 : 4, 0, Math.PI * 2);
    ctx.fill();

    // SUV marker (blue square)
    ctx.fillStyle = '#68b5ff';
    ctx.fillRect(toMX(s.suvX) - (detailed ? 5 : 3), toMY(s.suvZ) - (detailed ? 5 : 3), detailed ? 10 : 6, detailed ? 10 : 6);

    // Santa live marker (pulsing crimson dot)
    ctx.fillStyle = '#ff3d4d';
    ctx.beginPath();
    ctx.arc(toMX(s.santaX), toMY(s.santaZ), detailed ? 6 : 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (detailed) {
      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillStyle = '#fff3db';
      ctx.textAlign = 'center';
      for (const m of MAP_MARKERS) {
        ctx.fillText(m.name, toMX(m.x), toMY(m.z) - 9);
      }
    }

    // Player directional triangle
    const px = toMX(s.playerX);
    const py = toMY(s.playerZ);
    const yaw = s.inVehicle ? s.suvYaw : s.playerYaw;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  public render(s: GameHUDState): void {
    // Structural key signature so we don't rebuild DOM every frame (keeps sliders/buttons buttery smooth!)
    const sig = [
      s.phase,
      this.drawer,
      s.inVehicle,
      s.locationName,
      s.timeOfDay,
      s.weather,
      s.prompt?.key || '',
      s.prompt?.label || '',
      s.gifts.length,
      s.chaiCount,
      s.playerModelStatus,
      s.suvModelStatus,
      s.santaSpeech || '',
      s.chaiwalaSpeech || '',
      s.santaModal.open,
      s.chaiToast.open,
      this.graphics,
      this.audio.muted,
    ].join('|');

    if (sig !== this.lastKeySignature) {
      this.lastKeySignature = sig;
      this.rebuildDOM(s);
    }

    // Update live numeric elements without destroying DOM
    const speedEl = this.root.querySelector('#cw-speed-num');
    if (speedEl) speedEl.textContent = String(Math.round(Math.abs(s.speedKmh)));
    const gearEl = this.root.querySelector('#cw-gear-num');
    if (gearEl) gearEl.textContent = s.gear;
    const rpmEl = this.root.querySelector('#cw-rpm-fill') as HTMLElement | null;
    if (rpmEl) rpmEl.style.width = `${Math.min(100, Math.round(s.rpmRatio * 100))}%`;
    const hlEl = this.root.querySelector('#cw-hl-badge');
    if (hlEl) hlEl.className = s.headlightsOn ? 'cw-badge-on' : '';
    const blEl = this.root.querySelector('#cw-bl-badge');
    if (blEl) blEl.className = s.brakeLightsOn ? 'cw-badge-on' : '';
    const fpsEl = this.root.querySelector('#cw-fps');
    if (fpsEl) fpsEl.textContent = `${s.fps} FPS`;

    if (this.miniCanvas) this.drawMapToCanvas(this.miniCanvas, s, false);
    if (this.bigMapCanvas) this.drawMapToCanvas(this.bigMapCanvas, s, true);
  }

  private rebuildDOM(s: GameHUDState): void {
    const parts: string[] = [];

    if (s.phase === 'menu') {
      parts.push(`
        <div class="cw-menu-overlay" id="main-menu">
          <div class="cw-menu-card">
            <div class="cw-brand-kicker">Open-World Winter Edition</div>
            <h1 class="cw-brand-title">CHRISTMAS WORLD</h1>
            <p class="cw-brand-sub">
              Explore a snow-blanketed winter town with a Christmas market, furnished homes, frozen lake &amp; mountain viewpoint. Drive your SUV, meet Santa Claus for a gift, and enjoy FREE hot chai at the Indian Chaiwala stall.
            </p>
            <div class="cw-btn-stack">
              <button class="cw-btn cw-btn-primary" id="btn-play">Play Christmas World</button>
              <button class="cw-btn" id="btn-menu-assets">Import Your Character &amp; SUV Models</button>
              <button class="cw-btn" id="btn-menu-settings">Graphics, Weather &amp; Audio Settings</button>
            </div>
            <div class="cw-asset-chip-row">
              <div class="cw-asset-line">
                <span>Player Model</span>
                <span class="cw-status-dot">${s.playerModelStatus}</span>
              </div>
              <div class="cw-asset-line">
                <span>SUV Vehicle</span>
                <span class="cw-status-dot">${s.suvModelStatus}</span>
              </div>
            </div>
          </div>
        </div>
      `);
    } else {
      // IN-GAME HUD
      parts.push(`
        <div class="cw-panel cw-hud-top-left" id="hud-location">
          <div class="cw-loc-title">${s.locationName}</div>
          <div class="cw-loc-meta">
            <span>${s.clockText}</span>
            <span>•</span>
            <span>${s.weather.replace('_', ' ')}</span>
            <span>•</span>
            <span id="cw-fps">${s.fps} FPS</span>
          </div>
        </div>

        <div class="cw-panel cw-minimap-wrap cw-interactive" id="btn-open-map" title="Open Full Map (M)">
          <canvas id="cw-minimap" class="cw-minimap-canvas" width="240" height="240"></canvas>
          <div class="cw-minimap-legend">
            <span><b style="color:#ff3d4d">●</b> Santa</span>
            <span><b style="color:#ffb347">●</b> Chai</span>
            <span><b style="color:#68b5ff">■</b> SUV</span>
          </div>
        </div>

        <div class="cw-hud-bottom-left cw-interactive">
          <button class="cw-chip-btn" id="btn-hud-inv"><span class="cw-key">I</span> Gifts (${s.gifts.length}) · Chai (${s.chaiCount})</button>
          <button class="cw-chip-btn" id="btn-hud-map"><span class="cw-key">M</span> Map</button>
          <button class="cw-chip-btn" id="btn-hud-settings"><span class="cw-key">O</span> Settings</button>
          <button class="cw-chip-btn" id="btn-hud-pause"><span class="cw-key">ESC</span> Pause</button>
        </div>

        <div class="cw-control-hint">
          ${s.inVehicle
            ? 'W/S Drive · A/D Steer · Space Brake · L Lights · F Exit SUV · Drag Mouse Camera'
            : 'WASD Move · Shift Sprint · Space Jump · F Enter SUV · E Interact · Drag Mouse Look'}
        </div>
      `);

      if (s.prompt && !s.santaModal.open && !s.isBusyInteraction) {
        parts.push(`
          <div class="cw-panel cw-prompt" id="hud-prompt">
            <div class="cw-prompt-key">${s.prompt.key}</div>
            <div>
              <div class="cw-prompt-text">${s.prompt.label}</div>
              ${s.prompt.sublabel ? `<div class="cw-prompt-sub">${s.prompt.sublabel}</div>` : ''}
            </div>
          </div>
        `);
      }

      if (s.santaSpeech || s.chaiwalaSpeech) {
        const speaker = s.chaiwalaSpeech ? 'Chaiwala' : 'Santa Claus';
        const line = s.chaiwalaSpeech || s.santaSpeech;
        parts.push(`
          <div class="cw-subtitle" id="hud-subtitle">
            <div class="cw-subtitle-speaker">${speaker}</div>
            <div class="cw-subtitle-line">"${line}"</div>
          </div>
        `);
      }

      if (s.inVehicle) {
        parts.push(`
          <div class="cw-panel cw-speedo" id="hud-speedo">
            <div class="cw-speedo-top">
              <div><span class="cw-speed-val" id="cw-speed-num">${Math.round(Math.abs(s.speedKmh))}</span><span class="cw-speed-unit">km/h</span></div>
              <div class="cw-gear" id="cw-gear-num">${s.gear}</div>
            </div>
            <div class="cw-rpm-bar"><div class="cw-rpm-fill" id="cw-rpm-fill" style="width:0%"></div></div>
            <div class="cw-car-badges">
              <span id="cw-hl-badge" class="${s.headlightsOn ? 'cw-badge-on' : ''}">[L] Lights</span>
              <span id="cw-bl-badge" class="${s.brakeLightsOn ? 'cw-badge-on' : ''}">Brake</span>
              <span>[F] Exit</span>
            </div>
          </div>
        `);
      }

      if (s.chaiToast.open) {
        parts.push(`
          <div class="cw-chai-toast" id="chai-toast">
            <div class="cw-chai-title">CHAI RECEIVED!</div>
            <div class="cw-chai-price">PRICE: ₹0 – FREE</div>
          </div>
        `);
      }
    }

    // PAUSE MENU
    if (s.phase === 'paused' && this.drawer === 'none' && !s.santaModal.open) {
      parts.push(`
        <div class="cw-modal-backdrop" id="pause-menu">
          <div class="cw-modal">
            <div class="cw-modal-header"><h2 class="cw-modal-title">Paused</h2></div>
            <button class="cw-btn cw-btn-primary" id="btn-resume">Resume Game</button>
            <button class="cw-btn" id="btn-pause-assets">Import 3D Models (Player / SUV)</button>
            <button class="cw-btn" id="btn-pause-settings">Graphics, Time, Weather &amp; Audio</button>
            <button class="cw-btn" id="btn-pause-inv">Gift Inventory (${s.gifts.length})</button>
            <button class="cw-btn" id="btn-pause-menu">Return to Main Menu</button>
          </div>
        </div>
      `);
    }

    // SANTA GIFT FULL-SCREEN MODAL
    if (s.santaModal.open && s.santaModal.gift) {
      parts.push(`
        <div class="cw-modal-backdrop" id="santa-gift-modal">
          <div class="cw-modal cw-santa-modal">
            <div class="cw-brand-kicker">Christmas Surprise</div>
            <h2 class="cw-santa-title">MERRY CHRISTMAS!</h2>
            <p class="cw-santa-sub">Santa has given you a special Christmas gift!</p>
            <p class="cw-santa-quote">"Ho Ho Ho! Merry Christmas! This special gift is for you. Have a wonderful Christmas!"</p>
            <div class="cw-gift-box">
              <div class="cw-gift-name">${s.santaModal.gift.name}</div>
              <div style="font-size:12px;color:#d6d0c4;margin-top:4px">${s.santaModal.gift.description}</div>
              <div style="font-size:11px;color:#e6b85c;margin-top:6px">Added to Gift Inventory · ${s.santaModal.gift.rarity}</div>
            </div>
            <button class="cw-btn cw-btn-primary" id="btn-close-santa">Thank You, Santa!</button>
          </div>
        </div>
      `);
    }

    // SETTINGS DRAWER
    if (this.drawer === 'settings') {
      parts.push(`
        <div class="cw-modal-backdrop" id="settings-modal">
          <div class="cw-modal">
            <div class="cw-modal-header">
              <h2 class="cw-modal-title">Settings</h2>
              <button class="cw-chip-btn" id="btn-close-drawer">Close</button>
            </div>

            <div class="cw-row-group">
              <span class="cw-label">Graphics Quality</span>
              <div class="cw-seg-row">
                ${(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map(q => `<button class="cw-seg ${this.graphics === q ? 'active' : ''}" data-graphics="${q}">${q.toUpperCase()}</button>`).join('')}
              </div>
            </div>

            <div class="cw-row-group">
              <span class="cw-label">Time of Day</span>
              <div class="cw-seg-row">
                ${(['morning', 'afternoon', 'sunset', 'night'] as TimeOfDayPreset[]).map(t => `<button class="cw-seg ${s.timeOfDay === t ? 'active' : ''}" data-time="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
              </div>
            </div>

            <div class="cw-row-group">
              <span class="cw-label">Weather</span>
              <div class="cw-seg-row">
                ${(['light_snow', 'heavy_snow', 'fog', 'blizzard'] as WeatherPreset[]).map(w => `<button class="cw-seg ${s.weather === w ? 'active' : ''}" data-weather="${w}">${w.replace('_snow', '').replace('_', ' ')}</button>`).join('')}
              </div>
            </div>

            <div class="cw-row-group">
              <span class="cw-label">Audio</span>
              <div class="cw-slider-row"><span>Master</span><input type="range" id="aud-master" min="0" max="1" step="0.05" value="${this.audio.master}"></div>
              <div class="cw-slider-row"><span>Music</span><input type="range" id="aud-music" min="0" max="1" step="0.05" value="${this.audio.music}"></div>
              <div class="cw-slider-row"><span>SFX</span><input type="range" id="aud-sfx" min="0" max="1" step="0.05" value="${this.audio.sfx}"></div>
              <div class="cw-slider-row"><span>Ambience</span><input type="range" id="aud-amb" min="0" max="1" step="0.05" value="${this.audio.ambience}"></div>
              <button class="cw-btn" id="btn-mute-toggle">${this.audio.muted ? 'Unmute Audio' : 'Mute Audio'}</button>
            </div>
          </div>
        </div>
      `);
    }

    // EXACT 3D ASSET IMPORTER DRAWER
    if (this.drawer === 'assets') {
      parts.push(`
        <div class="cw-modal-backdrop" id="assets-modal">
          <div class="cw-modal">
            <div class="cw-modal-header">
              <h2 class="cw-modal-title">Exact 3D Asset Loader</h2>
              <button class="cw-chip-btn" id="btn-close-drawer">Close</button>
            </div>
            <p style="font-size:13px;color:var(--cw-muted);line-height:1.5">
              Load your exact <strong>.glb, .gltf, .fbx,</strong> or <strong>.obj</strong> models directly into the live game. The engine auto-normalizes scale, grounds feet/wheels, binds animation clips, and detects SUV wheel meshes.
            </p>
            <div class="cw-asset-chip-row">
              <div class="cw-asset-line"><strong>Player Character</strong><span class="cw-status-dot">${s.playerModelStatus}</span></div>
              <label class="cw-btn" style="margin-top:6px" for="file-player">Choose Player 3D File</label>
              <input id="file-player" class="cw-file-input" type="file" accept=".glb,.gltf,.fbx,.obj" />
            </div>
            <div class="cw-asset-chip-row">
              <div class="cw-asset-line"><strong>SUV Vehicle</strong><span class="cw-status-dot">${s.suvModelStatus}</span></div>
              <label class="cw-btn" style="margin-top:6px" for="file-suv">Choose SUV 3D File</label>
              <input id="file-suv" class="cw-file-input" type="file" accept=".glb,.gltf,.fbx,.obj" />
            </div>
            <p style="font-size:11px;color:var(--cw-muted)">Tip: You can also drop them into <code>public/models/player.glb</code> and <code>public/models/suv.glb</code> for automatic startup loading.</p>
          </div>
        </div>
      `);
    }

    // GIFT INVENTORY DRAWER
    if (this.drawer === 'inventory') {
      parts.push(`
        <div class="cw-modal-backdrop" id="inventory-modal">
          <div class="cw-modal">
            <div class="cw-modal-header">
              <h2 class="cw-modal-title">Gift Inventory</h2>
              <button class="cw-chip-btn" id="btn-close-drawer">Close</button>
            </div>
            <div class="cw-gift-list">
              <div class="cw-gift-box">
                <div class="cw-gift-name">Free Masala Chai Cups: ${s.chaiCount}</div>
                <div style="font-size:12px;color:var(--cw-muted)">Served hot &amp; FREE (₹0) by the Indian Chaiwala stall east of Town Square.</div>
              </div>
              ${s.gifts.length === 0
                ? `<div style="font-size:13px;color:var(--cw-muted);padding:12px;text-align:center">No Santa gifts yet! Walk near Santa Claus (red dot on minimap) to receive your special Christmas gift.</div>`
                : s.gifts.map(g => `
                  <div class="cw-gift-box">
                    <div class="cw-gift-name">${g.name} <span style="font-size:11px;color:#fff">(${g.rarity})</span></div>
                    <div style="font-size:12px;color:#e3ddd1">${g.description}</div>
                    <div style="font-size:11px;color:var(--cw-muted);margin-top:4px">From ${g.from} · ${g.receivedAt}</div>
                  </div>
                `).join('')}
            </div>
          </div>
        </div>
      `);
    }

    // FULLSCREEN MAP DRAWER
    if (this.drawer === 'map') {
      parts.push(`
        <div class="cw-modal-backdrop" id="map-modal">
          <div class="cw-modal" style="max-width:620px">
            <div class="cw-modal-header">
              <h2 class="cw-modal-title">Christmas World Map</h2>
              <button class="cw-chip-btn" id="btn-close-drawer">Close (M)</button>
            </div>
            <canvas id="cw-bigmap" class="cw-bigmap-canvas" width="600" height="600"></canvas>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--cw-muted)">
              <span>▲ You</span>
              <span><b style="color:#ff3d4d">●</b> Santa Claus</span>
              <span><b style="color:#ffb347">●</b> Chaiwala (₹0)</span>
              <span><b style="color:#68b5ff">■</b> Your SUV</span>
              <span><b style="color:#3fe07d">●</b> Giant Tree</span>
            </div>
          </div>
        </div>
      `);
    }

    this.root.innerHTML = parts.join('');
    this.miniCanvas = this.root.querySelector('#cw-minimap');
    this.bigMapCanvas = this.root.querySelector('#cw-bigmap');
    this.bindEvents();
  }

  private bindEvents(): void {
    const q = (id: string) => this.root.querySelector(id);

    q('#btn-play')?.addEventListener('click', () => { this.drawer = 'none'; this.cb.onPlay(); });
    q('#btn-resume')?.addEventListener('click', () => { this.drawer = 'none'; this.cb.onResume(); });
    q('#btn-pause-menu')?.addEventListener('click', () => { this.drawer = 'none'; this.cb.onRestartMenu(); });
    q('#btn-menu-assets')?.addEventListener('click', () => this.toggleDrawer('assets'));
    q('#btn-pause-assets')?.addEventListener('click', () => this.toggleDrawer('assets'));
    q('#btn-menu-settings')?.addEventListener('click', () => this.toggleDrawer('settings'));
    q('#btn-pause-settings')?.addEventListener('click', () => this.toggleDrawer('settings'));
    q('#btn-hud-settings')?.addEventListener('click', () => this.toggleDrawer('settings'));
    q('#btn-hud-inv')?.addEventListener('click', () => this.toggleDrawer('inventory'));
    q('#btn-pause-inv')?.addEventListener('click', () => this.toggleDrawer('inventory'));
    q('#btn-hud-map')?.addEventListener('click', () => this.toggleDrawer('map'));
    q('#btn-open-map')?.addEventListener('click', () => this.toggleDrawer('map'));
    q('#btn-hud-pause')?.addEventListener('click', () => this.cb.onTogglePause());
    q('#btn-close-drawer')?.addEventListener('click', () => this.closeDrawers());
    q('#btn-close-santa')?.addEventListener('click', () => this.cb.onCloseSantaModal());

    this.root.querySelectorAll('[data-graphics]').forEach((el) => {
      el.addEventListener('click', () => {
        this.graphics = (el as HTMLElement).dataset.graphics as GraphicsQuality;
        this.cb.onSetGraphics(this.graphics);
        this.lastKeySignature = '';
      });
    });
    this.root.querySelectorAll('[data-time]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onSetTime((el as HTMLElement).dataset.time as TimeOfDayPreset);
      });
    });
    this.root.querySelectorAll('[data-weather]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onSetWeather((el as HTMLElement).dataset.weather as WeatherPreset);
      });
    });

    const bindSlider = (id: string, key: keyof AudioSettings) => {
      const inp = q(id) as HTMLInputElement | null;
      inp?.addEventListener('input', () => {
        const val = parseFloat(inp.value);
        this.audio = { ...this.audio, [key]: val };
        this.cb.onSetAudio({ [key]: val });
      });
    };
    bindSlider('#aud-master', 'master');
    bindSlider('#aud-music', 'music');
    bindSlider('#aud-sfx', 'sfx');
    bindSlider('#aud-amb', 'ambience');

    q('#btn-mute-toggle')?.addEventListener('click', () => {
      this.audio.muted = !this.audio.muted;
      this.cb.onSetAudio({ muted: this.audio.muted });
      this.lastKeySignature = '';
    });

    const fp = q('#file-player') as HTMLInputElement | null;
    fp?.addEventListener('change', () => {
      const f = fp.files?.[0];
      if (f) this.cb.onImportPlayer(f);
    });
    const fs = q('#file-suv') as HTMLInputElement | null;
    fs?.addEventListener('change', () => {
      const f = fs.files?.[0];
      if (f) this.cb.onImportSUV(f);
    });
  }
}
