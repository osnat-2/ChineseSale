import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { cardModel } from '../../models/card';
import { presentModel } from '../../models/present';
import { CardService } from '../../services/cardService/card-service';
import { LanguageService } from '../../i18n/language.service';

import { Payment } from './payment';

describe('Payment', () => {
  let component: Payment;
  let fixture: ComponentFixture<Payment>;
  let cardService: jasmine.SpyObj<CardService>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    cardService = jasmine.createSpyObj<CardService>(
      'CardService',
      ['getMyCards', 'processDevelopmentPayment']
    );
    cardService.getMyCards.and.returnValue(of({ success: true, message: null, data: [] }));
    cardService.processDevelopmentPayment.and.returnValue(
      of({ success: true, message: null, data: [] })
    );

    await TestBed.configureTestingModule({
      imports: [Payment],
      providers: [
        provideRouter([]),
        { provide: CardService, useValue: cardService }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Payment);
    component = fixture.componentInstance;
    TestBed.inject(LanguageService).setLanguage('en');
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders cards after a successful HTTP load under OnPush', () => {
    cardService.getMyCards.and.returnValue(of({
      success: true,
      message: null,
      data: [makeCard(1, 25)],
    }));

    component.loadUnpaidCards();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.checkout-list li')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Books');
  });

  it('keeps invalid payment submission enabled, shows all errors, and focuses the first invalid field', () => {
    component.cards.set([makeCard(1, 25)]);
    fixture.detectChanges();
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    const cardholderInput = fixture.nativeElement.querySelector(
      '#cardholder-name',
    ) as HTMLInputElement;
    spyOn(cardholderInput, 'focus').and.callThrough();

    expect(submitButton.disabled).toBeFalse();
    submitButton.click();
    fixture.detectChanges();

    expect(cardholderInput.focus).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(4);
    expect(cardService.processDevelopmentPayment).not.toHaveBeenCalled();

    component.paying.set(true);
    fixture.detectChanges();
    expect(submitButton.disabled).toBeTrue();
  });

  it('keeps payment eligibility checks in the submit handler', () => {
    component.cards.set([makeCard(1, Number.NaN)]);
    fillValidPaymentDetails(component);
    fixture.detectChanges();
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;

    expect(submitButton.disabled).toBeFalse();
    submitButton.click();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('payment.amountUnavailable');
    expect(cardService.processDevelopmentPayment).not.toHaveBeenCalled();
  });

  it('submits validated card details with the displayed total and clears them afterward', () => {
    component.cards.set([makeCard(1, 25), makeCard(1, 25), makeCard(2, 10)]);
    component.cards()[0].present!.categoryName = 'Books';
    component.cards()[0].present!.price = 999;
    fillValidPaymentDetails(component);

    expect(component.amountDue()).toBe(60);
    expect(component.checkoutGroups()[0].quantity).toBe(2);
    expect(component.checkoutGroups()[0].subtotal).toBe(50);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Books');
    component.pay();

    expect(cardService.processDevelopmentPayment).toHaveBeenCalledWith({
      amount: 60,
      cardholderName: 'Test Customer',
      cardNumber: '4111111111111111',
      expirationMonth: new Date().getMonth() + 1,
      expirationYear: new Date().getFullYear() + 1,
      securityCode: '123',
    });
    expect(component.paymentForm.getRawValue()).toEqual({
      cardholderName: '',
      cardNumber: '',
      expiration: '',
      securityCode: '',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.purchase-success')).toBeTruthy();
  });

  it('does not submit when card details fail client-side validation', () => {
    component.cards.set([makeCard(1, 25)]);
    component.paymentForm.setValue({
      cardholderName: 'Test Customer',
      cardNumber: '4111111111111112',
      expiration: `${new Date().getFullYear() + 1}-12`,
      securityCode: '123',
    });
    component.pay();
    fixture.detectChanges();

    expect(component.paymentForm.controls.cardNumber.invalid).toBeTrue();
    expect(cardService.processDevelopmentPayment).not.toHaveBeenCalled();
  });

  it('rejects card numbers outside the server digit range and reveals the field error', () => {
    component.cards.set([makeCard(1, 25)]);
    component.paymentForm.setValue({
      cardholderName: '',
      cardNumber: '1'.repeat(24),
      expiration: `${new Date().getFullYear() + 1}-12`,
      securityCode: '123',
    });

    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form.payment-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.paymentForm.controls.cardNumber.hasError('cardNumber')).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain(
      'Enter a valid card number.'
    );
    expect(cardService.processDevelopmentPayment).not.toHaveBeenCalled();
  });

  it('accepts a Luhn-valid 13-digit number at the server minimum', () => {
    component.paymentForm.setValue({
      cardholderName: 'Test Customer',
      cardNumber: '4222222222222',
      expiration: `${new Date().getUTCFullYear() + 1}-12`,
      securityCode: '123',
    });

    expect(component.paymentForm.controls.cardNumber.valid).toBeTrue();
  });

  it('clears card details and reports a backend validation failure', () => {
    component.cards.set([makeCard(1, 25)]);
    fillValidPaymentDetails(component);
    cardService.processDevelopmentPayment.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400 }))
    );

    component.pay();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('payment.validationFailed');
    expect(component.paymentForm.getRawValue().cardNumber).toBe('');
    expect(component.paymentForm.getRawValue().securityCode).toBe('');
    expect(fixture.nativeElement.querySelector('.purchase-error[role="alert"]')).toBeTruthy();
  });

  it('shows field details from a server validation response in the checkout alert', () => {
    component.cards.set([makeCard(1, 25)]);
    fillValidPaymentDetails(component);
    cardService.processDevelopmentPayment.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 400,
        error: {
          title: 'Validation failed.',
          errors: { SecurityCode: ['The security code is invalid.'] },
        },
      }))
    );

    component.pay();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.purchase-error[role="alert"]')?.textContent)
      .toContain('SecurityCode: The security code is invalid.');
  });

  it('does not show an unverified subtotal when a card has no valid frozen price', () => {
    const card = makeCard(1, 0);
    card.present = undefined;
    card.unitPrice = Number.NaN;
    component.cards.set([card]);

    expect(component.canPay()).toBeFalse();
    expect(component.checkoutGroups()[0].subtotal).toBeNull();
  });

  it('shows a closed-lottery payment response distinctly', () => {
    component.cards.set([makeCard(1, 25)]);
    fillValidPaymentDetails(component);
    cardService.processDevelopmentPayment.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 400,
        error: { errorCode: 'LOTTERY_CLOSED_FOR_CARD' },
      }))
    );

    component.pay();

    expect(component.errorMessage()).toBe('payment.lotteryClosed');
  });

  it('preserves checkout items and offers retry after a refresh error', () => {
    component.cards.set([makeCard(1, 25)]);
    cardService.getMyCards.and.returnValue(throwError(() => new Error('offline')));
    component.loadUnpaidCards();
    fixture.detectChanges();

    expect(component.cards().length).toBe(1);
    expect(component.errorMessage()).toBe('payment.refreshFailed');
    expect(fixture.nativeElement.querySelector('.purchase-error button')?.textContent).toContain('Retry');
  });
});

function fillValidPaymentDetails(component: Payment): void {
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  const year = new Date().getFullYear() + 1;
  component.paymentForm.setValue({
    cardholderName: ' Test Customer ',
    cardNumber: '4111 1111 1111 1111',
    expiration: `${year}-${month}`,
    securityCode: '123',
  });
}

function makeCard(id: number, price: number): cardModel {
  const present = new presentModel();
  present.price = price;
  present.categoryName = 'Books';
  const card = new cardModel();
  card.id = id;
  card.presentId = id;
  card.present = present;
  card.unitPrice = price;
  card.lotteryId = 1;
  card.year = 2026;
  card.userId = 3;
  card.isPaid = false;
  return card;
}
