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

  // ── Hero: capa que quebra e se conserta ──
  private _arcItems: ArcItem[] = [];
  heroIndex = 0;
  heroPaused = false;
  private heroTimer: any;
  private _hf: { k: string; it: ArcItem }[] = [];
  // o tamanho precisa ser igual ao $strips do SCSS
  readonly strips = Array.from({ length: 14 });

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
    this.startHero();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearInterval(this.heroTimer);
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

  // ── Hero ──
  private buildArc(): void {
    if (this.isLoggedIn && this.games.length > 0) {
      this._arcItems = this.games.slice(0, 6).map(g => ({ title: g.title, sub: g.console, image: g.image, game: g }));
    } else {
      this._arcItems = this.platforms.slice(0, 6).map(p => ({ title: p.name, sub: `${p.count} títulos`, image: '' }));
    }
    if (this.heroIndex >= this._arcItems.length) this.heroIndex = 0;
  }

  get arcItems(): ArcItem[] {
    return this._arcItems;
  }

  get heroGame(): ArcItem | null {
    const list = this._arcItems;
    return list[this.heroIndex] ?? list[0] ?? null;
  }

  // lista de 1 item com chave nova a cada jogo: o Angular recria o bloco e a animação recomeça
  get heroFeat(): { k: string; it: ArcItem }[] {
    const it = this.heroGame;
    if (!it) return this._hf.length ? (this._hf = []) : this._hf;
    const k = `${this.heroIndex}-${it.title}`;
    if (this._hf[0]?.k !== k) this._hf = [{ k, it }];
    return this._hf;
  }

  trackHero = (_: number, f: { k: string }) => f.k;

  get heroNum(): string {
    const n = this._arcItems.length;
    return `${String(this.heroIndex + 1).padStart(2, '0')}/${String(n).padStart(2, '0')}`;
  }

  heroBg(url: string): string {
    return url ? `url(${JSON.stringify(url)})` : 'none';
  }

  startHero(): void {
    if (typeof window === 'undefined') return;
    clearInterval(this.heroTimer);
    this.heroTimer = setInterval(() => {
      if (!this.heroPaused) this.heroNext(false);
    }, 5200);
  }

  heroNext(restart = true): void {
    const n = this._arcItems.length;
    if (n < 2) return;
    this.heroIndex = (this.heroIndex + 1) % n;
    this.cdr.detectChanges();
    if (restart) this.startHero();
  }

  heroOpen(): void {
    const g = this.heroGame?.game;
    if (g) this.onGameClick(g);
    else this.navigate('/library');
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