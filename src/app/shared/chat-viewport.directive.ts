import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: '[appChatViewport]' })
export class ChatViewportDirective {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const win = this.browser;
      const viewport = win?.visualViewport;
      const panel = this.host.closest<HTMLElement>('.chat');
      if (!win || !viewport || !panel) return;

      const resize = () => {
        const bottom = Math.max(0, win.innerHeight - viewport.height - viewport.offsetTop);
        panel.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
        panel.style.setProperty('--chat-viewport-bottom', `${bottom}px`);
        panel.toggleAttribute('data-keyboard-open', bottom > 100 && viewport.scale === 1);
      };

      resize();
      viewport.addEventListener('resize', resize);
      viewport.addEventListener('scroll', resize);
      this.destroy.onDestroy(() => {
        viewport.removeEventListener('resize', resize);
        viewport.removeEventListener('scroll', resize);
      });
    });
  }
}
