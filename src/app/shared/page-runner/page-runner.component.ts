import { Component, inject, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationStart, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';

// ── Sprite 10x10 (# = branco, k = olho roxo escuro) ──
const COLORS: Record<string, string> = { '#': '#ffffff', k: '#1b0d3f' };

const FRAME_A = [
  '...####...',
  '..######..',
  '.########.',
  '.##k##k##.',
  '.##k##k##.',
  '.########.',
  '.########.',
  '..######..',
  '..##..##..',
  '..##..##..',
];

const FRAME_B = [
  '...####...',
  '..######..',
  '.########.',
  '.##k##k##.',
  '.##k##k##.',
  '.########.',
  '.########.',
  '..######..',
  '...####...',
  '...####...',
];

const toRects = (rows: string[]) =>
  rows.flatMap((row, y) =>
    [...row].map((c, x) => ({ x, y, fill: COLORS[c] })).filter(r => r.fill)
  );

@Component({
  selector: 'app-page-runner',
  standalone: true,
  template: `
    @if (running()) {
      <div class="pt" aria-hidden="true">
        <div class="curtain"></div>
        <div class="runner">
          <svg viewBox="0 0 10 10" shape-rendering="crispEdges">
            <g class="f f1">
              @for (r of frameA; track $index) {
                <rect [attr.x]="r.x" [attr.y]="r.y" width="1" height="1" [attr.fill]="r.fill" />
              }
            </g>
            <g class="f f2">
              @for (r of frameB; track $index) {
                <rect [attr.x]="r.x" [attr.y]="r.y" width="1" height="1" [attr.fill]="r.fill" />
              }
            </g>
          </svg>
        </div>
      </div>
    }
  `,
  styles: [`
    .pt { position: fixed; inset: 0; z-index: 9998; pointer-events: none; overflow: hidden; }

    .curtain {
      position: absolute; inset: 0; background: #8b5cf6;
      animation: wipeIn .45s steps(12, end) both, wipeOut .4s steps(8, end) .5s forwards;
    }

    .runner {
      position: absolute; left: 0; bottom: 12vh; width: 80px; height: 80px;
      animation: run .45s steps(12, end) both, runOut .4s steps(8, end) .5s forwards;
    }
    .runner svg { width: 100%; height: 100%; display: block; animation: bob .16s steps(2, end) infinite; }

    .f1 { animation: f1 .24s steps(1, end) infinite; }
    .f2 { animation: f2 .24s steps(1, end) infinite; }

    @keyframes wipeIn  { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
    @keyframes wipeOut { from { clip-path: inset(0 0 0 0); }    to { clip-path: inset(0 0 0 100%); } }
    @keyframes run     { from { transform: translateX(-80px); } to { transform: translateX(calc(100vw - 80px)); } }
    @keyframes runOut  { from { transform: translateX(calc(100vw - 80px)); } to { transform: translateX(100vw); } }
    @keyframes bob     { 50% { transform: translateY(-6px); } }
    @keyframes f1      { 0% { opacity: 1; } 50% { opacity: 0; } }
    @keyframes f2      { 0% { opacity: 0; } 50% { opacity: 1; } }
  `]
})
export class PageRunnerComponent implements OnDestroy {
  private router = inject(Router);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  running = signal(false);
  frameA = toRects(FRAME_A);
  frameB = toRects(FRAME_B);

  private first = true;
  private timer: any;
  private sub?: Subscription;

  constructor() {
    if (!this.isBrowser) return;
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationStart => e instanceof NavigationStart))
      .subscribe(e => this.play(e.url));
  }

  private play(url: string): void {
    // não anima o carregamento inicial do site
    if (this.first) { this.first = false; return; }
    if (this.running()) return;

    const clean = (u: string) => u.split(/[?#]/)[0];
    if (clean(url) === clean(this.router.url)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    this.running.set(true);
    this.timer = setTimeout(() => this.running.set(false), 1000);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.sub?.unsubscribe();
  }
}