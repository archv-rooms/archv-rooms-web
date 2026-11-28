import { AfterViewInit, Directive, ElementRef, Input, NgZone, OnDestroy } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const reduced = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const scrollerOf = (el: HTMLElement): HTMLElement | Window =>
  (el.closest('.scroll-body') as HTMLElement) ?? window;

/** chame depois que conteúdo dinâmico (estante) aparecer */
export const refreshFx = (): void => { setTimeout(() => ScrollTrigger.refresh(), 150); };

// ── Título letra por letra ──
@Directive({ selector: '[appSplit]', standalone: true })
export class SplitDirective implements AfterViewInit, OnDestroy {
  private tween?: gsap.core.Tween;
  constructor(private ref: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (reduced()) return;
    const el = this.ref.nativeElement;
    const text = (el.textContent ?? '').trim();
    if (!text) return;

    el.setAttribute('aria-label', text);
    el.textContent = '';
    const chars: HTMLElement[] = [];

    text.split(' ').forEach((word, wi, arr) => {
      const w = document.createElement('span');
      w.setAttribute('aria-hidden', 'true');
      w.style.cssText = 'display:inline-block;white-space:nowrap;';
      for (const ch of word) {
        const s = document.createElement('span');
        s.textContent = ch;
        s.style.cssText = 'display:inline-block;will-change:transform;';
        w.appendChild(s);
        chars.push(s);
      }
      el.appendChild(w);
      if (wi < arr.length - 1) el.appendChild(document.createTextNode(' '));
    });

    this.zone.runOutsideAngular(() => {
      this.tween = gsap.from(chars, {
        opacity: 0, y: 46, rotationX: -80, scale: 0.6, transformOrigin: '50% 100%',
        duration: 0.7, ease: 'back.out(2)', stagger: 0.035,
        scrollTrigger: { trigger: el, scroller: scrollerOf(el), start: 'top 88%', once: true }
      });
    });
  }

  ngOnDestroy(): void { this.tween?.scrollTrigger?.kill(); this.tween?.kill(); }
}

// ── Botão magnético ──
@Directive({ selector: '[appMagnetic]', standalone: true })
export class MagneticDirective implements AfterViewInit, OnDestroy {
  @Input('appMagnetic') strength: number | string = 0.3;
  private off: Array<() => void> = [];
  constructor(private ref: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (reduced() || !window.matchMedia('(hover: hover)').matches) return;
    const el = this.ref.nativeElement;
    const k = Number(this.strength) || 0.3;

    this.zone.runOutsideAngular(() => {
      const move = (e: MouseEvent) => {
        const r = el.getBoundingClientRect();
        gsap.to(el, {
          '--mx': `${(e.clientX - r.left - r.width / 2) * k}px`,
          '--my': `${(e.clientY - r.top - r.height / 2) * k}px`,
          duration: 0.35, ease: 'power3.out', overwrite: 'auto'
        });
      };
      const leave = () => gsap.to(el, { '--mx': '0px', '--my': '0px', duration: 0.9, ease: 'elastic.out(1, 0.35)', overwrite: 'auto' });
      el.addEventListener('mousemove', move);
      el.addEventListener('mouseleave', leave);
      this.off.push(() => el.removeEventListener('mousemove', move), () => el.removeEventListener('mouseleave', leave));
    });
  }

  ngOnDestroy(): void { this.off.forEach(f => f()); }
}

// ── Parallax ao rolar ──
@Directive({ selector: '[appParallax]', standalone: true })
export class ParallaxDirective implements AfterViewInit, OnDestroy {
  @Input('appParallax') amount: number | string = 40;
  private tween?: gsap.core.Tween;
  constructor(private ref: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (reduced()) return;
    const el = this.ref.nativeElement;
    const a = Number(this.amount) || 40;
    el.style.translate = '0 var(--py, 0px)';

    this.zone.runOutsideAngular(() => {
      this.tween = gsap.fromTo(el, { '--py': `${-a}px` }, {
        '--py': `${a}px`, ease: 'none',
        scrollTrigger: { trigger: el, scroller: scrollerOf(el), start: 'top bottom', end: 'bottom top', scrub: 0.6 }
      });
    });
  }

  ngOnDestroy(): void { this.tween?.scrollTrigger?.kill(); this.tween?.kill(); }
}

