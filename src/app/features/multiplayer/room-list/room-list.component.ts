import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MultiplayerService, extractList } from '../../../core/services/multiplayer.service';
import { MultiplayerShellComponent } from '../shell/multiplayer-shell.component';
import { UserAvatarComponent } from '../../../shared/components/user-avatar/user-avatar.component';

@Component({
  selector: 'app-room-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MultiplayerShellComponent, UserAvatarComponent],
  templateUrl: './room-list.component.html',
  styleUrls: ['./room-list.component.scss']
})
export class RoomListComponent implements OnInit {
  private api = inject(MultiplayerService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  rooms: any[] = [];
  games: any[] = [];
  filter: 'all' | 'open' = 'all';
  loading = true;
  busy = false;
  error = '';

  showCreate = false;
  selectedGameId: number | null = null;
  maxPlayers = 2;
  readonly maxOptions = [2, 3, 4];

  ngOnInit(): void {
    if (!localStorage.getItem('@archv:token')) {
      this.router.navigate(['/login']);
      return;
    }
    this.loadRooms();
    this.api.listGames().subscribe({
      next: res => {
        this.games = extractList(res, 'games').filter(g => g?.fileUrl);
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  loadRooms(): void {
    this.api.listRooms().subscribe({
      next: res => {
        this.rooms = extractList(res, 'rooms');
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: e => {
        this.error = e?.error?.message || 'Não foi possível carregar as salas.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  get list(): any[] {
    return this.filter === 'open' ? this.rooms.filter(r => this.isOpen(r)) : this.rooms;
  }

  get openCount(): number {
    return this.rooms.filter(r => this.isOpen(r)).length;
  }

  isOpen(r: any): boolean {
    return r.players < r.maxPlayers;
  }

  hostLabel(r: any): string {
    return r.isHost ? 'Sua sala' : 'Sala de ' + r.host;
  }

  hostAvatar(room: { hostId: number; members?: { id: number; avatar?: string | null }[] }): string | null {
    const avatar = room.members?.find(member => member.id === room.hostId)?.avatar;
    return typeof avatar === 'string' ? avatar : null;
  }

  openCreate(): void {
    this.error = '';
    this.selectedGameId = this.games[0]?.id ?? null;
    this.maxPlayers = 2;
    this.showCreate = true;
  }

  confirmCreate(): void {
    if (this.busy || this.selectedGameId == null) return;
    this.busy = true;
    this.api.createRoom(this.selectedGameId, this.maxPlayers).subscribe({
      next: res => {
        const room = res?.data?.room;
        this.busy = false;
        this.showCreate = false;
        if (room) this.router.navigate(['/multiplayer', room.id]);
        else this.loadRooms();
      },
      error: e => {
        this.error = e?.error?.message || 'Não foi possível criar a sala.';
        this.busy = false;
        this.cdr.detectChanges();
      }
    });
  }

  join(r: any): void {
    if (this.busy) return;
    if (r.joined) {
      this.router.navigate(['/multiplayer', r.id]);
      return;
    }
    if (!this.isOpen(r)) return;
    this.busy = true;
    this.api.join(r.id).subscribe({
      next: res => {
        this.busy = false;
        this.router.navigate(['/multiplayer', res?.data?.room?.id ?? r.id]);
      },
      error: e => {
        this.error = e?.error?.message || 'Não foi possível entrar na sala.';
        this.busy = false;
        this.loadRooms();
      }
    });
  }

  leave(r: any): void {
    if (this.busy) return;
    this.busy = true;
    this.api.leave(r.id).subscribe({
      next: () => {
        this.busy = false;
        this.loadRooms();
      },
      error: e => {
        this.error = e?.error?.message || 'Não foi possível sair da sala.';
        this.busy = false;
        this.loadRooms();
      }
    });
  }
}
