import { Component, EventEmitter, Input, Output, ViewEncapsulation } from '@angular/core';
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
  @Input({ required: true }) titleKey!: string;
  @Input({ required: true }) titleId!: string;
  @Input() descriptionId: string | null = null;
  @Input() role: ManagementDialogRole = 'dialog';
  @Input() busy = false;
  @Input() closeLabelKey = 'management.cancel';
  @Output() readonly dismiss = new EventEmitter<void>();

  // Mirror PrimeNG visibility so close and Escape can dismiss the host reliably.
  dialogVisible = true;

  get closeButtonProps(): { disabled: boolean; styleClass: string } {
    return { disabled: this.busy, styleClass: 'management-modal-close' };
  }

  get dialogPassThrough(): DialogPassThrough {
    return {
      root: {
        'aria-labelledby': this.titleId,
        ...(this.descriptionId ? { 'aria-describedby': this.descriptionId } : {}),
      },
      title: { id: this.titleId },
    };
  }

  requestDismiss(): void {
    if (!this.busy) {
      this.dismiss.emit();
    }
  }

  onDialogVisibleChange(visible: boolean): void {
    this.dialogVisible = visible;
    if (!visible) {
      this.requestDismiss();
    }
  }

  onEscape(): void {
    if (!this.busy) {
      this.dialogVisible = false;
      this.requestDismiss();
    }
  }
}
