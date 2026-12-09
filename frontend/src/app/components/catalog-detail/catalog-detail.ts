import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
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

@Component({
  selector: 'app-catalog-detail',
  imports: [FormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, LocalizedNumberPipe, PresentImageUrlPipe, PrimeUiModule],
  templateUrl: './catalog-detail.html',
  styleUrl: './catalog-detail.scss'
})
export class CatalogDetail implements OnInit {
  present: presentModel | null = null;
  loading = true;
  errorMessage = '';
  quantity: number | null = 1;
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
    return this.isValidQuantity(this.quantity);
  }

  get canPurchase(): boolean {
    return !this.openLotteryLoading && this.openLottery?.isOpen === true;
  }

  adjustQuantity(adjustment: -1 | 1): void {
    const quantity = this.quantity;
    if (!this.isValidQuantity(quantity)) {
      return;
    }

    const nextQuantity = quantity + adjustment;
    if (this.isValidQuantity(nextQuantity)) {
      this.quantity = nextQuantity;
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

  imageFallback(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/present-placeholder.svg';
  }

  addPresentToBasket(): void {
    const quantity = this.quantity;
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