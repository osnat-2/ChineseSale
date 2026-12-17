import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PrimeUiModule } from '../../prime-ui.module';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';
import { CardService } from '../../services/cardService/card-service';
import { cardModel } from '../../models/card';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { LocalizedCurrencyPipe } from '../../i18n/localized-currency.pipe';
import { environment } from '../../../environments/environment';
import { hasApiResponseMessage, readHttpErrorCode, readHttpErrorMessage } from '../../models/api-message';
import { focusFirstInvalidControl } from '../../validation/focus-first-invalid-control';
import { FormFieldError } from '../form-field-error/form-field-error';
import {
  CARD_NUMBER_MAX_DIGITS,
  CARD_NUMBER_MIN_DIGITS,
  CARD_NUMBER_PATTERN,
  CARDHOLDER_NAME_MAX_LENGTH,
  CARDHOLDER_NAME_MIN_LENGTH,
  DEVELOPMENT_PAYMENT_AMOUNT_MAX,
  DEVELOPMENT_PAYMENT_AMOUNT_MIN,
  EXPIRATION_MONTH_MAX,
  EXPIRATION_MONTH_MIN,
  EXPIRATION_YEAR_MAX,
  EXPIRATION_YEAR_MIN,
  SECURITY_CODE_MAX_LENGTH,
  SECURITY_CODE_PATTERN,
  notBlank,
} from '../../validation/validators';

interface CheckoutGroup {
  presentId: number;
  presentName: string;
  categoryName: string;
  quantity: number;
  subtotal: number | null;
}

interface PaymentFormValues {
  cardholderName: string;
  cardNumber: string;
  expiration: string;
  securityCode: string;
}

type PaymentFormControls = {
  [Key in keyof PaymentFormValues]: FormControl<PaymentFormValues[Key]>;
};

