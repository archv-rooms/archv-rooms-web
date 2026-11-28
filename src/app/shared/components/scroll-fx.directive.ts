import { Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, OnInit, inject } from '@angular/core';

/** Faz o elemento aparecer ao entrar na tela. */
@Directive({ selector: '[appReveal]', standalone: true })
export class RevealDirective implements OnInit, OnDestroy {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private io?: IntersectionObserver;

  ngOnInit(): void {
    const node = this.el.nativeElement;
    node.classList.add('reveal');
    this.io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        node.classList.add('in');
        this.io?.disconnect();
      }
    }, { threshold: 0.12 });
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

/** Conta de 0 até o valor quando o número aparece na tela. */
@Directive({ selector: '[appCountUp]', standalone: true })
export class CountUpDirective implements OnInit, OnChanges, OnDestroy {
  @Input('appCountUp') value = 0;

  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private io?: IntersectionObserver;
  private visible = false;
  private done = false;

  ngOnInit(): void {
    this.io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        this.visible = true;
        this.io?.disconnect();
        this.run();
      }
    }, { threshold: 0.4 });
    this.io.observe(this.el.nativeElement);
  }

  ngOnChanges(): void { this.run(); }
  ngOnDestroy(): void { this.io?.disconnect(); }

  private run(): void {
    if (!this.visible || this.done || !this.value) return;
    this.done = true;
    const target = Number(this.value);
    const start = performance.now();
    const duration = 1600;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      this.el.nativeElement.textContent = Math.round(target * eased).toLocaleString('pt-BR');
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}