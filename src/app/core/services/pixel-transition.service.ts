import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FILTER_ID = 'archv-pixelate';

// raio do bloco em cada passo (0 = nítido). Bloco final = 2 * raio + 1 pixels
const STEPS = [0, 1, 2, 4, 7, 11, 16];
const STEP_MS = 55;

@Injectable({ providedIn: 'root' })
export class PixelTransitionService {
  private readonly router = inject(Router);
  private busy = false;

  private flood?: SVGElement;
  private comp?: SVGElement;
  private morph?: SVGElement;

  /** Use no (click) de um <a href>. Ctrl/Cmd/botão do meio continuam abrindo em nova aba. */
  link(event: MouseEvent, url: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.go(url);
  }

  async go(url: string): Promise<void> {
    if (this.busy) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void this.router.navigateByUrl(url);
      return;
    }

    this.busy = true;
    this.setup();
    document.body.style.pointerEvents = 'none';

    try {
      // a tela vai virando blocões
      for (const r of STEPS.slice(1)) {
        this.apply(r);
        await this.wait(STEP_MS);
      }

      // no mosaico máximo, a página troca por baixo
      try {
        await this.router.navigateByUrl(url);
      } catch { /* mesmo com erro, volta a ficar nítida */ }
      await this.wait(90);

      // a tela nova vai ficando nítida
      for (const r of [...STEPS].reverse().slice(1)) {
        this.apply(r);
        await this.wait(STEP_MS);
      }
    } finally {
      this.apply(0);
      document.body.style.pointerEvents = '';
      this.busy = false;
    }
  }

  // ── filtro SVG de pixelização (criado uma vez) ──
  private setup(): void {
    if (document.getElementById(FILTER_ID)) {
      this.flood = document.getElementById(`${FILTER_ID}-flood`) as unknown as SVGElement;
      this.comp = document.getElementById(`${FILTER_ID}-comp`) as unknown as SVGElement;
      this.morph = document.getElementById(`${FILTER_ID}-morph`) as unknown as SVGElement;
      return;
    }

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';

    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', FILTER_ID);
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    const flood = document.createElementNS(SVG_NS, 'feFlood');
    flood.setAttribute('id', `${FILTER_ID}-flood`);
    flood.setAttribute('width', '1');
    flood.setAttribute('height', '1');

    const comp = document.createElementNS(SVG_NS, 'feComposite');
    comp.setAttribute('id', `${FILTER_ID}-comp`);

    const tile = document.createElementNS(SVG_NS, 'feTile');
    tile.setAttribute('result', 'grid');

    const pick = document.createElementNS(SVG_NS, 'feComposite');
    pick.setAttribute('in', 'SourceGraphic');
    pick.setAttribute('in2', 'grid');
    pick.setAttribute('operator', 'in');

    const morph = document.createElementNS(SVG_NS, 'feMorphology');
    morph.setAttribute('id', `${FILTER_ID}-morph`);
    morph.setAttribute('operator', 'dilate');

    filter.append(flood, comp, tile, pick, morph);
    svg.appendChild(filter);
    document.body.appendChild(svg);

    this.flood = flood;
    this.comp = comp;
    this.morph = morph;
  }

  private apply(r: number): void {
    if (r <= 0 || !this.flood || !this.comp || !this.morph) {
      document.body.style.filter = '';
      return;
    }
    const size = 2 * r + 1;
    this.flood.setAttribute('x', String(r));
    this.flood.setAttribute('y', String(r));
    this.comp.setAttribute('width', String(size));
    this.comp.setAttribute('height', String(size));
    this.morph.setAttribute('radius', String(r));
    document.body.style.filter = `url(#${FILTER_ID})`;
  }

  private wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}