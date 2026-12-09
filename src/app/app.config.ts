import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { playBlockDissolve } from './core/transitions/block-dissolve';

// telas de auth (o path de cada uma no app.routes.ts)
const AUTH_PATHS = ['login', 'register', 'forgot'];
const LANDING_PATH = '';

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
      // escolhe a animação conforme a origem e o destino
      onViewTransitionCreated: ({ transition, from, to }) => {
        const a = leafPath(from);
        const b = leafPath(to);
        const isAuth = (p: string) => AUTH_PATHS.includes(p);

        let cls: string | null = null;
        if (isAuth(a) && isAuth(b) && a !== b) cls = 'vt-auth';                                         // painel roxo desliza
        else if ((a === LANDING_PATH && isAuth(b)) || (isAuth(a) && b === LANDING_PATH)) cls = 'vt-blocks'; // dissolve em blocos

        if (!cls) return;
        const root = document.documentElement;
        root.classList.add(cls);
        transition.finished.finally(() => root.classList.remove(cls!));

        if (cls === 'vt-blocks') playBlockDissolve(transition);
      }
    })),
    provideHttpClient(
      withFetch(),
      withInterceptors([authInterceptor])
    ),
    provideClientHydration(withEventReplay())
  ]
};