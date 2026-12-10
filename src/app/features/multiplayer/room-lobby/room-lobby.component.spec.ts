import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { expect, it, vi } from 'vitest';
import { AccountAvatarService } from '../../../core/services/account-avatar.service';
import { MultiplayerService } from '../../../core/services/multiplayer.service';
import { RoomLobbyComponent } from './room-lobby.component';

it('renders player photos and falls back to initials or an empty slot', () => {
  TestBed.configureTestingModule({
    imports: [RoomLobbyComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      { provide: AccountAvatarService, useValue: { avatar: signal(null), load: vi.fn() } },
      {
        provide: MultiplayerService,
        useValue: {
          state: () => of({
            data: {
              room: {
                id: 7,
                hostId: 1,
                host: 'Ana',
                maxPlayers: 3,
                members: [
                  { id: 1, name: 'Ana', avatar: 'https://example.test/ana.png' },
                  { id: 2, name: 'Beto', avatar: null },
                ],
              },
            },
          }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(RoomLobbyComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const slots = root.querySelectorAll('.slot-av');
  const photo = slots[0].querySelector('img')!;

  expect(photo.getAttribute('src')).toBe('https://example.test/ana.png');
  expect(slots[1].textContent?.trim()).toBe('B');
  expect(slots[2].textContent?.trim()).toBe('?');

  photo.dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(slots[0].querySelector('img')).toBeNull();
  expect(slots[0].textContent?.trim()).toBe('A');
});