@Component({
  selector: 'app-payment',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, PrimeUiModule, FormFieldError],
  templateUrl: './payment.html',
  styleUrl: './payment.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Payment implements OnInit {
  readonly cards = signal<cardModel[]>([]);
  readonly developmentPaymentsEnabled = environment.developmentPaymentsEnabled;
  readonly loading = signal(true);
  readonly paying = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  private readonly formBuilder = inject(NonNullableFormBuilder);
  // Keep the form non-nullable while preserving the card-specific checks on their individual controls.
  readonly paymentForm: FormGroup<PaymentFormControls> = this.formBuilder.group({
    cardholderName: ['', [
      Validators.required,
      Validators.minLength(CARDHOLDER_NAME_MIN_LENGTH),
      Validators.maxLength(CARDHOLDER_NAME_MAX_LENGTH),
      notBlank,
    ]],
    cardNumber: ['', [Validators.required, validateCardNumber]],
    expiration: ['', [Validators.required, validateExpiration]],
    securityCode: ['', [
      Validators.required,
      Validators.pattern(SECURITY_CODE_PATTERN),
      Validators.maxLength(SECURITY_CODE_MAX_LENGTH),
    ]],
  });
  readonly fieldErrorMessages = {
    cardholderName: {
      required: 'payment.cardholderNameInvalid',
      minlength: 'payment.cardholderNameInvalid',
      maxlength: 'payment.cardholderNameInvalid',
      notBlank: 'validation.notBlank',
    },
    cardNumber: {
      required: 'payment.cardNumberInvalid',
      cardNumber: 'payment.cardNumberInvalid',
    },
    expiration: {
      required: 'payment.expirationInvalid',
      expiration: 'payment.expirationInvalid',
    },
    securityCode: {
      required: 'payment.securityCodeInvalid',
      pattern: 'payment.securityCodeInvalid',
      maxlength: 'payment.securityCodeInvalid',
    },
  };
  private readonly cardService = inject(CardService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loadUnpaidCards();
  }

  readonly amountDue = computed(() =>
    this.cards().reduce((total, card) => total + card.unitPrice, 0)
  );

  readonly canPay = computed(() => {
    const cards = this.cards();
    const amount = this.amountDue();
    return cards.length > 0 &&
      cards.every((card) =>
        Number.isSafeInteger(card.unitPrice) &&
        card.unitPrice >= DEVELOPMENT_PAYMENT_AMOUNT_MIN
      ) &&
      Number.isSafeInteger(amount) &&
      amount >= DEVELOPMENT_PAYMENT_AMOUNT_MIN &&
      BigInt(amount) <= BigInt(DEVELOPMENT_PAYMENT_AMOUNT_MAX);
  });

  readonly checkoutGroups = computed<CheckoutGroup[]>(() => {
    const groups = new Map<number, CheckoutGroup>();

    for (const card of this.cards()) {
      const price = card.unitPrice;
      const validPrice = typeof price === 'number' && Number.isSafeInteger(price) && price >= 0;
      const group = groups.get(card.presentId);

      if (group) {
        group.quantity++;
        if (group.subtotal !== null && validPrice) {
          const subtotal = group.subtotal + price;
          group.subtotal = Number.isSafeInteger(subtotal) ? subtotal : null;
        } else {
          group.subtotal = null;
        }
      } else {
        const presentName = typeof card.present?.name === 'string' ? card.present.name.trim() : '';
        const categoryName = typeof card.present?.categoryName === 'string'
          ? card.present.categoryName.trim()
          : '';
        groups.set(card.presentId, {
          presentId: card.presentId,
          presentName,
          categoryName,
          quantity: 1,
          subtotal: validPrice ? price : null,
        });
      }
    }

    return Array.from(groups.values());
  });

  pay(submitEvent?: Event): void {
    if (!this.developmentPaymentsEnabled || this.loading() || this.paying()) return;
    this.paymentForm.markAllAsTouched();
    if (this.paymentForm.invalid) {
      if (submitEvent) {
        focusFirstInvalidControl(this.paymentForm, submitEvent);
      }
      return;
    }
    if (!this.canPay()) {
      this.errorMessage.set('payment.amountUnavailable');
      return;
    }

    const form = this.paymentForm.getRawValue();
    const [year, month] = form.expiration.split('-').map(Number);
    this.paying.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.cardService.processDevelopmentPayment({
      amount: this.amountDue(),
      cardholderName: form.cardholderName.trim(),
      cardNumber: form.cardNumber.replace(/[\s-]/g, ''),
      expirationMonth: month,
      expirationYear: year,
      securityCode: form.securityCode,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.paying.set(false);
        this.paymentForm.reset();
      })
    ).subscribe({
      next: (result) => {
        if (!result.success) {
          this.errorMessage.set('payment.failed');
          return;
        }
        this.successMessage.set(hasApiResponseMessage(result) ? '' : 'payment.success');
        this.cards.set((result.data ?? []).filter((card) => !card.isPaid));
      },
      error: (error: unknown) => {
        this.errorMessage.set(readHttpErrorCode(error) === 'LOTTERY_CLOSED_FOR_CARD'
          ? 'payment.lotteryClosed'
          : error instanceof HttpErrorResponse && error.status === 400
            ? readHttpErrorMessage(error) ?? 'payment.validationFailed'
            : 'payment.failed');
      }
    });
  }

  loadUnpaidCards(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.cardService.getMyCards(false).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (result.success) {
          this.cards.set(result.data ?? []);
        } else {
          this.errorMessage.set(this.cards().length ? 'payment.refreshFailed' : 'payment.loadFailed');
        }
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.cards().length ? 'payment.refreshFailed' : 'payment.loadFailed');
        this.loading.set(false);
      }
    });
  }
}

function validateCardNumber(control: AbstractControl<string>): ValidationErrors | null {
  const number = control.value.replace(/[\s-]/g, '');
  if (!number) return null;
  if (
    number.length < CARD_NUMBER_MIN_DIGITS ||
    number.length > CARD_NUMBER_MAX_DIGITS ||
    !new RegExp(CARD_NUMBER_PATTERN).test(number)
  ) return { cardNumber: true };

  let sum = 0;
  let doubleDigit = false;
  for (let index = number.length - 1; index >= 0; index--) {
    let digit = Number(number[index]);
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }

  return sum % 10 === 0 ? null : { cardNumber: true };
}

function validateExpiration(control: AbstractControl<string>): ValidationErrors | null {
  const match = /^(\d{4})-(\d{2})$/.exec(control.value);
  if (!match) return control.value ? { expiration: true } : null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const now = new Date();
  // Match the backend's UTC expiration comparison rather than the browser's local timezone.
  if (
    month < EXPIRATION_MONTH_MIN ||
    month > EXPIRATION_MONTH_MAX ||
    year < EXPIRATION_YEAR_MIN ||
    year > EXPIRATION_YEAR_MAX ||
    year < now.getUTCFullYear() ||
    (year === now.getUTCFullYear() && month < now.getUTCMonth() + 1)
  ) {
    return { expiration: true };
  }

  return null;
}