// ── Cursor pixel ──
@Directive({ selector: '[appCursor]', standalone: true })
export class CursorDirective implements AfterViewInit, OnDestroy {
  private dot?: HTMLElement;
  private off: Array<() => void> = [];
  constructor(private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (reduced() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    this.zone.runOutsideAngular(() => {
      const dot = document.createElement('div');
      this.dot = dot;
      dot.setAttribute('aria-hidden', 'true');
      dot.style.cssText =
        'position:fixed;left:0;top:0;width:14px;height:14px;margin:-7px 0 0 -7px;border:2px solid #fff;' +
        'background:rgba(139,92,246,.4);pointer-events:none;z-index:10000;opacity:0;';
      document.body.appendChild(dot);

      const xTo = gsap.quickTo(dot, 'x', { duration: 0.22, ease: 'power3' });
      const yTo = gsap.quickTo(dot, 'y', { duration: 0.22, ease: 'power3' });
      let shown = false;
      let hot = false;

      const move = (e: MouseEvent) => {
        if (!shown) { shown = true; gsap.to(dot, { opacity: 1, duration: 0.2 }); }
        xTo(e.clientX); yTo(e.clientY);
      };
      const over = (e: MouseEvent) => {
        hot = !!(e.target as HTMLElement)?.closest?.('button, a, .hw, .cf-cover, .section-link, .footer-link, .user-chip');
        gsap.to(dot, { scale: hot ? 2.4 : 1, rotation: hot ? 45 : 0, duration: 0.25, ease: 'power3.out' });
      };
      const down = () => gsap.to(dot, { scale: 0.6, duration: 0.1 });
      const up = () => gsap.to(dot, { scale: hot ? 2.4 : 1, duration: 0.2 });
      const out = () => { shown = false; gsap.to(dot, { opacity: 0, duration: 0.2 }); };

      window.addEventListener('mousemove', move);
      window.addEventListener('mouseover', over);
      window.addEventListener('mousedown', down);
      window.addEventListener('mouseup', up);
      document.documentElement.addEventListener('mouseleave', out);
      this.off.push(
        () => window.removeEventListener('mousemove', move),
        () => window.removeEventListener('mouseover', over),
        () => window.removeEventListener('mousedown', down),
        () => window.removeEventListener('mouseup', up),
        () => document.documentElement.removeEventListener('mouseleave', out)
      );
    });
  }

  ngOnDestroy(): void { this.off.forEach(f => f()); this.dot?.remove(); }
}

// ── Céu de estrelas (canvas) ──
@Directive({ selector: 'canvas[appStarfield]', standalone: true })
export class StarfieldDirective implements AfterViewInit, OnDestroy {
  private raf = 0;
  private ro?: ResizeObserver;
  private io?: IntersectionObserver;
  private off: Array<() => void> = [];
  constructor(private ref: ElementRef<HTMLCanvasElement>, private zone: NgZone) {}

  ngAfterViewInit(): void {
    const c = this.ref.nativeElement;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const still = reduced();
    const colors = ['#ffffff', '#c4b5fd', '#8b5cf6'];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    type Star = { x: number; y: number; z: number; c: string; t: number };
    let stars: Star[] = [];
    let w = 0, h = 0, mx = 0, my = 0, tx = 0, ty = 0, visible = true;
    let shoot: { x: number; y: number; life: number } | null = null;

    const resize = () => {
      const r = c.getBoundingClientRect();
      w = r.width; h = r.height;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 9000);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h, z: Math.random() * 0.9 + 0.1,
        c: colors[(Math.random() * 3) | 0], t: Math.random() * 6.28
      }));
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h);
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;

      for (const s of stars) {
        if (!still) { s.y += s.z * 0.12; if (s.y > h) { s.y = 0; s.x = Math.random() * w; } }
        const px = Math.round(s.x + mx * s.z * 30);
        const py = Math.round(s.y + my * s.z * 20);
        ctx.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(time / 900 + s.t))) * s.z;
        ctx.fillStyle = s.c;
        const size = s.z > 0.7 ? 3 : 2;
        ctx.fillRect(px, py, size, size);
      }

      if (!still) {
        if (!shoot && Math.random() < 0.004) shoot = { x: Math.random() * w * 0.7, y: Math.random() * h * 0.4, life: 1 };
        if (shoot) {
          for (let i = 0; i < 8; i++) {
            ctx.globalAlpha = Math.max(0, shoot.life - i * 0.1);
            ctx.fillStyle = i === 0 ? '#fff' : '#c4b5fd';
            ctx.fillRect(Math.round(shoot.x - i * 6), Math.round(shoot.y - i * 3), 3, 3);
          }
          shoot.x += 9; shoot.y += 4.5; shoot.life -= 0.018;
          if (shoot.life <= 0) shoot = null;
        }
      }
      ctx.globalAlpha = 1;
    };

    this.zone.runOutsideAngular(() => {
      resize();
      this.ro = new ResizeObserver(resize);
      this.ro.observe(c);

      if (still) { draw(0); return; }

      this.io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      this.io.observe(c);

      const host = (c.parentElement ?? c) as HTMLElement;
      const move = (e: MouseEvent) => { tx = (e.clientX / window.innerWidth - 0.5) * 2; ty = (e.clientY / window.innerHeight - 0.5) * 2; };
      host.addEventListener('mousemove', move);
      this.off.push(() => host.removeEventListener('mousemove', move));

      const loop = (t: number) => { if (visible) draw(t); this.raf = requestAnimationFrame(loop); };
      this.raf = requestAnimationFrame(loop);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.io?.disconnect();
    this.off.forEach(f => f());
  }
}