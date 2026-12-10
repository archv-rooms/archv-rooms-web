import { HeaderActionsComponent } from '../../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, OnInit, inject, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { PlanService, Plan } from '../../../core/services/plan.service';
import { AuthService } from '../../../core/services/auth.service';
import { RevealDirective, TiltDirective } from '../../../shared/scroll-fx.directive';

interface PlanVisuals {
  icon: string;
  benefits: string[];
  buttonText: string;
}

@Component({
  selector: 'app-pricing',
  standalone: true,
  imports: [TranslatePipe, CommonModule, RevealDirective, TiltDirective, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent],
  templateUrl: './pricing.component.html',
  styleUrls: ['./pricing.component.scss']
})
export class PricingComponent implements OnInit {

  private router = inject(Router);
  private planService = inject(PlanService);
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  menuOpen = false;

  plans: (Plan & PlanVisuals)[] = [];
  isLoading = true;
  errorMessage = '';

  openFaq = -1;
  faqs = [
    { q: 'Posso cancelar quando quiser?', a: 'Pode. O plano segue até o fim do período já pago e não renova depois.' },
    { q: 'Preciso instalar alguma coisa?', a: 'Não. Os jogos rodam direto no navegador, sem emulador e sem download.' },
    { q: 'Posso trocar de plano depois?', a: 'Pode subir ou descer de plano quando quiser, direto pela sua conta.' },
    { q: 'Meu progresso fica salvo?', a: 'Nos planos com save na nuvem, sim: você continua de onde parou em qualquer aparelho.' },
  ];

  private visualMap: Record<string, PlanVisuals> = {
    'Basic': {
      icon: '▣',
      benefits: [
        'Acesso ao acervo 8-bit',
        '1 dispositivo simultâneo',
        'Download padrão',
        'Atualizações mensais',
      ],
      buttonText: 'Assinar Basic',
    },
    'Pro': {
      icon: '◈',
      benefits: [
        'Acesso completo 16-bit',
        'Save states em nuvem',
        'Prioridade de sinal',
        '3 dispositivos simultâneos',
      ],
      buttonText: 'Assinar Pro',
    },
    'Premium': {
      icon: '◈',
      benefits: [
        'Acesso completo 16-bit',
        'Save states em nuvem',
        'Prioridade de sinal',
        '3 dispositivos simultâneos',
      ],
      buttonText: 'Assinar Premium',
    },
    'Ultra': {
      icon: '⬢',
      benefits: [
        'Acesso total ao arquivo',
        'Seu nome em algum easter egg do site!',
        'Acesso antecipado',
        'Downloads ilimitados',
      ],
      buttonText: 'Assinar Ultra',
    },
  };

  ngOnInit(): void {
    this.checkAuth();
    this.loadPlans();
  }

  private checkAuth(): void {
    this.isLoggedIn = this.authService.isAuthenticated();
    if (this.isLoggedIn) {
      this.userName = this.authService.getUserName();
      this.isAdmin = this.authService.isAdmin();
    }
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }

  logout(): void {
    this.authService.logout();
    this.isLoggedIn = false;
    this.userName = '';
    this.isAdmin = false;
    this.menuOpen = false;
    this.router.navigate(['/login']);
  }

  // ── Menu do usuário ──
  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  go(path: string): void {
    this.menuOpen = false;
    this.navigate(path);
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  // ── Planos ──
  loadPlans(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.planService.getPlans().subscribe({
      next: (response) => {
        const tierIcons   = ['▣', '◈', '⬢'];

        this.plans = response.data.plans.map((plan, index) => {
          const visual = this.visualMap[plan.name];
          return {
            ...plan,
            ...(visual ?? {
              icon: tierIcons[index] ?? '⬢',
              benefits: ['Benefícios padrão'],
              buttonText: `Assinar ${plan.name}`,
            }),
          };
        });

        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMessage = 'Não foi possível carregar os planos. Verifique sua conexão.';
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  // o plano do meio ganha destaque (só quando há 3 ou mais planos)
  isFeatured(i: number): boolean {
    return this.plans.length >= 3 && i === 1;
  }

  trackPlan = (_: number, p: Plan) => p.id;

  toggleFaq(i: number): void {
    this.openFaq = this.openFaq === i ? -1 : i;
  }

  onSelectPlan(plan: Plan & PlanVisuals): void {
    if (this.isLoggedIn) {
      this.router.navigate(['/checkout', plan.id]);
    } else {
      this.router.navigate(['/register']);
    }
  }

  navigate(path: string): void {
    this.router.navigate([path]);
  }
}
import { UserAvatarComponent } from '../../../shared/components/user-avatar/user-avatar.component';