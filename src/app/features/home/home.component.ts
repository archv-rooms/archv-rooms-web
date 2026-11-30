import { Component, OnInit, OnDestroy, AfterViewInit, ChangeDetectorRef, HostListener, NgZone, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { environment } from '../../../environments/environments';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RevealDirective } from '../../shared/scroll-fx.directive';
import { initHomeFx, HomeFx } from './home-fx';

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

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RevealDirective],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {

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

  // ── Hero: menu de consoles ──
  heroPlats: Platform[] = [];
  platformsFailed = false;

  // ── Estante (cover flow 3D, em loop) ──
  coverBase: Game[] = [];   // jogos reais
  coverGames: Game[] = [];  // lista usada no carrossel (repete se forem poucos)
  coverJump: boolean[] = []; // capas que acabaram de dar a volta (sem animação)
  coverDragging = false;
  private _coverPos = 0;
  private coverPrevOff: number[] = [];
  private coverStartX = 0;
  private coverStartPos = 0;
  private coverLastX = 0;
  private coverLastT = 0;
  private coverVel = 0;
  private coverMoved = false;
  private coverWheelT = 0;
  private readonly coverStep = 170;
  private readonly coverMin = 12; // mínimo de capas para o loop ficar suave
  private stageEl?: HTMLElement;
  private stageRaf = 0;
  private renderRaf = 0;
  private gamesTimer: any;
  private fx?: HomeFx;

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
    private ngZone: NgZone,
    private host: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    this.loadPlatforms();
    this.checkAuth();
  }

  ngAfterViewInit(): void {
    this.ngZone.runOutsideAngular(() => {
      this.fx = initHomeFx(this.host.nativeElement);
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearTimeout(this.gamesTimer);
    cancelAnimationFrame(this.stageRaf);
    cancelAnimationFrame(this.renderRaf);
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
    window.removeEventListener('pointercancel', this.onWinUp);
    this.fx?.destroy();
  }

  private checkAuth(): void {
    this.isLoggedIn = this.authService.isAuthenticated();
    this.isAdmin = this.authService.getUserRole() === 'admin';

    if (this.isLoggedIn) {
      this.userName = this.authService.getUserName();
      const token = this.authService.getToken();
      if (token) {
        // deixa o hero pintar e animar antes de buscar e montar a estante
        this.gamesTimer = setTimeout(() => this.loadGames(token), 400);
        this.loadUnreadCount();
      }
    }
  }

  private loadUnreadCount(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (res) => {
        if (res.success) this.unreadCount = res.data.count;
        this.cdr.detectChanges();
      }
    });
  }

  logout(): void {
    this.fx?.killShelf();
    clearTimeout(this.gamesTimer);
    this.authService.logout();
    this.isLoggedIn = false;
    this.userName = '';
    this.games = [];
    this.coverBase = [];
    this.coverGames = [];
    this.menuOpen = false;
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
    this.platformsFailed = false;

    this.http.get<PlatformsResponse>(`${environment.apiUrl}/platforms`).subscribe({
      next: (res) => {
        if (res.success) {
          this.platforms = res.data.platforms;
          this.totalGames = res.data.totalGames;

          const sorted = [...this.platforms].sort((a, b) => b.count - a.count);
          this.heroPlats = sorted.slice(0, 6);
        } else {
          this.platformsFailed = true;
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('[home] erro ao carregar plataformas:', err);
        this.platformsFailed = true;
        this.cdr.detectChanges();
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
          this.setCover(this.games);
        } else {
          this.gamesError = res.message;
        }
        this.loadingGames = false;
        this.cdr.detectChanges();
        if (res.success) this.setupShelfFx();
      },
      error: (err) => {
        console.error(err);
        this.gamesError = 'Falha ao carregar acervo.';
        this.loadingGames = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Efeito: estante fixa na tela, avança com a rolagem ──
  private setupShelfFx(): void {
    if (!this.fx || this.coverBase.length < 2) return;
    const steps = Math.min(this.coverBase.length - 1, 12);
    requestAnimationFrame(() => {
      this.ngZone.runOutsideAngular(() => {
        this.fx?.shelf(steps, (pos) => {
          this.coverPos = pos;
          this.queueRender();
        });
      });
    });
  }

  // ── Hero: menu de consoles ──
  trackPlat = (_: number, p: Platform) => p.name;

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  openPlatform(p: Platform): void {
    this.router.navigate(['/library'], { queryParams: { console: p.name } });
  }

  // ── Estante: cover flow 3D em loop ──
  private setCover(list: Game[]): void {
    this.coverBase = list;
    let full = list;
    // Poucos jogos: repete a lista para o loop ficar suave
    if (list.length > 1 && list.length < this.coverMin) {
      const reps = Math.ceil(this.coverMin / list.length);
      full = [];
      for (let r = 0; r < reps; r++) full = full.concat(list);
    }
    this.coverGames = full;
    this.coverPrevOff = [];
    this.coverJump = [];
    this.coverPos = 0;
  }

  private mod(a: number, n: number): number {
    return ((a % n) + n) % n;
  }

  // Posição do carrossel. Ao mudar, descobre quais capas deram a volta
  // (pulam de um lado para o outro) para elas não "voarem" pela tela.
  get coverPos(): number {
    return this._coverPos;
  }

  set coverPos(v: number) {
    const old = this._coverPos;
    const n = this.coverGames.length;

    if (this.coverLoop && n && this.coverPrevOff.length === n) {
      const jump: boolean[] = [];
      const prev: number[] = [];
      for (let i = 0; i < n; i++) {
        const now = this.offsetAt(i, v);
        const expected = this.coverPrevOff[i] - (v - old);
        jump.push(Math.abs(now - expected) > 0.01);
        prev.push(now);
      }
      this.coverJump = jump;
      this.coverPrevOff = prev;
    } else {
      this.coverJump = [];
      this.coverPrevOff = n ? this.coverGames.map((_, i) => this.offsetAt(i, v)) : [];
    }

    this._coverPos = v;
  }

  get coverLoop(): boolean {
    return this.coverBase.length > 1;
  }

  get coverTotal(): number {
    return this.coverBase.length;
  }

  get coverIndex(): number {
    const n = this.coverGames.length;
    if (!n) return 0;
    if (this.coverLoop) return this.mod(Math.round(this.coverPos), n);
    return Math.max(0, Math.min(n - 1, Math.round(this.coverPos)));
  }

  // Posição "real" (sem as cópias), usada no contador
  get coverRealIndex(): number {
    const b = this.coverBase.length;
    return b ? this.coverIndex % b : 0;
  }

  get coverCurrent(): Game | undefined {
    return this.coverGames[this.coverIndex];
  }

  get coverCurrentList(): Game[] {
    const g = this.coverCurrent;
    return g ? [g] : [];
  }

  trackGame = (_: number, g: Game) => g.id;
  trackIdx = (i: number) => i;

  // Distância da capa i até o centro, para uma posição pos (com volta no loop)
  private offsetAt(i: number, pos: number): number {
    const raw = i - pos;
    if (!this.coverLoop) return raw;
    const n = this.coverGames.length;
    return this.mod(raw + n / 2, n) - n / 2;
  }

  private coverOffset(i: number): number {
    return this.offsetAt(i, this._coverPos);
  }

  coverTf(i: number): string {
    const o = this.coverOffset(i);
    const a = Math.abs(o);
    const c = Math.max(-1, Math.min(1, o));
    const x = a <= 1 ? o * 78 : Math.sign(o) * (78 + (a - 1) * 34);
    const z = -Math.min(a, 1) * 140 - Math.max(a - 1, 0) * 70;
    const s = 1 - Math.min(a, 2) * 0.07;
    return `translateX(${x.toFixed(2)}%) translateZ(${z.toFixed(1)}px) rotateY(${(-c * 52).toFixed(1)}deg) scale(${s.toFixed(3)})`;
  }

  coverOp(i: number): number {
    const a = Math.abs(this.coverOffset(i));
    if (a > 3.2) return 0;
    if (a > 2.2) return +(3.2 - a).toFixed(2);
    return 1;
  }

  coverZ(i: number): number {
    return 100 - Math.round(Math.abs(this.coverOffset(i)) * 10);
  }

  // Vai para a posição absoluta t (no loop, não limita)
  private coverSnap(t: number): void {
    if (this.coverLoop) {
      this.coverPos = t;
    } else {
      const max = this.coverGames.length - 1;
      this.coverPos = Math.max(0, Math.min(max, t));
    }
  }

  // Vai para a capa i da lista, pelo caminho mais curto
  coverGo(i: number): void {
    const n = this.coverGames.length;
    if (!n) return;
    if (!this.coverLoop) {
      this.coverSnap(i);
      return;
    }
    const d = this.mod(i - this.coverIndex + n / 2, n) - n / 2;
    this.coverPos = Math.round(this.coverPos) + d;
  }

  coverPrev(): void { this.coverSnap(Math.round(this.coverPos) - 1); }
  coverNext(): void { this.coverSnap(Math.round(this.coverPos) + 1); }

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

    let p = this.coverStartPos - dx / this.coverStep;
    if (!this.coverLoop) {
      const max = this.coverGames.length - 1;
      if (p < 0) p = p * 0.35;
      else if (p > max) p = max + (p - max) * 0.35;
    }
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
        this.coverSnap(Math.round(projected));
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
    this.coverSnap(Math.round(this.coverPos) + (e.deltaX > 0 ? 1 : -1));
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