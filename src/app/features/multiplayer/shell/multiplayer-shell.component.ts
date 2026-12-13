import { Component, HostListener, Input, OnInit, ViewEncapsulation, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HeaderActionsComponent } from '../../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../../shared/components/mobile-navigation/mobile-navigation.component';
import { UserAvatarComponent } from '../../../shared/components/user-avatar/user-avatar.component';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  activeIcon?: string;
  auth?: boolean;
  admin?: boolean;
}

@Component({
  selector: 'app-multiplayer-shell',
  standalone: true,
  imports: [CommonModule, HeaderActionsComponent, UserAvatarComponent, MobileNavigationComponent],
  templateUrl: './multiplayer-shell.component.html',
  styleUrls: ['./multiplayer-shell.component.scss'],
  // None: os estilos (px-btn, card, modal...) valem também para o conteúdo das telas
  encapsulation: ViewEncapsulation.None
})
export class MultiplayerShellComponent implements OnInit {
  private router = inject(Router);

  @Input() active = '/multiplayer';

  isLoggedIn = false;
  isAdmin = false;
  userName = '';
  menuOpen = false;

  readonly navItems: NavItem[] = [
    { path: '/home', label: 'Home', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
    { path: '/library', label: 'Biblioteca', icon: 'M3 6h18M3 10h18M3 14h12M3 18h8' },
    { path: '/pricing', label: 'Planos', icon: 'M3 7l4 4 5-6 5 6 4-4-2 11H5L3 7zM5 21h14' },
    { path: '/donate', label: 'Apoiar', icon: 'M12 21C12 21 3 14.5 3 8.5a4.5 4.5 0 0 1 9-.5 4.5 4.5 0 0 1 9 .5c0 6-9 12.5-9 12.5z' },
    { path: '/profile', label: 'Perfil', auth: true, icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 20c0-4 3.6-7 8-7s8 3 8 7' },
    { path: '/friends', label: 'Amigos', auth: true, icon: 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85' },
    {
      path: '/multiplayer',
      label: 'Multiplayer',
      auth: true,
      icon: 'M5 6h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM6 12h4M8 10v4M16 11h.01M18 13h.01',
      activeIcon: 'M5 6h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z M7 11V9h2v2h2v2H9v2H7v-2H5v-2z M15 10h2v2h-2z M18 13h2v2h-2z',
    },
    { path: '/leaderboard', label: 'Placar', icon: 'M3 20h18M8 20V10m4 10V4m4 16v-6' },
    { path: '/history', label: 'Histórico', auth: true, icon: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 3' },
    { path: '/admin', label: 'Admin', admin: true, icon: 'M12 2l3 7h7l-6 4.5 2.3 7L12 17l-6.3 3.5L8 13 2 8.5h7z' }
  ];

  ngOnInit(): void {
    this.isLoggedIn = !!localStorage.getItem('@archv:token');
    try {
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.userName = user?.username || user?.name || user?.email || 'USER';
      this.isAdmin = user?.role === 'admin';
    } catch {
      this.userName = 'USER';
    }
  }

  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  visible(it: NavItem): boolean {
    if (it.admin) return this.isAdmin;
    if (it.auth) return this.isLoggedIn;
    return true;
  }

  isActive(path: string): boolean {
    return this.active === path;
  }

  navigate(path: string): void {
    this.menuOpen = false;
    this.router.navigate([path]);
  }

  toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  logout(): void {
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    this.menuOpen = false;
    this.router.navigate(['/home']);
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.menuOpen = false;
  }
}
