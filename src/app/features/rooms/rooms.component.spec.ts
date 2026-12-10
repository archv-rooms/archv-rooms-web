import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { expect, it, vi } from 'vitest';
import { SessionService } from '../../core/services/session.service';
import { RoomsComponent } from './rooms.component';

it('disposes pending frames on rapid mode switches and accepts readiness only from the current frame', () => {
  const started = new Subject<{ data: { session: { id: number } } }>();
  const startSession = vi.fn(() => started);
  const endSession = vi.fn(() => of({}));
  TestBed.configureTestingModule({
    imports: [RoomsComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      { provide: SessionService, useValue: { startSession, endSession } },
    ],
  });
  const fixture = TestBed.createComponent(RoomsComponent);
  fixture.detectChanges();

  const component = fixture.componentInstance;
  component.game = { id: 12, title: 'Fixture', console: 'NES', image: '', accessLevel: 0, fileUrl: '/test.nes' };
  component.playGame(true);
  started.next({ data: { session: { id: 7 } } });
  started.complete();

  const root = fixture.nativeElement as HTMLElement;
  const offline = root.querySelector<HTMLIFrameElement>('#offline-frame')!;
  const oldWindow = offline.contentWindow!;
  expect(offline.srcdoc).toContain('/stable/data/loader.js');
  expect(component.emulatorReady).toBe(false);

  component.toggleNetplay();
  expect(offline.isConnected).toBe(false);
  const online = root.querySelector<HTMLIFrameElement>('#netplay-frame')!;
  const onlineWindow = online.contentWindow!;
  expect(online.srcdoc).toContain('/4.3.0-pre/data/loader.js');
  expect(online.srcdoc).toContain('window.EJS_gameID = 12');

  const ready = (source: Window, origin = window.origin) =>
    component.onFrameMessage(new MessageEvent('message', { data: 'ejs-game-started', source, origin }));
  ready(oldWindow);
  ready(onlineWindow, 'https://unrelated.example');
  expect(component.emulatorReady).toBe(false);
  ready(onlineWindow);
  expect(component.emulatorReady).toBe(true);

  component.toggleNetplay();
  const nextOffline = root.querySelector<HTMLIFrameElement>('#offline-frame')!;
  expect(online.isConnected).toBe(false);
  expect(nextOffline).not.toBe(offline);
  ready(onlineWindow);
  expect(component.emulatorReady).toBe(false);
  ready(nextOffline.contentWindow!);
  expect(component.emulatorReady).toBe(true);

  component.closeEmulator();
  expect(root.querySelector('iframe')).toBeNull();
  expect(startSession).toHaveBeenCalledExactlyOnceWith(12);
  expect(endSession).toHaveBeenCalledExactlyOnceWith(7);
});
