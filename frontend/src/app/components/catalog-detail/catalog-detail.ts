import { Component, OnInit, inject } from '@angular/core';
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
import { hasApiResponseMessage, readHttpErrorCode } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { PrimeUiModule } from '../../prime-ui.module';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { FormFieldError } from '../form-field-error/form-field-error';
import { integerValidator } from '../../validation/validators';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

interface DetailQuantityFormValues {
  quantity: number | null;
}

type DetailQuantityFormControls = {
  [Key in keyof DetailQuantityFormValues]: FormControl<DetailQuantityFormValues[Key]>;
};

@Component({
  selector: 'app-catalog-detail',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, LocalizedNumberPipe, PresentImageUrlPipe, AppImageFallbackDirective, PrimeUiModule, FormFieldError],
  templateUrl: './catalog-detail.html',
  styleUrl: './catalog-detail.scss'
})
export class CatalogDetail implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly quantityForm: FormGroup<DetailQuantityFormControls> = this.formBuilder.group({
    quantity: new FormControl<number | null>(1, {
      validators: [
        Validators.required,
        Validators.min(1),
        Validators.max(100),
        integerValidator,
      ],
    }),
  });
  readonly quantityErrorMessages = {
    required: 'card.invalidQuantity',
    min: 'card.invalidQuantity',
    max: 'card.invalidQuantity',
    integer: 'card.invalidQuantity',
  };
  present: presentModel | null = null;
  loading = true;
  errorMessage = '';
  submitting = false;
  addSuccessMessage = '';
  addErrorMessage = '';
  openLottery: OpenLotteryModel | null = null;
  openLotteryLoading = true;
  openLotteryError = false;
  readonly maximumQuantity = 100;

  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly presentService = inject(PresentService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  readonly isAuthenticated = inject(AuthService).isAuthenticated;

  get isQuantityValid(): boolean {
    const control = this.quantityForm.controls.quantity;
    return control.valid && this.isValidQuantity(control.value);
  }

  get canPurchase(): boolean {
    return !this.openLotteryLoading && this.openLottery?.isOpen === true;
  }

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

  get backQueryParams(): Params {
    return this.route.snapshot.queryParams;
  }

  ngOnInit(): void {
    this.loadOpenLottery();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.loading = false;
      this.errorMessage = 'detail.notFound';
      return;
    }

    this.loadPresent(id);
  }

  retryLoad(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.loading = false;
      this.errorMessage = 'detail.notFound';
      return;
    }

    this.loadPresent(id);
  }

  private loadPresent(id: number): void {
    this.loading = true;
    this.errorMessage = '';
    this.presentService.getPresentById(id).subscribe({
      next: (result) => {
        this.present = result.success ? result.data?.[0] ?? null : null;
        this.errorMessage = this.present ? '' : 'detail.notFound';
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'detail.loadFailed';
        this.loading = false;
      }
    });
  }

  private loadOpenLottery(): void {
    this.openLotteryLoading = true;
    this.openLotteryError = false;
    this.lotteryService.getOpenLottery().subscribe({
      next: (status) => {
        this.openLottery = status;
        this.openLotteryLoading = false;
      },
      error: () => {
        this.openLottery = null;
        this.openLotteryError = true;
        this.openLotteryLoading = false;
      },
    });
  }
  addPresentToBasket(): void {
    const quantity = this.quantityForm.controls.quantity.value;
    if (!this.present || !this.isAuthenticated() || !this.canPurchase ||
        this.submitting || !this.isValidQuantity(quantity)) {
      return;
    }

    this.submitting = true;
    this.addSuccessMessage = '';
    this.addErrorMessage = '';
    this.cardService.addCard({ presentId: this.present.id, quantity }).subscribe({
      next: (response) => {
        this.addSuccessMessage = hasApiResponseMessage(response) ? '' : 'card.addQuantitySuccess';
        this.submitting = false;
      },
      error: (error: unknown) => {
        this.addErrorMessage = readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : 'card.addFailed';
        this.submitting = false;
      }
    });
  }

  private isValidQuantity(quantity: number | null): quantity is number {
    return typeof quantity === 'number' &&
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= this.maximumQuantity;
  }
}