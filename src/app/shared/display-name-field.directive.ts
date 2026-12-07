import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ValidatorFn } from '@angular/forms';

export const DISPLAY_NAME_MAX_LENGTH = 40;

function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ');
}

export function normalizeDisplayName(value: string): string {
  return collapseSpaces(value.trim());
}

export function displayNameLength(value: string): number {
  return Array.from(normalizeDisplayName(value)).length;
}

export function displayNameValidator(minLength: number): ValidatorFn {
  return (control) => {
    const length = displayNameLength(control.value ?? '');
    if (length === 0) return { required: true };
    if (length < minLength) return { minlength: { requiredLength: minLength, actualLength: length } };
    if (length > DISPLAY_NAME_MAX_LENGTH) {
      return { maxlength: { requiredLength: DISPLAY_NAME_MAX_LENGTH, actualLength: length } };
    }
    return null;
  };
}

@Directive({
  selector: 'input[appDisplayName]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DisplayNameFieldDirective), multi: true }],
  host: {
    '(input)': 'onInput($event)',
    '(compositionend)': 'updateFromInput()',
    '(blur)': 'onBlur()',
  },
})
export class DisplayNameFieldDirective implements ControlValueAccessor {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.input.value = normalizeDisplayName(value ?? '');
  }

  registerOnChange(callback: (value: string) => void): void {
    this.onChange = callback;
  }

  registerOnTouched(callback: () => void): void {
    this.onTouched = callback;
  }

  setDisabledState(disabled: boolean): void {
    this.input.disabled = disabled;
  }

  onInput(event: Event): void {
    if ('isComposing' in event && event.isComposing) return;
    this.updateFromInput();
  }

  updateFromInput(): void {
    const { value, selectionStart } = this.input;
    const editableValue = collapseSpaces(value.trimStart());

    if (value !== editableValue) {
      this.input.value = editableValue;
      if (selectionStart !== null) {
        const caret = collapseSpaces(value.slice(0, selectionStart).trimStart()).length;
        this.input.setSelectionRange(caret, caret);
      }
    }

    // Keep a pending word separator in the input while sharing only the trimmed name with the form.
    this.onChange(editableValue.trimEnd());
  }

  onBlur(): void {
    this.input.value = normalizeDisplayName(this.input.value);
    this.onTouched();
  }
}
