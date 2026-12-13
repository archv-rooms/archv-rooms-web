import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { PreferencesBarSettingComponent } from '../../shared/components/site-preferences/preferences-bar-setting.component';
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';
import { LinkedIdentitiesComponent } from './linked-identities.component';
import { Component, OnInit, AfterViewInit, inject, ChangeDetectorRef, DestroyRef, HostListener, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ImageCropperComponent, ImageCroppedEvent, ImageTransform } from 'ngx-image-cropper';
import { AuthService } from '../../core/services/auth.service';
import { UserService, UserProfile, Subscription } from '../../core/services/user.service';
import { AccountAvatarService } from '../../core/services/account-avatar.service';
import { INCORRECT_CURRENT_PASSWORD } from '../../core/interceptors/auth.interceptor';
import { RevealDirective, CountUpDirective } from '../../shared/scroll-fx.directive';
import {
  DISPLAY_NAME_MAX_LENGTH,
  DisplayNameFieldDirective,
  displayNameLength,
  displayNameValidator,
  normalizeDisplayName,
} from '../../shared/display-name-field.directive';
import { normalizeUsername, USERNAME_FORMAT_MESSAGE, USERNAME_MAX_LENGTH } from '../../shared/username';

type Tab = 'overview' | 'settings' | 'payments';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, ReactiveFormsModule, RevealDirective, CountUpDirective, DisplayNameFieldDirective, PreferencesBarSettingComponent, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent, ImageCropperComponent, LinkedIdentitiesComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit, AfterViewInit {

  private router = inject(Router);
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private accountAvatar = inject(AccountAvatarService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);

  user: UserProfile | null = null;
  activeSubscription: Subscription | null = null;

  userStats = {
    gamesInLibrary: 0,
    roomsAccessed:  0,
    daysActive:     0,
    signalLevel:    'NVL_00',
    signalPct:      0,
  };

  isLoggedIn   = false;
  isLoading    = true;
  errorMessage = '';
  isAdmin      = false;
  menuOpen     = false;

  activeTab: Tab = typeof window !== 'undefined' && window.location.hash.startsWith('#oauthLink=') ? 'settings' : 'overview';
  readonly tabs: ReadonlyArray<{ id: Tab; label: string }> = [
    { id: 'overview', label: 'Visão geral' },
    { id: 'settings', label: 'Configurações' },
    { id: 'payments', label: 'Pagamentos' },
  ];

  activityLog: { type: string; icon: string; text: string; time: string }[] = [];

  payments: any[] = [];
  loadingPayments = false;

  readonly displayNameMaxLength = DISPLAY_NAME_MAX_LENGTH;
  readonly displayName = new FormControl('', { nonNullable: true, validators: displayNameValidator(1) });
  readonly usernameMaxLength = USERNAME_MAX_LENGTH;
  readonly usernameFormatMessage = USERNAME_FORMAT_MESSAGE;
  readonly username = new FormControl('', { nonNullable: true });
  savingUsername = false;
  usernameSaved = false;
  usernameError = '';
  editForm = { email: '', bio: '', bioPublic: false };
  savingBio = false;
  bioStatus = '';
  pwForm   = { current: '', new: '', confirm: '' };
  prefs    = { emailNotif: true, newsletter: false };
  savingPrivacy = false;
  privacyStatus = '';

  // ── Alteração de e-mail ──
  newEmail = '';
  emailPassword = '';
  emailChangeLoading = false;
  emailChangeMsg = '';
  emailChangeError = '';

  savingProfile = false;
  saveSuccess   = false;
  saveError     = '';

  uploadingAvatar = false;
  avatarSuccess   = '';
  avatarError     = '';

  // ── Corte do avatar ──
  cropFile: File | null = null;
  croppedBlob: Blob | null = null;
  cropZoom = 1;
  cropTransform: ImageTransform = { scale: 1 };

  // ── Zoom da foto (lightbox) ──
  avatarZoom = signal<{ src: string; name: string } | null>(null);

  pwSuccess = false;
  pwError   = '';

  linkCopied = false;

  get displayNameCount(): number {
    return displayNameLength(this.displayName.value);
  }

  get pwStrength(): number {
    const p = this.pwForm.new;
    if (!p) return 0;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  }

  ngOnInit(): void {
    this.isLoggedIn = this.authService.isAuthenticated();
    this.isAdmin = this.authService.getUserRole() === 'admin';
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.loadProfile(), 0);
  }

  // ── Menu do usuário ──
  get userInitial(): string {
    return (this.user?.name || this.authService.getUserName() || '?').trim().charAt(0).toUpperCase();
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

  @HostListener('document:keydown.escape')
  onEscape(): void {
    // o zoom fecha primeiro; depois o modal de corte
    if (this.avatarZoom()) { this.closeAvatarZoom(); return; }
    if (this.cropFile) this.cancelCrop();
  }

  // ── Zoom da foto ──
  /** pega a imagem que o appUserAvatar já desenhou na tela (funciona com qualquer URL/token) */
  openAvatarZoom(event: Event): void {
    event.stopPropagation();
    const box = event.currentTarget as HTMLElement;

    let src = '';
    const img = box.querySelector('img');
    if (img) {
      src = img.currentSrc || img.src || '';
    } else {
      // caso o componente use background-image em vez de <img>
      const holder = box.querySelector<HTMLElement>('span') ?? box;
      const bg = getComputedStyle(holder).backgroundImage;
      const m = bg && bg !== 'none' ? bg.match(/url\(["']?(.*?)["']?\)/) : null;
      src = m?.[1] ?? '';
    }

    if (!src) return; // só tem a inicial, nada para ampliar
    this.avatarZoom.set({ src, name: this.user?.name || '' });
  }

  closeAvatarZoom(): void {
    this.avatarZoom.set(null);
  }

  // ── Dados ──
  loadProfile(): void {
    this.isLoading    = true;
    this.errorMessage = '';

    this.userService.getProfile().subscribe({
      next: (response) => {
        this.user = response.data.user;

        if (this.user.subscriptions?.length > 0) {
          this.activeSubscription = this.user.subscriptions[0];
        }

        this.displayName.reset(this.user.name || '');
        this.username.reset(this.user.username || '');
        this.editForm = {
          email:     this.user.email || '',
          bio:       this.user.bio ?? '',
          bioPublic: this.user.bioPublic ?? false,
        };

        this.isLoggedIn = this.authService.isAuthenticated();

        this.userStats = {
          gamesInLibrary: 0,
          roomsAccessed:  0,
          daysActive:     this.calcDaysActive(this.user.createdAt),
          signalLevel:    this.activeSubscription
            ? 'NVL_0' + (this.activeSubscription.plan.accessLevel || 1)
            : 'NVL_00',
          signalPct: this.activeSubscription
            ? Math.min(this.activeSubscription.plan.accessLevel * 20, 100)
            : 5,
        };

        this.activityLog = [
          { type: 'sync', icon: '◈', text: 'Login registrado com sucesso',  time: 'agora' },
          { type: 'data', icon: '▸', text: 'Perfil carregado',              time: 'agora' },
          { type: 'info', icon: '▹', text: 'Sessão iniciada em archv.rooms', time: 'agora' },
        ];

        this.isLoading = false;
        this.isAdmin = this.authService.getUserRole() === 'admin';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading    = false;
        this.errorMessage = err.error?.message || 'Erro ao carregar perfil.';
        this.cdr.detectChanges();
      }
    });
  }

  loadPayments(): void {
    this.loadingPayments = true;
    this.userService.getPaymentHistory().subscribe({
      next: (res) => {
        this.payments = res.data.payments;
        this.loadingPayments = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingPayments = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Avatar: escolher → cortar → enviar ──
  onAvatarFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite escolher o mesmo arquivo de novo depois
    if (!file || this.uploadingAvatar) return;

    this.avatarError   = '';
    this.avatarSuccess = '';

    if (!file.type.startsWith('image/')) {
      this.avatarError = 'Escolha um arquivo de imagem.';
      return;
    }

    this.croppedBlob   = null;
    this.cropZoom      = 1;
    this.cropTransform = { scale: 1 };
    this.cropFile      = file; // abre o modal
  }

  onImageCropped(event: ImageCroppedEvent): void {
    this.croppedBlob = event.blob ?? null;
  }

  onCropLoadFailed(): void {
    this.cropFile    = null;
    this.croppedBlob = null;
    this.avatarError = 'Não foi possível abrir essa imagem.';
    this.cdr.detectChanges();
  }

  setCropZoom(value: number): void {
    this.cropZoom      = value;
    this.cropTransform = { scale: value };
  }

  cancelCrop(): void {
    this.cropFile    = null;
    this.croppedBlob = null;
  }

  applyCrop(): void {
    if (!this.croppedBlob) return;
    const blob = this.croppedBlob;
    const file = new File([blob], 'avatar.jpg', { type: blob.type || 'image/jpeg' });
    this.cancelCrop();
    this.uploadAvatarFile(file);
  }

  private uploadAvatarFile(file: File): void {
    if (this.uploadingAvatar) return;
    const token = this.authService.getToken();
    this.uploadingAvatar = true;
    this.avatarError     = '';
    this.avatarSuccess   = '';
    this.userService.updateAvatarFile(file).subscribe({
      next: (res) => {
        if (this.user) this.user.avatar = res.data.avatar;
        this.accountAvatar.update(res.data.avatar, token);
        this.uploadingAvatar = false;
        this.avatarSuccess   = '✓ Avatar atualizado';
        setTimeout(() => { this.avatarSuccess = ''; this.cdr.detectChanges(); }, 3000);
        this.cdr.detectChanges();
      },
      error: error => {
        this.uploadingAvatar = false;
        const message = error.error?.message;
        this.avatarError = error.status === 413
          ? 'A imagem do avatar deve ter até 10 MB.'
          : typeof message === 'string' && message ? message : 'Erro ao enviar o arquivo.';
        this.cdr.detectChanges();
      }
    });
  }

  saveProfile(): void {
    if (this.savingProfile) return;
    this.saveSuccess = false;
    this.saveError = '';

    if (this.displayName.invalid) {
      this.displayName.markAsTouched();
      return;
    }

    this.savingProfile = true;

    this.userService.updateName(normalizeDisplayName(this.displayName.value)).subscribe({
      next: (res) => {
        if (this.user) this.user.name = res.data.name;
        this.displayName.reset(res.data.name);
        this.savingProfile     = false;
        this.saveSuccess       = true;
        setTimeout(() => { this.saveSuccess = false; this.cdr.detectChanges(); }, 3000);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.savingProfile = false;
        this.saveError     = err.error?.message || 'Erro ao salvar o nome.';
        this.cdr.detectChanges();
      }
    });
  }

  saveUsername(): void {
    if (!this.user || this.savingUsername) return;
    const username = normalizeUsername(this.username.value);
    this.usernameSaved = false;
    this.usernameError = '';

    if (!username) {
      this.usernameError = this.usernameFormatMessage;
      return;
    }

    this.savingUsername = true;
    this.userService.updateUsername(username).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.savingUsername = false;
        if (this.user) this.user.username = response.data.username;
        this.username.reset(response.data.username);
        this.usernameSaved = true;
        this.cdr.markForCheck();
      },
      error: error => {
        this.savingUsername = false;
        const message = error.error?.message;
        this.usernameError = typeof message === 'string' && message ? message : 'Erro ao salvar o nick.';
        this.cdr.markForCheck();
      }
    });
  }

  // ── Alteração de e-mail ──
  requestEmailChange(): void {
    if (this.emailChangeLoading) return;
    this.emailChangeMsg   = '';
    this.emailChangeError = '';

    const email = this.newEmail.trim();
    if (!email || !this.emailPassword) {
      this.emailChangeError = 'Informe o novo e-mail e a senha atual.';
      return;
    }

    this.emailChangeLoading = true;
    this.userService.requestEmailChange(email, this.emailPassword)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (res) => {
          this.emailChangeLoading = false;
          this.emailChangeMsg = res.message || 'Enviamos um link de confirmação para o novo e-mail.';
          if (this.user) this.user.pendingEmail = res.data?.pendingEmail ?? email;
          this.newEmail = '';
          this.emailPassword = '';
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.emailChangeLoading = false;
          const message = err.error?.message;
          this.emailChangeError = err.error?.code === 'INVALID_CURRENT_PASSWORD' ? INCORRECT_CURRENT_PASSWORD
            : typeof message === 'string' && message ? message : 'Erro ao solicitar a alteração.';
          this.cdr.detectChanges();
        }
      });
  }

  cancelEmailChange(): void {
    this.emailChangeMsg   = '';
    this.emailChangeError = '';
    this.userService.cancelEmailChange()
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          if (this.user) this.user.pendingEmail = null;
          this.emailChangeMsg = 'Solicitação cancelada.';
          this.cdr.detectChanges();
        },
        error: (err) => {
          const message = err.error?.message;
          this.emailChangeError = typeof message === 'string' && message ? message : 'Erro ao cancelar.';
          this.cdr.detectChanges();
        }
      });
  }

  saveBio(): void {
    if (!this.user || this.savingBio || this.editForm.bio.length > 160) return;
    this.savingBio = true;
    this.bioStatus = '';
    this.userService.updateBio(this.editForm.bio || null, this.editForm.bioPublic)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ data }) => {
          if (this.user) Object.assign(this.user, data);
          this.editForm.bio = data.bio ?? '';
          this.editForm.bioPublic = data.bioPublic;
          this.savingBio = false;
          this.bioStatus = 'Bio atualizada.';
          this.cdr.markForCheck();
        },
        error: () => {
          this.savingBio = false;
          this.bioStatus = 'Erro ao salvar a bio.';
          this.cdr.markForCheck();
        }
      });
  }

  togglePrivacy(): void {
    const user = this.user;
    if (typeof user?.isPrivate !== 'boolean' || this.savingPrivacy) return;
    this.savingPrivacy = true;
    this.privacyStatus = '';
    this.userService.updatePrivacy(!user.isPrivate).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        if (this.user?.id === user.id) this.user.isPrivate = data.isPrivate;
        this.savingPrivacy = false;
        this.privacyStatus = 'Privacidade da conta atualizada.';
        this.cdr.markForCheck();
      },
      error: () => {
        this.savingPrivacy = false;
        this.privacyStatus = 'Erro ao atualizar a privacidade da conta.';
        this.cdr.markForCheck();
      }
    });
  }

  calcDaysActive(createdAt: string): number {
    if (!createdAt) return 0;
    return Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
  }

  getInitials(): string {
    const name = this.user?.name || this.authService.getUserName() || '??';
    return name.slice(0, 2).toUpperCase();
  }

  getPlanName(): string {
    return this.activeSubscription?.plan?.name || 'GRATUITO';
  }

  getPlanDesc(): string {
    const level = this.activeSubscription?.plan?.accessLevel || 0;
    if (level === 0) return 'Acesso básico ao acervo público. Sem downloads.';
    if (level === 1) return 'Acesso ao acervo completo com downloads mensais.';
    return 'Acesso irrestrito e downloads ilimitados.';
  }

  getPlanFeatures(): string[] {
    const plan = this.activeSubscription?.plan;
    if (!plan) return ['Acervo público (200 artefatos)', 'Sem downloads', 'Suporte básico'];
    return [
      `Acervo nível ${plan.accessLevel}`,
      `R$ ${plan.price}/mês`,
      plan.description || 'Acesso ao arquivo',
      'Suporte prioritário',
    ];
  }

  getPwLabel(): string {
    return ['Fraca', 'Razoável', 'Boa', 'Forte', 'Excelente'][this.pwStrength] || '';
  }

  setTab(tab: Tab): void {
    this.activeTab = tab;
    if (tab === 'payments' && this.payments.length === 0) {
      this.loadPayments();
    }
  }

  navigateTabs(event: KeyboardEvent, tablist: HTMLElement): void {
    const index = this.tabs.findIndex(tab => tab.id === this.activeTab);
    const last = this.tabs.length - 1;
    const destinations: Partial<Record<string, number>> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    const destination = destinations[event.key];
    if (typeof destination !== 'number') return;

    event.preventDefault();
    const tab = this.tabs[destination];
    this.setTab(tab.id);
    tablist.querySelector<HTMLButtonElement>(`#profile-tab-${tab.id}`)?.focus();
  }

  // ── Navegação / ações ──
  navigate(path: string): void { this.router.navigate([path]); }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  openEditModal(): void { this.setTab('settings'); }

  isActive(path: string): boolean { return this.router.url === path; }

  copyProfileLink(): void {
    const name = this.user?.name || 'user';
    navigator.clipboard.writeText(`${window.location.origin}/u/${name}`).then(() => {
      this.linkCopied = true;
      this.cdr.detectChanges();
      setTimeout(() => { this.linkCopied = false; this.cdr.detectChanges(); }, 2000);
    });
  }

  changePassword(): void {
    this.pwError   = '';
    this.pwSuccess = false;
    if (!this.pwForm.current || !this.pwForm.new || !this.pwForm.confirm) {
      this.pwError = 'Preencha todos os campos.';
      return;
    }
    if (this.pwForm.new !== this.pwForm.confirm) {
      this.pwError = 'As senhas não coincidem.';
      return;
    }
    if (this.pwStrength < 2) {
      this.pwError = 'Senha muito fraca.';
      return;
    }
    // TODO: chamar o backend (ex.: this.userService.changePassword(...)).
    // Hoje só mostra sucesso, sem trocar a senha de verdade.
    this.pwSuccess = true;
    this.pwForm    = { current: '', new: '', confirm: '' };
    setTimeout(() => { this.pwSuccess = false; this.cdr.detectChanges(); }, 3000);
  }

  confirmDeleteAccount(): void {
    if (confirm('Atenção: esta ação é irreversível. Confirma a exclusão da sua conta?')) {
      // TODO: this.userService.deleteAccount().subscribe(...)
    }
  }

}
