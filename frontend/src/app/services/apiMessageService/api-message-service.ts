import { Injectable, inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { LanguageService } from '../../i18n/language.service';

interface QueuedApiMessage {
  message: string;
  success: boolean;
}

@Injectable({ providedIn: 'root' })
export class ApiMessageService {
  private readonly toastMessages = inject(MessageService);
  private readonly language = inject(LanguageService);
  private readonly queue: QueuedApiMessage[] = [];
  private showingMessage = false;

  show(message: string, success: boolean): void {
    const normalizedMessage = message.trim();
    if (!normalizedMessage) {
      return;
    }

    this.queue.push({ message: normalizedMessage, success });
    this.showNext();
  }

  onToastClose(): void {
    if (!this.showingMessage) {
      return;
    }

    this.showingMessage = false;
    this.showNext();
  }

  private showNext(): void {
    if (this.showingMessage) {
      return;
    }

    const next = this.queue.shift();
    if (!next) {
      return;
    }

    this.showingMessage = true;
    this.toastMessages.add({
      severity: next.success ? 'success' : 'error',
      summary: this.language.instant(next.success ? 'messages.success' : 'messages.error'),
      detail: next.message,
      life: 5000,
      closable: true,
    });
  }
}
