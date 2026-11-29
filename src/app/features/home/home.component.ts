import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener, NgZone, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { environment } from '../../../environments/environments';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RevealDirective } from '../../shared/scroll-fx.directive';

interface Game {
  id: number;
  title: string;
  console: string;
  image: string;
}

interface Platform {
  name: string;
  count: number;
  pct: number;
}

interface PlatformsResponse {
  success: boolean;
  data: {
    platforms: Platform[];
    totalGames: number;
    totalPlatforms: number;
  };
}

interface ArcItem {
  title: string;
  sub: string;
  image: string;
  game?: Game;
}

type ArcFeat = ArcItem & { k: string };

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RevealDirective],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, OnDestroy {

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  unreadCount = 0;

  menuOpen = false;

  games: Game[] = [];
  loadingGames = false;
  gamesError = '';

  platforms: Platform[] = [];
  totalGames = 0;

  // ── Fliperama ──
  arcIndex = 0;
  arcPaused = false;
  arcZooming = false;
  private arcNonce = 0;
  private arcTimer: any;
  private readonly arcDelay = 3500;
  private arcEl?: HTMLElement;
  private arcRaf = 0;
  private arcPt = { x: 0, y: 0 };

  private _arcItems: ArcItem[] = [];
  private _arcFeat: ArcFeat[] = [];
  private _arcFeatKey = '';

  // ── Estante (cover flow 3D) ──
  coverGames: Game[] = [];
  coverPos = 0;
  coverDragging = false;
  private coverStartX = 0;
  private coverStartPos = 0;
  private coverLastX = 0;
  private coverLastT = 0;
  private coverVel = 0;
  private coverMoved = false;
  private coverWheelT = 0;
  private readonly coverStep = 170;
  private stageEl?: HTMLElement;
  private stageRaf = 0;
  private renderRaf = 0;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  @ViewChild('arc') set arcRef(ref: ElementRef<HTMLElement> | undefined) {
    if (ref) this.bindArc(ref.nativeElement);
  }
  @ViewChild('stage') set stageRef(ref: ElementRef<HTMLElement> | undefined) {
    if (ref) this.bindStage(ref.nativeElement);
  }

  constructor(
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
    private notificationService: NotificationService,
    private ngZone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadPlatforms();
    this.checkAuth();
    this.startArc();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearInterval(this.arcTimer);
    cancelAnimationFrame(this.arcRaf);
    cancelAnimationFrame(this.stageRaf);
    cancelAnimationFrame(this.renderRaf);
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
    window.removeEventListener('pointercancel', this.onWinUp);
  }

  private checkAuth(): void {
    this.isLoggedIn = this.authService.isAuthenticated();
    this.isAdmin = this.authService.getUserRole() === 'admin';

    if (this.isLoggedIn) {
      this.userName = this.authService.getUserName();
      const token = this.authService.getToken();
      if (token) {
        this.loadGames(token);
        this.loadUnreadCount();
      }
    }
  }

  private loadUnreadCount(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (res) => {
        if (res.success) this.unreadCount = res.data.count;
      }
    });
  }

  logout(): void {
    this.authService.logout();
    this.isLoggedIn = false;
    this.userName = '';
    this.games = [];
    this.coverGames = [];
    this.menuOpen = false;
    this.buildArc();
  }

  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  go(path: string): void {
    this.menuOpen = false;
    this.navigate(path);
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  private loadPlatforms(): void {
    this.http.get<PlatformsResponse>(`${environment.apiUrl}/platforms`).subscribe({
      next: (res) => {
        if (res.success) {
          this.platforms = res.data.platforms;
          this.totalGames = res.data.totalGames;
          this.buildArc();
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('[home] erro ao carregar plataformas:', err);
      }
    });
  }

  private loadGames(token: string): void {
    this.loadingGames = true;
    this.gamesError = '';

    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<{
      success: boolean;
      data: { games: Game[] };
      message: string;
    }>(`${environment.apiUrl}/library`, { headers }).subscribe({
      next: (res) => {
        if (res.success) {
          this.games = res.data.games;
          this.coverGames = this.games.slice(0, 12);
          this.coverPos = Math.max(0, Math.floor((this.coverGames.length - 1) / 2));
          this.buildArc();
        } else {
          this.gamesError = res.message;
        }
        this.loadingGames = false;
      },
      error: (err) => {
        console.error(err);
        this.gamesError = 'Falha ao carregar acervo.';
        this.loadingGames = false;
      }
    });
  }

  platformIcon(name: string): 'nes' | 'snes' | 'gb' | 'cart' {
    const n = (name || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (n === 'NES' || n === 'FAMICOM' || n === 'FC') return 'nes';
    if (n === 'SFC' || n === 'SNES' || n === 'SUPERFAMICOM') return 'snes';
    if (n === 'GB' || n === 'GBC' || n === 'GAMEBOY') return 'gb';
    return 'cart';
  }

  // ── Fliperama ──
  private buildArc(): void {
    if (this.isLoggedIn && this.games.length > 0) {
      this._arcItems = this.games.slice(0, 6).map(g => ({ title: g.title, sub: g.console, image: g.image, game: g }));
    } else {
      this._arcItems = this.platforms.slice(0, 6).map(p => ({ title: p.name, sub: `${p.count} títulos`, image: '' }));
    }
    this._arcFeatKey = '';
  }

  private startArc(): void {
    if (typeof window === 'undefined') return;
    clearInterval(this.arcTimer);
    this.ngZone.runOutsideAngular(() => {
      this.arcTimer = setInterval(() => {
        const n = this._arcItems.length;
        if (!this.arcPaused && !this.arcZooming && n > 1) {
          this.arcIndex = (this.arcIndex + 1) % n;
          this.cdr.detectChanges();
        }
      }, this.arcDelay);
    });
  }

  get arcItems(): ArcItem[] {
    return this._arcItems;
  }

  get arcFeatured(): ArcFeat[] {
    const items = this._arcItems;
    if (!items.length) return this._arcFeat.length ? (this._arcFeat = []) : this._arcFeat;
    const i = this.arcIndex % items.length;
    const k = `${i}-${this.arcNonce}-${items.length}`;
    if (k !== this._arcFeatKey) {
      this._arcFeatKey = k;
      this._arcFeat = [{ ...items[i], k }];
    }
    return this._arcFeat;
  }

  trackArc = (_: number, it: { k: string }) => it.k;

  arcActive(i: number): boolean {
    const n = this._arcItems.length;
    return n > 0 && i === this.arcIndex % n;
  }

  arcSelect(i: number): void {
    this.arcIndex = i;
  }

  // clique na tela: ficha, câmera, pixels, boot, CRT desliga e abre
  async arcOpen(): Promise<void> {
    if (this.arcZooming) return;

    const el = this.arcEl;
    const cab = el?.querySelector('.cab') as HTMLElement | null;
    const crt = el?.querySelector('.crt') as HTMLElement | null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || !cab || !crt || reduced) { this.arcGo(); return; }

    this.arcZooming = true;
    this.arcPaused = true;

    const it = this.arcFeatured[0];
    const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
    const mk = (css: Partial<CSSStyleDeclaration>, text = ''): HTMLElement => {
      const d = document.createElement('div');
      Object.assign(d.style, css);
      if (text) d.textContent = text;
      return d;
    };
    const anim = (n: HTMLElement, kf: Keyframe[], o: KeyframeAnimationOptions) =>
      n.animate(kf, { fill: 'forwards', ...o }).finished;

    let ov: HTMLElement | null = null;
    let grid: HTMLElement | null = null;

    try {
      // ── 1) ficha: slots piscam e o gabinete treme ──
      const blink = [{ opacity: 1 }, { opacity: .15 }, { opacity: 1 }, { opacity: .15 }, { opacity: 1 }];
      el.querySelectorAll('.coin-slot, .coin-txt').forEach(n =>
        (n as HTMLElement).animate(blink, { duration: 380, easing: 'steps(1, end)' })
      );
      await anim(el, [
        { transform: 'translate(0,0)' }, { transform: 'translate(-6px,2px)' },
        { transform: 'translate(5px,-3px)' }, { transform: 'translate(-4px,-2px)' },
        { transform: 'translate(3px,3px)' }, { transform: 'translate(0,0)' }
      ], { duration: 280, fill: 'none' });

      // ── 2) câmera entra na tela ──
      const r = crt.getBoundingClientRect();
      const c = cab.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;

      cab.style.transformOrigin = `${cx - c.left}px ${cy - c.top}px`;
      cab.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(2.2)' }],
        { duration: 750, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }
      );
      document.querySelectorAll('.rh-copy').forEach(n =>
        (n as HTMLElement).animate(
          [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(-60px)' }],
          { duration: 400, easing: 'ease-in', fill: 'forwards' }
        )
      );

      // ── tela de boot (fica por baixo da grade de pixels) ──
      ov = mk({
        position: 'fixed', inset: '0', zIndex: '9998', background: '#06060d',
        overflow: 'hidden', opacity: '0', pointerEvents: 'all'
      });

      const bg = mk({ position: 'absolute', inset: '0', opacity: '.35', transform: 'scale(1.1)' });
      if (it?.image) {
        bg.style.background = `url(${JSON.stringify(it.image)}) center / cover`;
        bg.style.filter = 'blur(16px)';
      }

      const col = mk({
        position: 'absolute', inset: '0', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: '28px', padding: '0 5vw'
      });

      if (it?.image) {
        const img = document.createElement('img');
        img.src = it.image;
        Object.assign(img.style, {
          width: 'clamp(150px, 20vw, 260px)', aspectRatio: '1', objectFit: 'cover',
          border: '4px solid #fff', boxShadow: '8px 8px 0 #4c1d95', imageRendering: 'pixelated'
        });
        img.onerror = () => img.remove();
        col.appendChild(img);
      }

      const title = mk({
        fontFamily: "'VT323', monospace", fontSize: 'clamp(48px, 9vw, 120px)', lineHeight: '.95',
        color: '#fff', textTransform: 'uppercase', textAlign: 'center',
        textShadow: '-5px 0 #ff2bd6, 5px 0 #22e6ff, 0 6px 0 #4c1d95'
      }, it?.title ?? '');

      const label = mk({ fontFamily: "'Press Start 2P', monospace", fontSize: '12px', color: '#c4b5fd' }, 'CARREGANDO_');
      const barBox = mk({ width: 'min(420px, 60vw)', height: '20px', border: '3px solid #fff', padding: '3px' });
      const bar = mk({ width: '100%', height: '100%', background: '#fff', transform: 'scaleX(0)', transformOrigin: '0 50%' });
      barBox.appendChild(bar);
      col.append(title, label, barBox);

      const lines = mk({
        position: 'absolute', inset: '0', pointerEvents: 'none',
        background: 'repeating-linear-gradient(0deg, rgba(0,0,0,.28) 0 2px, transparent 2px 4px)'
      });
      const flash = mk({ position: 'absolute', inset: '0', background: '#fff', opacity: '0' });
      ov.append(bg, col, lines, flash);

      // ── 3) grade de pixels, do centro da tela para fora ──
      const COLS = 16, ROWS = 10;
      grid = mk({
        position: 'fixed', inset: '0', zIndex: '9999', display: 'grid', pointerEvents: 'none',
        gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)`
      });
      const pal = ['#8b5cf6', '#c4b5fd', '#4c1d95', '#ffffff', '#1b0d3f'];
      const tiles: HTMLElement[] = [];
      for (let i = 0; i < COLS * ROWS; i++) {
        const t = mk({ background: pal[(Math.random() * pal.length) | 0], opacity: '0' });
        tiles.push(t);
        grid.appendChild(t);
      }
      const ccx = (cx / vw) * COLS, ccy = (cy / vh) * ROWS;
      const maxD = Math.hypot(Math.max(ccx, COLS - ccx), Math.max(ccy, ROWS - ccy));
      const delayOf = (i: number) => {
        const x = (i % COLS) + .5, y = Math.floor(i / COLS) + .5;
        return (Math.hypot(x - ccx, y - ccy) / maxD) * 420 + Math.random() * 60;
      };

      document.body.append(ov, grid);

      await wait(380);
      await Promise.all(tiles.map((t, i) =>
        anim(t, [{ opacity: 0 }, { opacity: 1 }], { duration: 90, delay: delayOf(i), easing: 'steps(2, end)' })
      ));

      // tudo coberto: mostra o boot por baixo e revela a tela
      ov.style.opacity = '1';
      await Promise.all(tiles.map((t, i) =>
        anim(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, delay: delayOf(i), easing: 'steps(2, end)' })
      ));
      grid.remove();
      grid = null;

      // ── 4) boot: título com glitch + barra enchendo ──
      title.animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-10px) skewX(-6deg)' },
        { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }
      ], { duration: 260, iterations: 3, easing: 'steps(4, end)' });
      label.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, iterations: 3, easing: 'steps(1, end)' });
      await anim(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 850, easing: 'steps(14, end)' });

      // ── 5) CRT desliga numa linha, flash, troca a rota e dissolve ──
      await Promise.all([
        anim(col, [{ transform: 'scale(1,1)', opacity: 1 }, { transform: 'scale(1,.004)', opacity: 1 }], { duration: 240, easing: 'ease-in' }),
        anim(bg, [{ transform: 'scale(1.1)' }, { transform: 'scale(1.1,.004)' }], { duration: 240, easing: 'ease-in' })
      ]);
      await anim(flash, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'none' });

      this.arcGo();
      const done = ov;
      setTimeout(async () => {
        try { await anim(done, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }); } catch {}
        done.remove();
      }, 250);
    } catch {
      // se algo falhar no meio, limpa e abre direto
      ov?.remove();
      grid?.remove();
      this.arcGo();
    }
  }

  // abre a página de fato
  arcGo(): void {
    const it = this.arcFeatured[0];
    if (it?.game) this.onGameClick(it.game);
    else this.navigate('/library');
  }

  private bindArc(el: HTMLElement): void {
    if (this.arcEl === el) return;
    this.arcEl = el;

    this.ngZone.runOutsideAngular(() => {
      el.addEventListener('mouseenter', () => {
        this.arcPaused = true;
        el.classList.add('is-paused');
      });

      el.addEventListener('mousemove', (e: MouseEvent) => {
        this.arcPt.x = e.clientX;
        this.arcPt.y = e.clientY;
        if (this.arcRaf) return;
        this.arcRaf = requestAnimationFrame(() => {
          this.arcRaf = 0;
          const r = el.getBoundingClientRect();
          const x = (this.arcPt.x - r.left) / r.width;
          const y = (this.arcPt.y - r.top) / r.height;
          el.style.setProperty('--jx', ((x - 0.5) * 2).toFixed(2));
          el.style.setProperty('--jy', ((y - 0.5) * 2).toFixed(2));
        });
      });

      el.addEventListener('mouseleave', () => {
        el.style.setProperty('--jx', '0');
        el.style.setProperty('--jy', '0');
        el.classList.remove('is-paused');
        if (this.arcZooming) return;
        this.arcPaused = false;
        this.ngZone.run(() => {
          this.arcNonce++;
          this.startArc();
        });
      });
    });
  }

  // ── Estante: cover flow 3D ──
  get coverIndex(): number {
    const max = this.coverGames.length - 1;
    return Math.max(0, Math.min(max, Math.round(this.coverPos)));
  }

  get coverCurrent(): Game | undefined {
    return this.coverGames[this.coverIndex];
  }

  get coverCurrentList(): Game[] {
    const g = this.coverCurrent;
    return g ? [g] : [];
  }

  trackGame = (_: number, g: Game) => g.id;

  coverTf(i: number): string {
    const o = i - this.coverPos;
    const a = Math.abs(o);
    const c = Math.max(-1, Math.min(1, o));
    const x = a <= 1 ? o * 78 : Math.sign(o) * (78 + (a - 1) * 34);
    const z = -Math.min(a, 1) * 140 - Math.max(a - 1, 0) * 70;
    const s = 1 - Math.min(a, 2) * 0.07;
    return `translateX(${x.toFixed(2)}%) translateZ(${z.toFixed(1)}px) rotateY(${(-c * 52).toFixed(1)}deg) scale(${s.toFixed(3)})`;
  }

  coverOp(i: number): number {
    const a = Math.abs(i - this.coverPos);
    if (a > 3.2) return 0;
    if (a > 2.2) return +(3.2 - a).toFixed(2);
    return 1;
  }

  coverZ(i: number): number {
    return 100 - Math.round(Math.abs(i - this.coverPos) * 10);
  }

  coverGo(i: number): void {
    const max = this.coverGames.length - 1;
    this.coverPos = Math.max(0, Math.min(max, i));
  }

  coverPrev(): void { this.coverGo(this.coverIndex - 1); }
  coverNext(): void { this.coverGo(this.coverIndex + 1); }

  onCoverDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.coverDragging = true;
    this.coverMoved = false;
    this.coverStartX = e.clientX;
    this.coverStartPos = this.coverPos;
    this.coverLastX = e.clientX;
    this.coverLastT = e.timeStamp;
    this.coverVel = 0;

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('pointermove', this.onWinMove);
      window.addEventListener('pointerup', this.onWinUp);
      window.addEventListener('pointercancel', this.onWinUp);
    });
  }

  private onWinMove = (e: PointerEvent): void => {
    if (!this.coverDragging) return;
    const dx = e.clientX - this.coverStartX;
    if (Math.abs(dx) > 6) this.coverMoved = true;

    const max = this.coverGames.length - 1;
    let p = this.coverStartPos - dx / this.coverStep;
    if (p < 0) p = p * 0.35;
    else if (p > max) p = max + (p - max) * 0.35;
    this.coverPos = p;

    const dt = e.timeStamp - this.coverLastT;
    if (dt > 0) this.coverVel = (e.clientX - this.coverLastX) / dt;
    this.coverLastX = e.clientX;
    this.coverLastT = e.timeStamp;

    this.queueRender();
  };

  private onWinUp = (): void => {
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
    window.removeEventListener('pointercancel', this.onWinUp);
    if (!this.coverDragging) return;

    this.ngZone.run(() => {
      this.coverDragging = false;
      if (this.coverMoved) {
        const projected = this.coverPos - (this.coverVel * 160) / this.coverStep;
        this.coverGo(Math.round(projected));
      }
    });
  };

  private queueRender(): void {
    if (this.renderRaf) return;
    this.renderRaf = requestAnimationFrame(() => {
      this.renderRaf = 0;
      this.cdr.detectChanges();
    });
  }

  onCoverClick(i: number): void {
    if (this.coverMoved) return;
    if (i === this.coverIndex) {
      const g = this.coverGames[i];
      if (g) this.onGameClick(g);
    } else {
      this.coverGo(i);
    }
  }

  onCoverWheel(e: WheelEvent): void {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const now = performance.now();
    if (now - this.coverWheelT < 220) return;
    this.coverWheelT = now;
    this.coverGo(this.coverIndex + (e.deltaX > 0 ? 1 : -1));
  }

  onCoverKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.coverPrev(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); this.coverNext(); }
    else if (e.key === 'Enter') {
      const g = this.coverCurrent;
      if (g) this.onGameClick(g);
    }
  }

  private bindStage(el: HTMLElement): void {
    if (this.stageEl === el) return;
    this.stageEl = el;

    let px = 0, py = 0;
    this.ngZone.runOutsideAngular(() => {
      el.addEventListener('mousemove', (e: MouseEvent) => {
        px = e.clientX;
        py = e.clientY;
        if (this.stageRaf) return;
        this.stageRaf = requestAnimationFrame(() => {
          this.stageRaf = 0;
          const r = el.getBoundingClientRect();
          el.style.setProperty('--sx', (((px - r.left) / r.width - 0.5) * 2).toFixed(2));
          el.style.setProperty('--ty', (((py - r.top) / r.height - 0.5) * 2).toFixed(2));
        });
      });

      el.addEventListener('mouseleave', () => {
        el.style.setProperty('--sx', '0');
        el.style.setProperty('--ty', '0');
      });
    });
  }

  // ── Navegação ──
  navigate(path: string): void { this.router.navigate([path]); }

  onInitializeLink(): void {
    this.router.navigate([this.isLoggedIn ? '/library' : '/register']);
  }

  onGameClick(game: Game): void { this.router.navigate(['/rooms', game.id]); }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = 'assets/placeholder-game.png';
  }

  isActive(path: string): boolean { return this.router.url === path; }

  onHomeIconClick(): void {
    this.navigate('/home');
    this.eggClickCount++;
    clearTimeout(this.eggClickTimer);
    if (this.eggClickCount >= 3) {
      this.eggClickCount = 0;
      this.triggerJumpscare();
      return;
    }
    this.eggClickTimer = setTimeout(() => { this.eggClickCount = 0; }, 800);
  }

  triggerJumpscare(): void {
    if (this.jumpscareActive) return;
    this.jumpscareActive = true;
    this.jumpscareTimer = setTimeout(() => { this.dismissJumpscare(); }, 24000);
  }

  dismissJumpscare(): void {
    this.jumpscareActive = false;
    clearTimeout(this.jumpscareTimer);
  }
}