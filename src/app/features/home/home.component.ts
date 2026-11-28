import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { environment } from '../../../environments/environments';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RevealDirective, TiltDirective, CountUpDirective } from '../../shared/scroll-fx.directive';
import {
  CursorDirective, MagneticDirective, ParallaxDirective, SplitDirective, StarfieldDirective, refreshFx
} from '../../shared/gsap-fx.directive';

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
  imports: [
    CommonModule, RevealDirective, TiltDirective, CountUpDirective,
    CursorDirective, MagneticDirective, ParallaxDirective, SplitDirective, StarfieldDirective
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss', './home.fx.scss']
})
export class HomeComponent implements OnInit, OnDestroy {

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  unreadCount = 0;

  // ── Menu do usuário (topbar) ──
  menuOpen = false;

  // ── Boot ──
  booting = false;
  bootOut = false;
  private bootTimers: any[] = [];

  games: Game[] = [];
  loadingGames = false;
  gamesError = '';

  platforms: Platform[] = [];
  totalGames = 0;

  // ── Fliperama ──
  arcIndex = 0;
  arcPaused = false;
  private arcNonce = 0;
  private arcTimer: any;
  private readonly arcDelay = 3500;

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

  // autoplay da estante
  private coverAuto: any;
  private coverHover = false;
  private coverIdleUntil = 0;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.startBoot();
    this.loadPlatforms();
    this.checkAuth();
    this.startArc();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearInterval(this.arcTimer);
    clearInterval(this.coverAuto);
    this.bootTimers.forEach(clearTimeout);
  }

  // ── Boot (só na primeira visita da sessão) ──
  private startBoot(): void {
    try {
      if (typeof window === 'undefined' || sessionStorage.getItem('archv-boot')) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      sessionStorage.setItem('archv-boot', '1');
    } catch { return; }

    this.booting = true;
    this.bootTimers.push(setTimeout(() => { this.bootOut = true; this.cdr.detectChanges(); }, 1600));
    this.bootTimers.push(setTimeout(() => { this.booting = false; this.cdr.detectChanges(); }, 2100));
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
    clearInterval(this.coverAuto);
  }

  // ── Menu do usuário ──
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
        }
        this.cdr.detectChanges();
        refreshFx();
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
          this.startCoverAuto();
          setTimeout(() => refreshFx(), 0);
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

  // ── Ícone de hardware por plataforma ──
  platformIcon(name: string): 'nes' | 'snes' | 'gb' | 'cart' {
    const n = (name || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (n === 'NES' || n === 'FAMICOM' || n === 'FC') return 'nes';
    if (n === 'SFC' || n === 'SNES' || n === 'SUPERFAMICOM') return 'snes';
    if (n === 'GB' || n === 'GBC' || n === 'GAMEBOY') return 'gb';
    return 'cart';
  }

  // ── Fliperama: troca automática e reação ao mouse ──
  private startArc(): void {
    if (typeof window === 'undefined') return;
    clearInterval(this.arcTimer);
    this.arcTimer = setInterval(() => {
      const n = this.arcItems.length;
      if (!this.arcPaused && n > 1) {
        this.arcIndex = (this.arcIndex + 1) % n;
        this.cdr.detectChanges();
      }
    }, this.arcDelay);
  }

  get arcItems(): ArcItem[] {
    if (this.isLoggedIn && this.games.length > 0) {
      return this.games.slice(0, 6).map(g => ({ title: g.title, sub: g.console, image: g.image, game: g }));
    }
    return this.platforms.slice(0, 6).map(p => ({ title: p.name, sub: `${p.count} títulos`, image: '' }));
  }

  get arcFeatured(): (ArcItem & { k: string })[] {
    const items = this.arcItems;
    if (!items.length) return [];
    const i = this.arcIndex % items.length;
    return [{ ...items[i], k: `${i}-${this.arcNonce}` }];
  }

  trackArc = (_: number, it: { k: string }) => it.k;

  arcActive(i: number): boolean {
    const n = this.arcItems.length;
    return n > 0 && i === this.arcIndex % n;
  }

  arcSelect(i: number): void {
    this.arcIndex = i;
  }

  arcOpen(): void {
    const it = this.arcFeatured[0];
    if (it?.game) this.onGameClick(it.game);
    else this.navigate('/library');
  }

  onArcEnter(): void { this.arcPaused = true; }

  onArcMove(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width;
    const y = (event.clientY - r.top) / r.height;
    el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    el.style.setProperty('--jx', ((x - 0.5) * 2).toFixed(2));
    el.style.setProperty('--jy', ((y - 0.5) * 2).toFixed(2));
  }

  onArcLeave(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement;
    el.style.setProperty('--jx', '0');
    el.style.setProperty('--jy', '0');
    this.arcPaused = false;
    this.arcNonce++;
    this.startArc();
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
    const s = 1 - Math.min(a, 2) * 0.07;           // capas distantes encolhem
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

  coverFilter(i: number): string {
    const a = Math.abs(i - this.coverPos);
    const b = Math.min(a, 1);
    const blur = Math.max(a - 1, 0) * 1.2;          // desfoque só nas bem distantes
    return `brightness(${(1 - b * 0.5).toFixed(2)}) blur(${blur.toFixed(1)}px)`;
  }

  coverGo(i: number): void {
    const max = this.coverGames.length - 1;
    this.coverPos = Math.max(0, Math.min(max, i));
  }

  // autoplay: avança sozinho quando ninguém interage
  private startCoverAuto(): void {
    if (typeof window === 'undefined') return;
    clearInterval(this.coverAuto);
    this.coverAuto = setInterval(() => {
      if (this.coverDragging || this.coverHover || Date.now() < this.coverIdleUntil || this.coverGames.length < 2) return;
      const next = this.coverIndex + 1 >= this.coverGames.length ? 0 : this.coverIndex + 1;
      this.coverGo(next);
      this.cdr.detectChanges();
    }, 4200);
  }

  private coverTouch(): void { this.coverIdleUntil = Date.now() + 6000; }

  coverPrev(): void { this.coverTouch(); this.coverGo(this.coverIndex - 1); }
  coverNext(): void { this.coverTouch(); this.coverGo(this.coverIndex + 1); }

  onCoverDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.coverTouch();
    this.coverDragging = true;
    this.coverMoved = false;
    this.coverStartX = e.clientX;
    this.coverStartPos = this.coverPos;
    this.coverLastX = e.clientX;
    this.coverLastT = e.timeStamp;
    this.coverVel = 0;
  }

  @HostListener('window:pointermove', ['$event'])
  onCoverMove(e: PointerEvent): void {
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
  }

  @HostListener('window:pointerup')
  @HostListener('window:pointercancel')
  onCoverUp(): void {
    if (!this.coverDragging) return;
    this.coverDragging = false;
    if (this.coverMoved) {
      const projected = this.coverPos - (this.coverVel * 160) / this.coverStep;
      this.coverGo(Math.round(projected));
    }
  }

  onCoverClick(i: number): void {
    if (this.coverMoved) return;
    this.coverTouch();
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
    this.coverTouch();
    this.coverGo(this.coverIndex + (e.deltaX > 0 ? 1 : -1));
  }

  onCoverKey(e: KeyboardEvent): void {
    this.coverTouch();
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.coverPrev(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); this.coverNext(); }
    else if (e.key === 'Enter') {
      const g = this.coverCurrent;
      if (g) this.onGameClick(g);
    }
  }

  // inclinação 3D da capa central + parallax da perspectiva
  onCoverHover(e: MouseEvent): void {
    this.coverHover = true;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--sx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(2));
    el.style.setProperty('--ty', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(2));
  }

  onCoverLeave(e: MouseEvent): void {
    this.coverHover = false;
    const el = e.currentTarget as HTMLElement;
    el.style.setProperty('--sx', '0');
    el.style.setProperty('--ty', '0');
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

  // easter egg: 3 cliques rápidos no ícone Home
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