import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';

// telas de auth (o path de cada uma no app.routes.ts)
const AUTH_PATHS = ['login', 'register', 'forgot'];

// pega o path da rota final (a página que aparece na tela)
function leafPath(snapshot: ActivatedRouteSnapshot): string {
  let s = snapshot;
  while (s.firstChild) s = s.firstChild;
  return s.routeConfig?.path ?? '';
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withViewTransitions({
      // só entre login/cadastro/esqueci o painel roxo desliza; o resto é corte seco
      onViewTransitionCreated: ({ transition, from, to }) => {
        const a = leafPath(from);
        const b = leafPath(to);
        if (!(AUTH_PATHS.includes(a) && AUTH_PATHS.includes(b) && a !== b)) return;

        const root = document.documentElement;
        root.classList.add('vt-auth');
        transition.finished.finally(() => root.classList.remove('vt-auth'));
      }
    })),
    provideHttpClient(
      withFetch(),
      withInterceptors([authInterceptor])
    ),
    provideClientHydration(withEventReplay())
  ]
};