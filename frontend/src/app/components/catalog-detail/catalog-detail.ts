import { ChangeDetectionStrategy, Component, computed, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { presentModel } from '../../models/present';
import { PresentService } from '../../services/presentService/present-service';
import { LocalizedCurrencyPipe } from '../../i18n/localized-currency.pipe';
import { LocalizedNumberPipe } from '../../i18n/localized-number.pipe';
import { AuthService } from '../../services/authService/auth-service';
import { CardService } from '../../services/cardService/card-service';
import { hasApiResponseMessage, readHttpErrorCode, readHttpErrorMessage } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { PrimeUiModule } from '../../prime-ui.module';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { FormFieldError } from '../form-field-error/form-field-error';
import {
  CARD_QUANTITY_MAX,
  CARD_QUANTITY_MIN,
  INT32_MAX,
  POSITIVE_ID_MIN,
  integerValidator,
} from '../../validation/validators';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

interface DetailQuantityFormValues {
  // Keep the API-selected ID in the group so both CardDto fields are validated before submission.
  presentId: number | null;
  quantity: number | null;
}

type DetailQuantityFormControls = {
  [Key in keyof DetailQuantityFormValues]: FormControl<DetailQuantityFormValues[Key]>;
};

@Component({
  selector: 'app-catalog-detail',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, LocalizedNumberPipe, PresentImageUrlPipe, AppImageFallbackDirective, PrimeUiModule, FormFieldError],
  templateUrl: './catalog-detail.html',
  styleUrl: './catalog-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogDetail implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly quantityForm: FormGroup<DetailQuantityFormControls> = this.formBuilder.group({
    presentId: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(POSITIVE_ID_MIN),
        Validators.max(INT32_MAX),
        integerValidator,
      ],
    }),
    quantity: new FormControl<number | null>(1, {
      validators: [
        Validators.required,
        Validators.min(CARD_QUANTITY_MIN),
        Validators.max(CARD_QUANTITY_MAX),
        integerValidator,
      ],
    }),
  });
  private readonly quantityValue = toSignal(
    this.quantityForm.controls.quantity.valueChanges,
    { initialValue: this.quantityForm.controls.quantity.value }
  );
  readonly quantityErrorMessages = {
    required: 'card.invalidQuantity',
    min: 'card.invalidQuantity',
    max: 'card.invalidQuantity',
    integer: 'card.invalidQuantity',
  };
  readonly present = signal<presentModel | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly submitting = signal(false);
  readonly addSuccessMessage = signal('');
  readonly addErrorMessage = signal('');
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly openLotteryLoading = signal(true);
  readonly openLotteryError = signal(false);
  readonly maximumQuantity = CARD_QUANTITY_MAX;

  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly router = inject(Router);
  private readonly presentService = inject(PresentService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  readonly isAuthenticated = inject(AuthService).isAuthenticated;

  readonly isQuantityValid = computed(() => {
    const control = this.quantityForm.controls.quantity;
    return control.valid && this.isValidQuantity(this.quantityValue());
  });
  readonly quantityAtMinimum = computed(() => this.quantityValue() === CARD_QUANTITY_MIN);
  readonly quantityAtMaximum = computed(() => this.quantityValue() === this.maximumQuantity);

  readonly canPurchase = computed(() => !this.openLotteryLoading() && this.openLottery()?.isOpen === true);

  adjustQuantity(adjustment: -1 | 1): void {
    const control = this.quantityForm.controls.quantity;
    const quantity = control.value;
    if (!this.isValidQuantity(quantity)) {
      return;
    }

    const nextQuantity = quantity + adjustment;
    if (this.isValidQuantity(nextQuantity)) {
      control.setValue(nextQuantity);
    }
  }

  readonly backQueryParams: Params = this.route.snapshot.queryParams;

  ngOnInit(): void {
    this.loadOpenLottery();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id < POSITIVE_ID_MIN || id > INT32_MAX) {
      this.loading.set(false);
      this.errorMessage.set('detail.notFound');
      return;
    }

    this.loadPresent(id);
  }

  retryLoad(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.loading.set(false);
      this.errorMessage.set('detail.notFound');
      return;
    }

    this.loadPresent(id);
  }

  private loadPresent(id: number): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.presentService.getPresentById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        const present = result.success ? result.data?.[0] ?? null : null;
        this.present.set(present);
        this.quantityForm.controls.presentId.setValue(present?.id ?? null);
        this.errorMessage.set(present ? '' : 'detail.notFound');
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('detail.loadFailed');
        this.loading.set(false);
      }
    });
  }

  private loadOpenLottery(): void {
    this.openLotteryLoading.set(true);
    this.openLotteryError.set(false);
    this.lotteryService.getOpenLottery().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => {
        this.openLottery.set(status);
        this.openLotteryLoading.set(false);
      },
      error: () => {
        this.openLottery.set(null);
        this.openLotteryError.set(true);
        this.openLotteryLoading.set(false);
      },
    });
  }
  addPresentToBasket(): void {
    const quantity = this.quantityForm.controls.quantity.value;
    const presentId = this.quantityForm.controls.presentId.value;
    const present = this.present();
    if (!present || !this.isAuthenticated() || !this.canPurchase() ||
        this.submitting() || !this.quantityForm.controls.presentId.valid ||
        presentId !== present.id || !this.isValidQuantity(quantity)) {
      return;
    }

    this.submitting.set(true);
    this.addSuccessMessage.set('');
    this.addErrorMessage.set('');
    this.cardService.addCard({ presentId, quantity })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (response) => {
        this.addSuccessMessage.set(hasApiResponseMessage(response) ? '' : 'card.addQuantitySuccess');
        this.submitting.set(false);
      },
      error: (error: unknown) => {
        this.addErrorMessage.set(readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : readHttpErrorMessage(error) ?? 'card.addFailed');
        this.submitting.set(false);
      }
    });
  }

  private isValidQuantity(quantity: number | null): quantity is number {
    return typeof quantity === 'number' &&
      Number.isInteger(quantity) &&
      quantity >= CARD_QUANTITY_MIN &&
      quantity <= this.maximumQuantity;
  }
}