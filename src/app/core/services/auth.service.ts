import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environments';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private apiUrl = environment.apiUrl;

  private tokenKey = '@archv:token';
  private userKey  = '@archv:user';

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private authState = new BehaviorSubject<boolean>(this.hasToken());

  constructor() {}

  private hasToken(): boolean {
    return this.isBrowser ? !!localStorage.getItem(this.tokenKey) : false;
  }

  isAuthenticated(): boolean {
    return this.authState.value;
  }

  getToken(): string | null {
    return this.isBrowser ? localStorage.getItem(this.tokenKey) : null;
  }

  getUserName(): string {
    const name = this.getStoredUser()?.name;
    return typeof name === 'string' && name.trim() ? name.trim() : 'Player 1';
  }

  updateCachedDisplayName(name: string, sessionToken: string | null): void {
    this.updateCachedIdentity({ name }, sessionToken);
  }

  updateCachedUsername(username: string, sessionToken: string | null): void {
    this.updateCachedIdentity({ username }, sessionToken);
  }

  private updateCachedIdentity(changes: { name?: string; username?: string }, sessionToken: string | null): void {
    try {
      if (!sessionToken || sessionToken !== this.getToken()) return;
      const user = this.getStoredUser();
      if (user) localStorage.setItem(this.userKey, JSON.stringify({ ...user, ...changes }));
    } catch {
      // The server has already saved the profile.
    }
  }

  private getStoredUser(): { name?: string } | null {
    if (!this.isBrowser) return null;
    try {
      const user = JSON.parse(localStorage.getItem(this.userKey) ?? 'null');
      return user && typeof user === 'object' && !Array.isArray(user) ? user : null;
    } catch {
      return null;
    }
  }

  getUserRole(): string {
    if (!this.isBrowser) return 'user';
    const userStr = localStorage.getItem(this.userKey);
    if (userStr) {
      const user = JSON.parse(userStr);
      return user.role;
    }
    return 'user';
  }

  getCachedAvatar(): string | null | undefined {
    if (!this.isBrowser) return undefined;
    try {
      const avatar = JSON.parse(localStorage.getItem(this.userKey) ?? 'null')?.avatar;
      return typeof avatar === 'string' || avatar === null ? avatar : undefined;
    } catch {
      return undefined;
    }
  }

  isAdmin(): boolean {
    return this.getUserRole() === 'admin';
  }

    login(credentials: { email?: string; username?: string; password: string }): Observable<any> {
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.post(`${this.apiUrl}/auth/login`, credentials, { headers }).pipe(
      tap((response: any) => {
        if (response.success && this.isBrowser) {
          localStorage.setItem(this.tokenKey, response.data.token);
          localStorage.setItem(this.userKey, JSON.stringify(response.data.user));
          this.authState.next(true);
        }
      })
    );
  }

  register(userData: { name: string; email: string; password: string }): Observable<any> {
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    return this.http.post(`${this.apiUrl}/auth/register`, userData, { headers });
  }

  logout(redirectTo = '/login'): void {
    if (this.isBrowser) {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.userKey);
    }
    this.authState.next(false);
    this.router.navigate([redirectTo]);
  }

  loginWithGoogle(): void {
    if (this.isBrowser) {
      window.location.href = new URL('/auth/google', environment.apiUrl).href;
    }
  }

  handleGoogleCallback(token: string, name: string, role: string): void {
    if (this.isBrowser) {
      localStorage.setItem(this.tokenKey, token);
      localStorage.setItem(this.userKey, JSON.stringify({ name, role }));
      sessionStorage.setItem('show-welcome', '1');
      this.authState.next(true);
    }
  }
}
