import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService, MessageParams } from './i18n.service';

@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string | null | undefined, params?: MessageParams): string {
    return key == null ? '' : this.i18n.translate(key, params);
  }
}
