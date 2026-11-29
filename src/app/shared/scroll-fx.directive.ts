import { Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, OnInit, inject } from '@angular/core';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Anima o elemento toda vez que ele entra na tela (descendo ou subindo). */
@Directive({ selector: '[appReveal]', standalone: true })
export class RevealDirective implements OnInit, OnDestroy {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private io?: IntersectionObserver;

  ngOnInit(): void {
    const node = this.el.nativeElement;
    node.classList.add('reveal');

    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      node.classList.add('in');
      return;
    }

    this.io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.classList.toggle('in', e.isIntersecting);
      },
      {
        root: node.closest('.scroll-body'),   // a rolagem acontece dentro dele
        threshold: 0.12,
        rootMargin: '0px 0px -6% 0px'
      }
    );
    this.io.observe(node);
  }

  ngOnDestroy(): void { this.io?.disconnect(); }
}

/** Inclina o card em 3D e move o brilho junto com o mouse. */
@Directive({ selector: '[appTilt]', standalone: true })
export class TiltDirective {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);

  @HostListener('mousemove', ['$event'])
  onMove(e: MouseEvent): void {
    const node = this.el.nativeElement;
    const r = node.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    node.style.setProperty('--rx', `${((0.5 - y) * 10).toFixed(2)}deg`);
    node.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
    node.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    node.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
  }

  @HostListener('mouseleave')
  onLeave(): void {
    const node = this.el.nativeElement;
    node.style.setProperty('--rx', '0deg');
    node.style.setProperty('--ry', '0deg');
  }
}

/** Conta de 0 até o valor toda vez que o número aparece na tela. */
@Directive({ selector: '[appCountUp]', standalone: true })
export class CountUpDirective implements OnInit, OnChanges, OnDestroy {
  @Input('appCountUp') value = 0;

  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private io?: IntersectionObserver;
  private visible = false;
  private raf = 0;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.visible = true;
      this.run();
      return;
    }

    this.io = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.4) {
          if (!this.visible) {
            this.visible = true;
            this.run();
          }
        } else if (!entry.isIntersecting && this.visible) {
          // saiu da tela: zera para contar de novo na próxima entrada
          this.visible = false;
          this.stop();
          this.el.nativeElement.textContent = '0';
        }
      },
      {
        root: this.el.nativeElement.closest('.scroll-body'),
        threshold: [0, 0.4]
      }
    );
    this.io.observe(this.el.nativeElement);
  }

  ngOnChanges(): void {
    if (this.visible) this.run();
  }

  ngOnDestroy(): void {
    this.io?.disconnect();
    this.stop();
  }

  private stop(): void {
    cancelAnimationFrame(this.raf);
  }

  private run(): void {
    this.stop();
    const target = Number(this.value);
    if (!target) return;

    if (prefersReducedMotion()) {
      this.el.nativeElement.textContent = target.toLocaleString('pt-BR');
      return;
    }

    const start = performance.now();
    const duration = 1600;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      this.el.nativeElement.textContent = Math.round(target * eased).toLocaleString('pt-BR');
      if (t < 1) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
}