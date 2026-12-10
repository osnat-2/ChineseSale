import { Component, computed, input, model, output, ViewEncapsulation } from '@angular/core';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { DialogPassThrough } from 'primeng/types/dialog';
import { DialogModule } from 'primeng/dialog';

export type ManagementDialogRole = 'dialog' | 'alertdialog';

@Component({
  selector: 'app-management-dialog',
  imports: [TranslatePipe, DialogModule],
  templateUrl: './management-dialog.html',
  encapsulation: ViewEncapsulation.None,
})
export class ManagementDialogComponent {
  readonly titleKey = input.required<string>();
  readonly titleId = input.required<string>();
  readonly descriptionId = input<string | null>(null);
  readonly role = input<ManagementDialogRole>('dialog');
  readonly busy = input(false);
  readonly closeLabelKey = input('management.cancel');
  readonly dismiss = output<void>();

  // Model PrimeNG visibility so the dialog's two-way binding stays reactive.
  readonly dialogVisible = model(true);

  readonly closeButtonProps = computed(() => ({
    disabled: this.busy(),
    styleClass: 'management-modal-close',
  }));

  readonly dialogPassThrough = computed<DialogPassThrough>(() => {
    return {
      root: {
        'aria-labelledby': this.titleId(),
        ...(this.descriptionId() ? { 'aria-describedby': this.descriptionId() } : {}),
      },
      title: { id: this.titleId() },
    };
  });

  requestDismiss(): void {
    if (!this.busy()) {
      this.dismiss.emit();
    }
  }

  onDialogVisibleChange(visible: boolean): void {
    this.dialogVisible.set(visible);
    if (!visible) {
      this.requestDismiss();
    }
  }

  onEscape(): void {
    if (!this.busy()) {
      this.dialogVisible.set(false);
      this.requestDismiss();
    }
  }
}
