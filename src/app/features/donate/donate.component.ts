import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, OnDestroy, inject, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environments';

@Component({
  selector: 'app-donate',
  standalone: true,
  imports: [TranslatePipe, CommonModule, RouterModule, FormsModule, UserAvatarComponent, SupportLinkComponent],
  templateUrl: './donate.component.html',
  styleUrls: ['./donate.component.scss']
})
export class DonateComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private http = inject(HttpClient);

  isLoggedIn = false;
  userName = '';
  userEmail = '';
  isAdmin = false;
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  readonly quickAmounts = [5, 10, 20, 50];

  donorName = '';
  donorEmail = '';
  donationAmount: number | null = null;

  isProcessing = false;
  errorMessage = '';

  ngOnInit(): void {
    this.checkAuth();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
  }

  private checkAuth(): void {
    const token = localStorage.getItem('@archv:token');
    this.isLoggedIn = !!token;
    try {
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.userName = user?.name?.trim() || '';
      this.userEmail = user?.email ?? '';
      this.donorName = this.userName;
      this.donorEmail = this.userEmail;
      this.isAdmin = user?.role === 'admin';
    } catch {
      this.userName = '';
    }
  }

  logout(): void {
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    this.isLoggedIn = false;
    this.userName = '';
    this.isAdmin = false;
    this.menuOpen = false;
    this.router.navigate(['/home']);
  }

  // ── Menu do usuário ──
  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  go(path: string): void {
    this.menuOpen = false;
    this.navigate(path);
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  navigate(path: string): void {
    this.router.navigate([path]);
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }

  // ── Easter egg: 3 cliques rápidos no ícone Home ──
  onHomeIconClick(): void {
    this.eggClickCount++;
    clearTimeout(this.eggClickTimer);
    if (this.eggClickCount >= 3) {
      this.eggClickCount = 0;
      this.triggerJumpscare();
      return;
    }
    this.eggClickTimer = setTimeout(() => {
      this.eggClickCount = 0;
      this.navigate('/home');
    }, 300);
  }

  triggerJumpscare(): void {
    if (this.jumpscareActive) return;
    this.jumpscareActive = true;
    this.jumpscareTimer = setTimeout(() => this.dismissJumpscare(), 24000);
  }

  dismissJumpscare(): void {
    this.jumpscareActive = false;
    clearTimeout(this.jumpscareTimer);
  }

  // ── Doação ──
  setAmount(value: number): void {
    this.donationAmount = value;
    this.errorMessage = '';
  }

  startDonation(): void {
    if (this.isProcessing) return;
    this.errorMessage = '';

    const amount = Number(this.donationAmount);
    if (!amount || amount <= 0 || !isFinite(amount)) {
      this.errorMessage = 'Informe um valor válido para a doação.';
      return;
    }

    const email = (this.donorEmail || '').trim();
    if (!email) {
      this.errorMessage = 'Informe seu e-mail para receber a confirmação.';
      return;
    }

    this.isProcessing = true;

    this.http.post<any>(`${environment.apiUrl}/donation`, {
      amount,
      name: (this.donorName || '').trim() || 'Apoiador',
      email
    }).subscribe({
      next: (response) => {
        if (response?.success && response?.data?.initPoint) {
          window.location.href = response.data.initPoint;
        } else {
          this.errorMessage = 'Erro ao iniciar doação. Tente novamente.';
          this.isProcessing = false;
        }
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erro ao iniciar doação. Tente novamente.';
        this.isProcessing = false;
      }
    });
  }
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';