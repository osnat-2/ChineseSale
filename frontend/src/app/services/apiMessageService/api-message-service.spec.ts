import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { LanguageService } from '../../i18n/language.service';
import { ApiMessageService } from './api-message-service';

describe('ApiMessageService', () => {
  it('queues PrimeNG toast messages until the current toast is dismissed', () => {
    const toastMessages = { add: jasmine.createSpy() };
    const language = {
      instant: (key: string) => {
        const translations: Record<string, string> = {
          'messages.success': 'הצלחה',
          'messages.error': 'שגיאה',
          'messages.dismiss': 'סגירה',
        };
        return translations[key] ?? key;
      },
    };
    TestBed.configureTestingModule({
      providers: [
        ApiMessageService,
        { provide: MessageService, useValue: toastMessages },
        { provide: LanguageService, useValue: language },
      ],
    });
    const service = TestBed.inject(ApiMessageService);

    service.show(' First message ', true);
    service.show('Second message', false);

    expect(toastMessages.add).toHaveBeenCalledTimes(1);
    expect(toastMessages.add).toHaveBeenCalledWith({
      severity: 'success',
      summary: 'הצלחה',
      detail: 'First message',
      life: 5000,
      closable: true,
    });

    service.onToastClose();

    expect(toastMessages.add).toHaveBeenCalledTimes(2);
    expect(toastMessages.add).toHaveBeenCalledWith({
      severity: 'error',
      summary: 'שגיאה',
      detail: 'Second message',
      life: 5000,
      closable: true,
    });
  });

  it('ignores blank messages', () => {
    const toastMessages = { add: jasmine.createSpy() };
    TestBed.configureTestingModule({
      providers: [
        ApiMessageService,
        { provide: MessageService, useValue: toastMessages },
        { provide: LanguageService, useValue: { instant: () => 'Dismiss' } },
      ],
    });

    TestBed.inject(ApiMessageService).show(' \n ', false);

    expect(toastMessages.add).not.toHaveBeenCalled();
  });
});
