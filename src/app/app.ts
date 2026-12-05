import { Component, signal, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CookieBannerComponent } from './shared/components/cookie-banner/cookie-banner.component';
import { ThemeService } from './core/services/theme.service';
import { ThemeEffectsComponent } from './shared/components/theme-effects/theme-effects.component';
import { PageRunnerComponent } from './shared/page-runner/page-runner.component';
import { I18nService } from './core/i18n/i18n.service';
import { TranslatePipe } from './core/i18n/translate.pipe';
import { SitePreferencesComponent } from './shared/components/site-preferences/site-preferences.component';

const shellMessages = {
  'Este site usa cookies para melhorar sua experiência. Ao continuar navegando, você concorda com nossa': [
    'This site uses cookies to improve your experience. By continuing to browse, you agree to our',
    'Este sitio usa cookies para mejorar tu experiencia. Al seguir navegando, aceptas nuestra',
  ],
  'Política de Privacidade': ['Privacy Policy', 'Política de privacidad'],
  'ACEITAR': ['ACCEPT', 'ACEPTAR'],
  'Admin': ['Admin', 'Administración'],
  'Amigos': ['Friends', 'Amigos'],
  'Apoiar': ['Support us', 'Apoyar'],
  'Biblioteca': ['Library', 'Biblioteca'],
  'Histórico': ['History', 'Historial'],
  'Home': ['Home', 'Inicio'],
  'Leaderboard': ['Leaderboard', 'Clasificación'],
  'Notificações': ['Notifications', 'Notificaciones'],
  'Perfil': ['Profile', 'Perfil'],
  'Planos': ['Plans', 'Planes'],
  'Sair': ['Sign out', 'Cerrar sesión'],
  'criar conta': ['create account', 'crear cuenta'],
  'entrar': ['sign in', 'iniciar sesión'],
  'Confirme sua senha': ['Confirm your password', 'Confirma tu contraseña'],
  'Máximo de 20 caracteres': ['At most 20 characters', 'Máximo de 20 caracteres'],
  'Mostrar senha': ['Show password', 'Mostrar contraseña'],
  'Ocultar senha': ['Hide password', 'Ocultar contraseña'],
  'Pular para o conteúdo': ['Skip to content', 'Ir al contenido'],
  'Falar com suporte (abre em nova aba)': ['Contact support (opens in a new tab)', 'Contactar con soporte (abre en otra pestaña)'],
  'suporte': ['support', 'soporte'],
} as const;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CookieBannerComponent, ThemeEffectsComponent, PageRunnerComponent, SitePreferencesComponent, TranslatePipe],
  templateUrl: './app.html',
  styleUrls: ['./app.css', './accessibility.css']
})
export class App implements OnInit {
  protected readonly title = signal('frontend');
  private themeService = inject(ThemeService);

  constructor() {
    inject(I18nService).registerMessages(shellMessages);
  }


  ngOnInit(): void {
    this.themeService.applyTheme();
  }
  protected skipToContent(event: MouseEvent, content: HTMLElement): void {
    // Preserve native browser shortcuts such as opening the target in another tab.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();

    const landmark = content.querySelector<HTMLElement>('main, [role="main"]') ?? content;
    if (!landmark.hasAttribute('tabindex')) landmark.setAttribute('tabindex', '-1');
    landmark.focus();
    landmark.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}
