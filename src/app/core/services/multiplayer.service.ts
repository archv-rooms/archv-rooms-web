import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environments';

@Injectable({ providedIn: 'root' })
export class MultiplayerService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  private opts() {
    const token = localStorage.getItem('@archv:token');
    return token ? { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) } : {};
  }

  listRooms() {
    return this.http.get<any>(`${this.base}/rooms`, this.opts());
  }

  listGames() {
    return this.http.get<any>(`${this.base}/games`, this.opts());
  }

  createRoom(gameId: number, maxPlayers: number) {
    return this.http.post<any>(`${this.base}/rooms`, { gameId, maxPlayers }, this.opts());
  }

  join(id: number) {
    return this.http.post<any>(`${this.base}/rooms/${id}/join`, {}, this.opts());
  }

  leave(id: number) {
    return this.http.post<any>(`${this.base}/rooms/${id}/leave`, {}, this.opts());
  }

  // Usado ao fechar a aba: fetch com keepalive continua mesmo com a página fechando
  leaveOnUnload(id: number): void {
    const token = localStorage.getItem('@archv:token');
    if (!token) return;
    try {
      fetch(`${this.base}/rooms/${id}/leave`, {
        method: 'POST',
        keepalive: true,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}'
      });
    } catch {}
  }

  state(id: number) {
    return this.http.get<any>(`${this.base}/rooms/${id}/state`, this.opts());
  }

  ready(id: number, ready: boolean) {
    return this.http.post<any>(`${this.base}/rooms/${id}/ready`, { ready }, this.opts());
  }

  start(id: number) {
    return this.http.post<any>(`${this.base}/rooms/${id}/start`, {}, this.opts());
  }

  send(id: number, content: string) {
    return this.http.post<any>(`${this.base}/rooms/${id}/messages`, { content }, this.opts());
  }
}

// Mesma lógica do extractList do mobile
export function extractList(body: any, key: string): any[] {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.data)) return body.data;
  if (body?.data && Array.isArray(body.data[key])) return body.data[key];
  return [];
}