import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { SupportLinkComponent } from './shared/components/support-link/support-link.component';

describe('Web shell accessibility', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App, SupportLinkComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('offers a keyboard skip link to the routed content', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const link = root.querySelector<HTMLAnchorElement>('a[href="#main-content"]');
    expect(link).not.toBeNull();
    expect(root.querySelector('#main-content router-outlet')).not.toBeNull();

    const content = root.querySelector<HTMLElement>('#main-content')!;
    const main = document.createElement('main');
    main.scrollIntoView = () => {};
    content.appendChild(main);
    link?.click();

    expect(document.activeElement).toBe(main);
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('renders the header support as a real link with an accessible name', () => {
    const fixture = TestBed.createComponent(SupportLinkComponent);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a.support-btn') as HTMLAnchorElement;
    expect(new URL(link.href).searchParams.get('to')).toBe('contatoarchvrooms@gmail.com');
    expect(link.getAttribute('aria-label')).toBeTruthy();
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.hasAttribute('onclick')).toBe(false);
  });
});
