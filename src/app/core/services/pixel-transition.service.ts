import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

const HIDE_ID = 'archv-cart-hide';
const CARD_SEL = '.auth .card';
const CART_SEL = '.auth .cart';

const LIFT = 70;          // quanto o cartucho sobe/desce (px)
const EJECT_MS = 340;     // cartucho saindo
const INSERT_MS = 380;    // cartucho entrando
const CARD_MS = 260;      // card aparecendo

@Injectable({ providedIn: 'root' })
export class PixelTransitionService {
  private readonly router = inject(Router);
  private busy = false;

  /** Use no (click) de um <a href>. Ctrl/Cmd/botão do meio continuam abrindo em nova aba. */
  link(event: MouseEvent, url: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.go(url);
  }

  async go(url: string): Promise<void> {
    if (this.busy) return;

    const oldCard = document.querySelector<HTMLElement>(CARD_SEL);
    const oldCart = document.querySelector<HTMLElement>(CART_SEL);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if ((!oldCard && !oldCart) || reduced || typeof Element.prototype.animate !== 'function') {
      void this.router.navigateByUrl(url);
      return;
    }

    this.busy = true;
    document.body.style.pointerEvents = 'none';

    try {
      // 1) cartucho é puxado e o card dá um tranco e apaga
      await this.eject(oldCart, oldCard);

      // 2) esconde o que for nascer, para não piscar, e troca a página
      this.hide(true);
      try {
        await this.router.navigateByUrl(url);
      } catch { /* mesmo com erro, mostra a tela */ }

      // 3) cartucho novo encaixa e o card novo aparece
      const next = await this.waitForNew(oldCard, oldCart);
      await this.insert(next.cart, next.card);
    } finally {
      this.hide(false);
      document.body.style.pointerEvents = '';
      this.busy = false;
    }
  }

  // ── saída ──
  private eject(cart: HTMLElement | null, card: HTMLElement | null): Promise<unknown> {
    const anims: Animation[] = [];

    if (cart) {
      anims.push(cart.animate(
        [
          { transform: 'translateY(0)', opacity: 1 },
          { transform: `translateY(-${LIFT}px)`, opacity: 0 },
        ],
        { duration: EJECT_MS, easing: 'steps(5, end)', fill: 'forwards' }
      ));
    }

    if (card) {
      anims.push(card.animate(
        [
          { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
          { transform: 'translate(-5px, 0)', opacity: 1, offset: 0.2 },
          { transform: 'translate(5px, 0)', opacity: 1, offset: 0.4 },
          { transform: 'translate(-3px, 0)', opacity: 1, offset: 0.6 },
          { transform: 'translate(0, 6px)', opacity: 0, offset: 1 },
        ],
        { duration: EJECT_MS + 40, delay: 60, easing: 'steps(1, end)', fill: 'forwards' }
      ));
    }

    return this.done(anims);
  }

  // ── entrada ──
  private async insert(cart: HTMLElement | null, card: HTMLElement | null): Promise<void> {
    const anims: Animation[] = [];

    if (cart) {
      anims.push(cart.animate(
        [
          { transform: `translateY(-${LIFT}px)`, opacity: 0 },
          { transform: 'translateY(0)', opacity: 1 },
        ],
        { duration: INSERT_MS, easing: 'steps(6, end)', fill: 'both' }
      ));
    }

    if (card) {
      anims.push(card.animate(
        [
          { transform: 'translate(0, -8px)', opacity: 0, offset: 0 },
          { transform: 'translate(0, 5px)', opacity: 1, offset: 0.45 },
          { transform: 'translate(0, -2px)', opacity: 1, offset: 0.75 },
          { transform: 'translate(0, 0)', opacity: 1, offset: 1 },
        ],
        // começa quando o cartucho "encaixa"
        { duration: CARD_MS, delay: INSERT_MS - 60, easing: 'steps(1, end)', fill: 'both' }
      ));
    }

    // as animações já seguram o estado inicial, então pode soltar o esconderijo
    this.hide(false);
    await this.done(anims);
    anims.forEach(a => a.cancel());
  }

  private done(anims: Animation[]): Promise<unknown> {
    return Promise.all(anims.map(a => a.finished.catch(() => undefined)));
  }

  // esconde card e cartucho da próxima página até as animações assumirem
  private hide(on: boolean): void {
    const existing = document.getElementById(HIDE_ID);
    if (!on) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const style = document.createElement('style');
    style.id = HIDE_ID;
    style.textContent = `${CARD_SEL}, ${CART_SEL} { opacity: 0 !important; }`;
    document.head.appendChild(style);
  }

  // espera o card/cartucho da nova página aparecerem (máx. ~600ms)
  private waitForNew(
    oldCard: HTMLElement | null,
    oldCart: HTMLElement | null
  ): Promise<{ card: HTMLElement | null; cart: HTMLElement | null }> {
    return new Promise(resolve => {
      const start = performance.now();
      const check = () => {
        const card = document.querySelector<HTMLElement>(CARD_SEL);
        const cart = document.querySelector<HTMLElement>(CART_SEL);
        const cardOk = !oldCard || (card && card !== oldCard);
        const cartOk = !oldCart || (cart && cart !== oldCart);
        if ((cardOk && cartOk) || performance.now() - start > 600) {
          return resolve({
            card: card && card !== oldCard ? card : null,
            cart: cart && cart !== oldCart ? cart : null,
          });
        }
        requestAnimationFrame(check);
      };
      check();
    });
  }
}