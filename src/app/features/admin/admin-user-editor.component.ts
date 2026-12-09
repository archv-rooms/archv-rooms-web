import { afterNextRender, ChangeDetectorRef, Component, ElementRef, inject, input, OnInit, output, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Plan, PlanService } from '../../core/services/plan.service';
import { AdminUserSettings, AdminUserSettingsChanges, UserService } from '../../core/services/user.service';

@Component({
  selector: 'app-admin-user-editor',
  imports: [FormsModule, TranslatePipe],
  template: `
    <dialog #dialog aria-labelledby="admin-user-management-title" (cancel)="cancel($event)">
      <h2 id="admin-user-management-title">{{ 'Editar dados do usuário' | t }}</h2>
      <p>{{ target().name }} · #{{ target().id }}</p>

      @if (loading) { <p role="status">{{ 'Aguarde' | t }}</p> }
      @if (initial) {
        <form (ngSubmit)="save()">
          <label>
            {{ 'Horas jogadas' | t }}
            <input type="number" min="0" step="any" name="hours" [(ngModel)]="hours" required [disabled]="saving">
          </label>
          <label>
            {{ 'Plano ativo' | t }}
            <select name="plan" [(ngModel)]="planId" [disabled]="saving || !plansReady">
              <option [ngValue]="null">{{ 'Sem plano' | t }}</option>
              @if (showCurrentPlan) {
                <option [ngValue]="initial.activePlanId">{{ 'Plano atual' | t }} #{{ initial.activePlanId }}</option>
              }
              @for (plan of plans; track plan.id) { <option [ngValue]="plan.id">{{ plan.name }}</option> }
            </select>
          </label>
          @if (planError) { <p role="status">{{ 'Edite as outras opções enquanto a lista de planos estiver indisponível.' | t }}</p> }
          <label>
            {{ 'Status da conta' | t }}
            <select name="status" [(ngModel)]="status" [disabled]="saving">
              <option value="active">{{ 'Ativa' | t }}</option>
              <option value="suspended">{{ 'Suspensa' | t }}</option>
            </select>
          </label>
          <label>
            {{ 'Motivo para auditoria' | t }}
            <textarea name="reason" [(ngModel)]="reason" rows="2" maxlength="200" required [disabled]="saving"></textarea>
          </label>
          <button type="submit" [disabled]="saving || !reason.trim()">{{ '▶ Salvar alterações' | t }}</button>
        </form>
      }
      @if (error) { <p role="alert">{{ error | t }}</p> }
      <button type="button" [disabled]="saving" (click)="close()">{{ 'Fechar' | t }}</button>
    </dialog>
  `,
  styles: `
    dialog { position: fixed; inset: 0; margin: auto; width: min(32rem, calc(100% - 2rem));
      max-height: calc(100dvh - 2rem); overflow: auto; padding: clamp(1rem, 4vw, 1.75rem);
      color: var(--appearance-text, #f3efff); background: var(--appearance-panel, #12131d);
      border: 2px solid var(--appearance-accent, #c4b5fd); }
    dialog::backdrop { background: rgb(0 0 0 / 68%); }
    form, label { display: grid; gap: 0.5rem; }
    form { margin-block: 1rem; }
    input, select, textarea, button { min-height: 44px; box-sizing: border-box; min-width: 0;
      font: inherit; color: inherit; padding: 0.45rem; background: var(--appearance-base, #0b0b12);
      border: 1px solid var(--appearance-accent, #c4b5fd); }
    [role="alert"] { color: var(--appearance-error, #fb7185); }
  `,
})
export class AdminUserEditorComponent implements OnInit {
  readonly target = input.required<{ id: number; name: string }>();
  readonly saved = output<string>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly users = inject(UserService);
  private readonly plansService = inject(PlanService);
  private readonly i18n = inject(I18nService);
  private readonly cdr = inject(ChangeDetectorRef);

  protected initial: AdminUserSettings | null = null;
  protected hours: number | null = null;
  protected planId: number | null = null;
  protected status: AdminUserSettings['status'] = 'active';
  protected reason = '';
  protected plans: Plan[] = [];
  protected plansReady = false;
  protected planError = false;
  protected loading = true;
  protected saving = false;
  protected error = '';

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  ngOnInit(): void {
    this.users.getAdminUserSettings(this.target().id).subscribe({
      next: (response) => {
        if (response.success && response.data?.id === this.target().id && response.data.revision) {
          this.initial = response.data;
          this.hours = response.data.totalPlayedSeconds / 3600;
          this.planId = response.data.activePlanId;
          this.status = response.data.status;
        } else this.error = 'Não foi possível carregar os dados da conta.';
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.error = 'Não foi possível carregar os dados da conta.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });

    this.plansService.getPlans().subscribe({
      next: (response) => {
        this.plans = response.data?.plans ?? [];
        this.plansReady = response.success;
        this.planError = !this.plansReady;
        this.cdr.markForCheck();
      },
      error: () => {
        this.planError = true;
        this.cdr.markForCheck();
      },
    });
  }

  protected get showCurrentPlan(): boolean {
    const current = this.initial?.activePlanId;
    return current != null && !this.plans.some(plan => plan.id === current);
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    if (this.saving) return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }

  protected save(): void {
    const initial = this.initial;
    const reason = this.reason.trim();
    if (this.saving || !initial || !reason || reason.length > 200) return;
    const totalPlayedSeconds = Math.round((this.hours ?? -1) * 3600);
    if (!Number.isSafeInteger(totalPlayedSeconds) || totalPlayedSeconds < 0) {
      this.error = 'Informe uma quantidade válida de horas.';
      return;
    }

    const changes: AdminUserSettingsChanges = {};
    if (totalPlayedSeconds !== initial.totalPlayedSeconds) changes.totalPlayedSeconds = totalPlayedSeconds;
    if (this.plansReady && this.planId !== initial.activePlanId) changes.activePlanId = this.planId;
    if (this.status !== initial.status) changes.status = this.status;
    if (Object.keys(changes).length === 0) {
      this.error = 'Nenhuma alteração foi informada.';
      return;
    }
    if (('activePlanId' in changes || changes.status) &&
      !window.confirm(this.i18n.translate('Confirmar alteração de plano ou status desta conta?'))) return;

    this.saving = true;
    this.error = '';
    this.users.updateAdminUserSettings(initial.id, { ...changes, reason, revision: initial.revision }).subscribe({
      next: (response) => {
        this.saving = false;
        if (response.success && response.data?.auditId) {
          this.saved.emit(response.data.auditId);
          this.close();
        } else this.error = 'Não foi possível confirmar a alteração e a auditoria.';
        this.cdr.markForCheck();
      },
      error: (response) => {
        this.error = response.status === 409 ? 'Os dados mudaram. Reabra a edição para atualizar.' :
          'Não foi possível confirmar a alteração e a auditoria.';
        this.saving = false;
        this.cdr.markForCheck();
      },
    });
  }
}
