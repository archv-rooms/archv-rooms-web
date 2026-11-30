import {
  AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone,
  OnChanges, OnDestroy, Output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export interface SceneCover {
  title: string;
  image?: string;
}

const PLACEHOLDERS: SceneCover[] = [
  { title: 'Corrida 16' }, { title: 'Ninja Bit' }, { title: 'Slime Rei' },
  { title: 'Torre Azul' }, { title: 'Super Pixel' }, { title: 'Dragão 8' }, { title: 'Bomba Jr' }
];

@Component({
  selector: 'app-home-scenes',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './home-scenes.component.html',
  styleUrls: ['./home-scenes.component.scss']
})
export class HomeScenesComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() covers: SceneCover[] = [];
  @Input() total = 0;
  @Input() loggedIn = false;
  @Output() start = new EventEmitter<void>();

  shown: SceneCover[] = PLACEHOLDERS;
  readonly avatars = ['#f43f5e', '#22d3ee', '#a3e635', '#fbbf24'];
  readonly bubbles = ['bora!', 'p2 pronto', 'me espera', 'valendo recorde'];

  private mm?: gsap.MatchMedia;
  private ready = false;
  private raf = 0;

  constructor(private el: ElementRef<HTMLElement>, private zone: NgZone) {}

  get cartTitle(): string {
    return this.shown[0]?.title || 'Archv';
  }

  ngOnChanges(): void {
    this.shown = this.covers.length ? this.covers.slice(0, 8) : PLACEHOLDERS;
    if (this.ready) this.scheduleBuild();
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.scheduleBuild();
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.raf);
    this.mm?.revert();
  }

  // espera o Angular pintar as capas novas antes de montar a timeline
  private scheduleBuild(): void {
    cancelAnimationFrame(this.raf);
    this.zone.runOutsideAngular(() => {
      this.raf = requestAnimationFrame(() => this.build());
    });
  }

  private build(): void {
    const host = this.el.nativeElement;
    const scroller = host.closest('.scroll-body') as HTMLElement | null;
    const stage = host.querySelector('.stage') as HTMLElement | null;
    if (!scroller || !stage) return;

    this.mm?.revert();
    const $ = gsap.utils.selector(host);
    const bar = host.querySelector('.bar i') as HTMLElement | null;
    const label = host.querySelector('.sc') as HTMLElement | null;

    this.mm = gsap.matchMedia();
    // Em tela pequena ou com "reduzir movimento", as cenas ficam empilhadas, sem pin
    this.mm.add('(min-width: 769px) and (prefers-reduced-motion: no-preference)', () => {
      host.classList.add('fx');

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: stage, scroller,
          start: 'top top', end: '+=6000',
          pin: true, scrub: 0.2,
          onUpdate: (s) => {
            if (bar) bar.style.transform = `scaleX(${s.progress})`;
            if (label) label.textContent = `CENA ${Math.min(5, Math.floor(s.progress * 5) + 1)}/5`;
          }
        }
      });

      // corte seco entre cenas: flash + faixa de glitch
      const cut = (t: number, a: string, b: string) => {
        tl.to($('.flash'), { opacity: 0.9, duration: 0.08, ease: 'steps(2)' }, t - 0.08)
          .fromTo($('.glitch'), { opacity: 0.9, top: '20%' }, { opacity: 0, top: '70%', duration: 0.25, ease: 'steps(5)' }, t - 0.04)
          .set($(a), { visibility: 'hidden' }, t)
          .set($(b), { visibility: 'visible' }, t)
          .to($('.flash'), { opacity: 0, duration: 0.12, ease: 'steps(3)' }, t);
      };

      // Cena 1: o CRT liga
      tl.fromTo($('.crt'), { scaleY: 0.012, scaleX: 0.25, filter: 'brightness(3)' },
                { scaleY: 1, scaleX: 1, filter: 'brightness(1)', duration: 1, ease: 'steps(8)' }, 0.1)
        .from($('.crt h1, .crt p'), { opacity: 0, duration: 0.3, ease: 'steps(3)' }, 0.9)
        .to($('.s1 .hint'), { opacity: 0, duration: 0.1 }, 0.2);
      cut(2, '.s1', '.s2');

      // Cena 2: cartucho desce e encaixa
      tl.from($('.cart'), { y: '-85vh', duration: 1.2, ease: 'steps(10)' }, 2.1)
        .to($('.cart'), { y: 34, duration: 0.15, ease: 'steps(2)' }, 3.4)
        .to($('.slot'), { boxShadow: '0 0 40px 6px #8b5cf6, 6px 6px 0 #4c1d95', duration: 0.1, ease: 'steps(2)' }, 3.5);
      cut(4, '.s2', '.s3');

      // Cena 3: a estante passa pelo seletor (capas reais)
      const covers = $('.cover') as HTMLElement[];
      const n = covers.length;
      if (n > 1) {
        const x0 = () => -covers[0].offsetWidth / 2;
        const step = () => covers[1].offsetLeft - covers[0].offsetLeft;
        tl.fromTo($('.row'), { x: x0 }, {
          x: () => x0() - step() * (n - 1),
          duration: 1.8, ease: `steps(${n - 1})`, invalidateOnRefresh: true
        }, 4.1);
      }
      tl.from($('.s3 .big'), { opacity: 0, duration: 0.2, ease: 'steps(3)' }, 4.05);
      cut(6, '.s3', '.s4');

      // Cena 4: jogadores entram na sala
      tl.from($('.s4 .pl'), { scale: 0, opacity: 0, duration: 0.4, stagger: 0.28, ease: 'steps(4)', transformOrigin: '50% 100%' }, 6.1)
        .from($('.bub'), { opacity: 0, y: 8, duration: 0.2, stagger: 0.28, ease: 'steps(2)' }, 6.4);
      cut(8, '.s4', '.s5');

      // Cena 5: press start
      tl.from($('.s5 .big'), { opacity: 0, y: 30, duration: 0.5, ease: 'steps(5)' }, 8.1)
        .from($('.s5 .btn'), { opacity: 0, scale: 0.6, duration: 0.4, ease: 'steps(4)' }, 8.7)
        .to({}, { duration: 0.8 }, 9.2);

      return () => host.classList.remove('fx');
    });

    ScrollTrigger.refresh();
  }
}