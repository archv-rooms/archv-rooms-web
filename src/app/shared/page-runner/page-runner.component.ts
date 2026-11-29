import { Component, inject, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router
} from '@angular/router';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-page-runner',
  standalone: true,
  template: `
    <div class="bar" [class.on]="visible()" [style.transform]="'scaleX(' + progress() / 100 + ')'" aria-hidden="true"></div>
  `,
  styles: [`
    .bar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 9998; height: 3px;
      pointer-events: none; opacity: 0; transform-origin: 0 50%; transform: scaleX(0);
      background: #fff; box-shadow: 0 2px 0 #4c1d95;
      transition: transform .25s ease-out, opacity .3s ease;
    }
    .bar.on { opacity: 1; }
  `]
})
export class PageRunnerComponent implements OnDestroy {
  private router = inject(Router);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  visible = signal(false);
  progress = signal(0);

  private first = true;
  private active = false;
  private trickle: any;
  private hideTimer: any;
  private resetTimer: any;
  private sub?: Subscription;

  constructor() {
    if (!this.isBrowser) return;

    this.sub = this.router.events.subscribe(e => {
      if (e instanceof NavigationStart) this.start(e.url);
      else if (
        e instanceof NavigationEnd ||
        e instanceof NavigationCancel ||
        e instanceof NavigationError
      ) this.finish();
    });
  }

  private start(url: string): void {
    // não anima o carregamento inicial do site
    if (this.first) { this.first = false; return; }

    const clean = (u: string) => u.split(/[?#]/)[0];
    if (clean(url) === clean(this.router.url)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    this.clearTimers();
    this.active = true;
    this.progress.set(0);
    this.visible.set(true);

    // sobe rápido no começo e desacelera perto de 90%
    this.trickle = setInterval(() => {
      const p = this.progress();
      this.progress.set(p + (90 - p) * 0.12);
    }, 120);
    setTimeout(() => this.active && this.progress.set(25), 20);
  }

  private finish(): void {
    if (!this.active) return;
    this.active = false;
    clearInterval(this.trickle);

    this.progress.set(100);
    this.hideTimer = setTimeout(() => this.visible.set(false), 220);
    this.resetTimer = setTimeout(() => this.progress.set(0), 560);
  }

  private clearTimers(): void {
    clearInterval(this.trickle);
    clearTimeout(this.hideTimer);
    clearTimeout(this.resetTimer);
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.sub?.unsubscribe();
  }
}