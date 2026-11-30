import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export interface HomeFx {
  shelf(steps: number, onPos: (pos: number) => void): void;
  killShelf(): void;
  destroy(): void;
}

export function initHomeFx(host: HTMLElement): HomeFx {
  const scroller = host.querySelector('.scroll-body') as HTMLElement | null;
  if (!scroller) return { shelf() {}, killShelf() {}, destroy() {} };

  const q = (s: string) => scroller.querySelector(s) as HTMLElement | null;
  const qa = (s: string) => Array.from(scroller.querySelectorAll(s)) as HTMLElement[];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Scroll suave (no container, não na janela) ──
  let lenis: Lenis | undefined;
  let tick: ((t: number) => void) | undefined;
  if (!reduce) {
    lenis = new Lenis({ wrapper: scroller, content: scroller, lerp: 0.09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    tick = (t: number) => lenis!.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
  }

  // ── Efeitos de seção ──
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // Hero: sai conforme rola
    const grid = q('.rh-grid');
    const hero = q('.rh');
    if (grid && hero) {
      gsap.to(grid, {
        y: -90, opacity: 0.1, ease: 'none',
        scrollTrigger: { trigger: hero, scroller, start: 'top top', end: 'bottom top', scrub: true }
      });
    }

    // Passos: números entram com pop
    const steps = q('.steps');
    const nums = qa('.step-n');
    if (steps && nums.length) {
      gsap.from(nums, {
        yPercent: 40, opacity: 0, scale: 0.5, transformOrigin: '0 100%',
        stagger: 0.18, duration: 0.7, ease: 'back.out(1.6)',
        scrollTrigger: { trigger: steps, scroller, start: 'top 75%', toggleActions: 'play none none reverse' }
      });
    }

    // CTA: abre de um retângulo pequeno até a largura toda
    const cta = q('.cta-section');
    if (cta) {
      gsap.fromTo(cta,
        { clipPath: 'inset(28% 22% 28% 22%)' },
        {
          clipPath: 'inset(0% 0% 0% 0%)', ease: 'none',
          scrollTrigger: { trigger: cta, scroller, start: 'top 90%', end: 'top 30%', scrub: true }
        });
    }
  });

  // ── Estante: fixa na tela e o carrossel avança com a rolagem ──
  let shelfMM: gsap.MatchMedia | undefined;
  const killShelf = () => { shelfMM?.revert(); shelfMM = undefined; };

  const shelf = (steps: number, onPos: (pos: number) => void) => {
    killShelf();
    const cf = q('.cf');
    if (!cf || steps < 1) return;

    shelfMM = gsap.matchMedia();
    shelfMM.add('(min-width: 769px) and (prefers-reduced-motion: no-preference)', () => {
      ScrollTrigger.create({
        trigger: cf, scroller,
        start: 'center center',
        end: `+=${steps * 200}`,
        pin: true,
        anticipatePin: 1,
        onUpdate: (self) => onPos(self.progress * steps)
      });
    });
    ScrollTrigger.refresh();
  };

  // fontes mudam o tamanho do título, então recalcula quando chegarem
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  return {
    shelf,
    killShelf,
    destroy() {
      killShelf();
      mm.revert();
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
    }
  };
}