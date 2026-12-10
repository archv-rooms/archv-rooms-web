import { Component, OnInit, OnDestroy, HostListener, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MultiplayerService } from '../../../core/services/multiplayer.service';
import { MultiplayerShellComponent } from '../shell/multiplayer-shell.component';
import { UserAvatarComponent } from '../../../shared/components/user-avatar/user-avatar.component';

@Component({
  selector: 'app-room-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, MultiplayerShellComponent, UserAvatarComponent],
  templateUrl: './room-lobby.component.html',
  styleUrls: ['./room-lobby.component.scss']
})
export class RoomLobbyComponent implements OnInit, OnDestroy {
  private api = inject(MultiplayerService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  roomId = 0;
  room: any = null;
  readyIds: number[] = [];
  messages: any[] = [];
  meId: number | null = null;
  text = '';
  error = '';
  showHelp = false;

  private timer: any;
  private closed = false;
  private handledStartedAt: string | null | undefined = undefined;

  ngOnInit(): void {
    this.roomId = Number(this.route.snapshot.paramMap.get('id'));
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 2000);
  }

  // Ao destruir a tela só para de atualizar. NÃO sai da sala,
  // para o jogo poder abrir sem fechar a sala para os outros.
  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  // Fechou a aba ou o navegador: aí sim sai da sala
  @HostListener('window:beforeunload')
  onPageClose(): void {
    if (!this.closed) this.api.leaveOnUnload(this.roomId);
  }

  private apply(d: any): void {
    this.room = d.room;
    this.readyIds = d.ready || [];
    this.messages = d.messages || [];
    this.meId = d.me;
    this.cdr.detectChanges();
  }

  refresh(): void {
    this.api.state(this.roomId).subscribe({
      next: res => {
        const d = res?.data;
        if (!d) return;
        this.apply(d);
        if (this.handledStartedAt === undefined) {
          this.handledStartedAt = d.startedAt || null;
        } else if (d.startedAt && d.startedAt !== this.handledStartedAt) {
          this.handledStartedAt = d.startedAt;
          this.openGame();
        }
      },
      error: e => {
        if ((e.status === 404 || e.status === 403) && !this.closed) {
          this.closed = true;
          clearInterval(this.timer);
          alert('A sala foi fechada.');
          this.router.navigate(['/multiplayer']);
        }
      }
    });
  }

  get isHost(): boolean {
    return !!this.room?.isHost;
  }

  get members(): any[] {
    const list = (this.room?.members || []).map((m: any) => ({
      id: m.id,
      name: m.username || m.name || 'jogador',
      avatar: typeof m.avatar === 'string' ? m.avatar : null,
      isHost: m.id === this.room.hostId,
      isMe: m.id === this.meId,
      ready: this.readyIds.includes(m.id)
    }));
    return list.sort((a: any, b: any) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0));
  }

  get slots(): any[] {
    const m = this.members;
    return Array.from({ length: this.room?.maxPlayers || 0 }).map((_, i) => m[i] || null);
  }

  trackSlot(index: number, member: { id: number } | null): number | string {
    return member?.id ?? `empty-${index}`;
  }

  get me(): any {
    return this.members.find(m => m.isMe);
  }

  get others(): any[] {
    return this.members.filter(m => !m.isHost);
  }

  get allReady(): boolean {
    return this.others.length > 0 && this.others.every(m => m.ready);
  }

  get canStart(): boolean {
    return this.isHost && this.allReady;
  }

  get recent(): any[] {
    return this.messages.slice(-30);
  }

  get hint(): string {
    if (this.isHost) {
      if (this.members.length < 2) return 'Aguardando outro jogador entrar';
      return this.allReady ? 'Todos prontos!' : 'Aguardando todos ficarem prontos';
    }
    return this.me?.ready
      ? 'Aguardando o anfitrião iniciar'
      : 'Clique em "Estou pronto" quando quiser jogar';
  }

  toggleReady(): void {
    const next = !this.readyIds.includes(this.meId as number);
    this.api.ready(this.roomId, next).subscribe({
      next: res => this.apply(res.data),
      error: () => {
        this.error = 'Não foi possível marcar pronto.';
        this.cdr.detectChanges();
      }
    });
  }

  startGame(): void {
    this.api.start(this.roomId).subscribe({
      next: res => {
        this.handledStartedAt = res.data.startedAt;
        this.apply(res.data);
        this.openGame();
      },
      error: e => {
        this.error = e?.error?.message || 'Não foi possível iniciar.';
        this.cdr.detectChanges();
      }
    });
  }

  send(): void {
    const content = this.text.trim();
    if (!content) return;
    this.text = '';
    this.api.send(this.roomId, content).subscribe({
      next: res => this.apply(res.data),
      error: () => {
        this.error = 'Não foi possível enviar a mensagem.';
        this.cdr.detectChanges();
      }
    });
  }

  // No site o jogo abre na página do jogo (/rooms/:gameId).
  // Lá: clicar em Jogar e depois em 🌐 ONLINE.
  openGame(): void {
    if (!this.room?.fileUrl) {
      this.error = 'O arquivo deste jogo não está disponível.';
      this.cdr.detectChanges();
      return;
    }
    this.router.navigate(['/rooms', this.room.gameId]);
  }

  // Sair de verdade: avisa a API e volta para a lista
  leave(): void {
    if (this.isHost && !confirm('Como você é o dono, sair fecha a sala para todos. Continuar?')) return;
    this.closed = true;
    clearInterval(this.timer);
    this.api.leave(this.roomId).subscribe({
      next: () => this.router.navigate(['/multiplayer']),
      error: () => this.router.navigate(['/multiplayer'])
    });
  }
}
