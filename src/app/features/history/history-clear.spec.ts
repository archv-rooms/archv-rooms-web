import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SessionService } from '../../core/services/session.service';
import { HistoryComponent } from './history.component';

describe('Clear finished history', () => {
  function setup(clearHistory: ReturnType<typeof vi.fn>) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SessionService, useValue: { clearHistory } }],
    });
    const component = TestBed.createComponent(HistoryComponent).componentInstance;
    const dialog = { close: vi.fn() } as unknown as HTMLDialogElement;
    const reload = vi.spyOn(component, 'load').mockImplementation(() => {});
    component.sessions = [{ id: 1 }];
    return { component, dialog, reload };
  }

  it('waits for the response before refreshing and suppresses duplicate submissions', () => {
    const result = new Subject<unknown>();
    const clearHistory = vi.fn(() => result);
    const { component, dialog, reload } = setup(clearHistory);
    component.clearHistory(dialog);
    component.clearHistory(dialog);
    expect(clearHistory).toHaveBeenCalledTimes(1);
    expect(component.sessions).toEqual([{ id: 1 }]);
    expect(reload).not.toHaveBeenCalled();
    result.next({ success: true, data: { deleted: 1 } });
    result.complete();
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('keeps the current history and allows retry after failure', () => {
    const { component, dialog, reload } = setup(vi.fn(() => throwError(() => new Error('offline'))));
    component.clearHistory(dialog);
    expect(component.clearingHistory).toBe(false);
    expect(component.sessions).toEqual([{ id: 1 }]);
    expect(component.clearError).toBeTruthy();
    expect(dialog.close).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
