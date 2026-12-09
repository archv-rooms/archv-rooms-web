import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class PixelTransitionService {
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private busy = false;

  /** Use no (click) de um <a href>. Ctrl/Cmd/botão do meio continuam abrindo em nova aba. */
  link(event: MouseEvent, url: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.go(url);
  }

  go(url: string): void {
    if (this.busy) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      void this.router.navigateByUrl(url);
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      void this.router.navigateByUrl(url);
      return;
    }

    this.busy = true;

    const w = document.documentElement.clientWidth;
    const h = window.innerHeight;
    const size = Math.max(32, Math.round(Math.min(w, h) / 16));
    const cols = Math.ceil(w / size);
    const rows = Math.ceil(h / size);
    const total = cols * rows;

    canvas.width = w;
    canvas.height = h;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99999;pointer-events:all;';
    document.body.appendChild(canvas);

    // cores do tema, com roxo e branco como reserva
    const css = getComputedStyle(document.documentElement);
    const primary = css.getPropertyValue('--appearance-primary').trim() || '#8b5cf6';
    const accent = css.getPropertyValue('--appearance-accent').trim() || '#c4b5fd';
    const palette = [primary, primary, primary, '#4c1d95', '#4c1d95', accent, '#ffffff'];
    const colors = Array.from({ length: total }, () => palette[Math.floor(Math.random() * palette.length)]);

    // ordem: aleatória, com uma leve varredura da diagonal de cima pra baixo
    const order = Array.from({ length: total }, (_, i) => ({
      i,
      k: Math.random() * 0.55 + (((i % cols) + Math.floor(i / cols)) / (cols + rows)) * 0.45,
    }))
      .sort((a, b) => a.k - b.k)
      .map(o => o.i);

    const paint = (i: number) => {
      ctx.fillStyle = colors[i];
      ctx.fillRect((i % cols) * size, Math.floor(i / cols) * size, size, size);
    };
    const erase = (i: number) => {
      ctx.clearRect((i % cols) * size, Math.floor(i / cols) * size, size, size);
    };

    // 12 passos por varredura: dá o ritmo "steps()" de 8-bit
    const sweep = (fn: (cell: number) => void) =>
      new Promise<void>(resolve => {
        const DURATION = 520;
        const STEPS = 12;
        const start = performance.now();
        let done = 0;
        const frame = (now: number) => {
          const p = Math.min(1, (now - start) / DURATION);
          const q = Math.floor(p * STEPS) / STEPS;
          const target = p >= 1 ? total : Math.floor(q * total);
          while (done < target) fn(order[done++]);
          if (p < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });

    this.zone.runOutsideAngular(async () => {
      try {
        await sweep(paint); // cobre a tela
        try {
          await this.zone.run(() => this.router.navigateByUrl(url)); // troca a página por baixo
        } catch { /* mesmo com erro, descobre a tela */ }
        await new Promise(r => setTimeout(r, 120)); // deixa a tela nova montar
        await sweep(erase); // revela
      } finally {
        canvas.remove();
        this.busy = false;
      }
    });
  }
}