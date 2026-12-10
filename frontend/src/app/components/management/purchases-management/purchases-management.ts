import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { TagModule } from 'primeng/tag';
import { LocalizedCurrencyPipe } from '../../../i18n/localized-currency.pipe';
import { LocalizedDatePipe } from '../../../i18n/localized-date.pipe';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { managedUserModel } from '../../../models/managed-user';
import { OpenLotteryModel } from '../../../models/lottery';
import { presentModel } from '../../../models/present';
import { readApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { hasApiResponseMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { TableModule } from 'primeng/table';
import { AdminCard, CardService } from '../../../services/cardService/card-service';
import { PresentService } from '../../../services/presentService/present-service';
import { UserManagementService } from '../../../services/userManagementService/user-management-service';
import { LotteryService } from '../../../services/lotteryService/lottery-service';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import {
  CARD_QUANTITY_MAX,
  CARD_QUANTITY_MIN,
  INT32_MAX,
  POSITIVE_ID_MIN,
  integerValidator,
} from '../../../validation/validators';
import { createManagementState } from '../shared/management-state';

interface PurchaseSummary {
  buyerId: number;
  buyerName: string;
  tickets: number;
  total: number;
  statusKey: string;
}

interface PurchaseFormValues {
  userId: number | null;
  presentId: number | null;
  quantity: number | null;
}

type PurchaseFormControls = {
  [Key in keyof PurchaseFormValues]: FormControl<PurchaseFormValues[Key]>;
}

@Component({
  selector: 'app-purchases-management',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    LocalizedCurrencyPipe,
    LocalizedDatePipe,
    ManagementDialogComponent,
    PrimeUiModule,
    TableModule,
    TagModule,
    Search,
    FormFieldError,
  ],
  templateUrl: './purchases-management.html',
  styleUrl: './purchases-management.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchasesManagement implements OnInit {
  private readonly cardService = inject(CardService);
  private readonly userService = inject(UserManagementService);
  private readonly presentService = inject(PresentService);
  private readonly lotteryService = inject(LotteryService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = createManagementState<AdminCard>({
    matchesSearch: (card, query) =>
      [card.buyerName, card.presentName, String(card.buyerId), String(card.presentId)]
        .some((value) => value.toLocaleLowerCase().includes(query)),
  });

  readonly cards = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly filteredCards = this.state.filteredItems;
  readonly loading = this.state.loading;
  readonly saving = this.state.saving;
  readonly formOpen = this.state.formOpen;
  readonly deleteConfirmationId = this.state.deleteConfirmationId;
  readonly loadError = this.state.loadError;
  readonly actionError = this.state.actionError;
  readonly actionSuccess = this.state.actionSuccess;
  readonly users = signal<managedUserModel[]>([]);
  readonly presents = signal<presentModel[]>([]);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal('');
  readonly savingCardId = signal<number | null>(null);
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly openLotteryLoading = signal(true);
  readonly openLotteryError = signal(false);
  readonly canPurchase = computed(() => !this.openLotteryLoading() && this.openLottery()?.isOpen === true);

  readonly purchaseForm: FormGroup<PurchaseFormControls> = this.formBuilder.group({
    userId: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(POSITIVE_ID_MIN),
        Validators.max(INT32_MAX),
        integerValidator,
      ],
    }),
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
  readonly fieldErrorMessages = {
    userId: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
    presentId: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
    quantity: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
  };

  readonly purchaseSummaries = computed<PurchaseSummary[]>(() => {
    const groups = new Map<number, { buyerName: string; cards: AdminCard[]; total: number }>();
    for (const card of this.filteredCards()) {
      const summary = groups.get(card.buyerId) ?? {
        buyerName: card.buyerName,
        cards: [],
        total: 0,
      };
      summary.cards.push(card);
      summary.total += card.unitPrice;
      groups.set(card.buyerId, summary);
    }

    return Array.from(groups, ([buyerId, summary]) => {
      const paidCount = summary.cards.filter((card) => card.isPaid).length;
      return {
        buyerId,
        buyerName: summary.buyerName,
        tickets: summary.cards.length,
        total: summary.total,
        statusKey: paidCount === summary.cards.length
          ? 'management.paid'
          : paidCount === 0
            ? 'management.unpaid'
            : 'management.mixed',
      };
    }).sort((left, right) => left.buyerName.localeCompare(right.buyerName));
  });

  ngOnInit(): void {
    this.loadCards();
    this.loadOpenLottery();
  }

  loadOpenLottery(): void {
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

  clearSearch(): void {
    this.searchTerm.set('');
  }

  loadCards(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.cardService.getAllCardsForAdmin().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError.set(this.cards().length ? 'management.refreshFailed' : 'management.loadFailed');
        } else {
          this.cards.set(response.data ?? []);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(this.cards().length ? 'management.refreshFailed' : 'management.loadFailed');
        this.loading.set(false);
      },
    });
  }

  openAddForm(): void {
    this.loadOpenLottery();
    this.purchaseForm.reset(this.emptyForm());
    this.state.beginForm(null);
    this.optionsError.set('');
    this.loadFormOptions();
  }

  closeForm(): void {
    this.state.closeForm();
  }

  addPurchase(): void {
    this.purchaseForm.markAllAsTouched();
    const { userId, presentId, quantity } = this.purchaseForm.getRawValue();
    if (
      this.purchaseForm.invalid ||
      this.saving() ||
      !this.canPurchase() ||
      userId === null ||
      presentId === null ||
      quantity === null
    ) {
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    this.actionSuccess.set('');
    this.cardService.addCardsForAdmin({
      userId,
      presentId,
      quantity,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError.set(readApiResponseMessage(response)?.message ?? 'management.saveFailed');
          this.saving.set(false);
          return;
        }

        this.actionSuccess.set(hasApiResponseMessage(response) ? '' : 'management.saveSuccess');
        this.saving.set(false);
        this.state.closeForm();
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.saveFailed');
        this.saving.set(false);
      },
    });
  }

  updatePayment(card: AdminCard): void {
    if (this.savingCardId() !== null || this.saving()) {
      return;
    }

    this.savingCardId.set(card.id);
    this.state.clearMessages();
    this.cardService.updateCardPaymentForAdmin(card.id, !card.isPaid).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError.set(readApiResponseMessage(response)?.message ?? 'management.saveFailed');
          this.savingCardId.set(null);
          return;
        }

        this.actionSuccess.set(hasApiResponseMessage(response) ? '' : 'management.paymentUpdateSuccess');
        this.savingCardId.set(null);
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.saveFailed');
        this.savingCardId.set(null);
      },
    });
  }

  requestDelete(cardId: number): void {
    this.state.requestDelete(cardId);
  }

  cancelDelete(): void {
    this.state.cancelDelete();
  }

  deleteCard(cardId: number): void {
    if (this.saving() || this.deleteConfirmationId() !== cardId) {
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    this.cardService.deleteCardForAdmin(cardId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError.set(readApiResponseMessage(response)?.message ?? 'management.deleteFailed');
          this.saving.set(false);
          return;
        }

        this.actionSuccess.set(hasApiResponseMessage(response) ? '' : 'management.deleteSuccess');
        this.deleteConfirmationId.set(null);
        this.saving.set(false);
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.deleteFailed');
        this.saving.set(false);
      },
    });
  }

  loadFormOptions(): void {
    this.loadingOptions.set(true);
    forkJoin({
      users: this.userService.getAllUsers(),
      presents: this.presentService.getAllPresents({ onlyActive: true }),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ users, presents }) => {
        if (!users.success || !presents.success) {
          this.optionsError.set(
            readApiResponseMessage(!users.success ? users : presents)?.message ??
            'management.loadFailed'
          );
        } else {
          this.users.set((users.data ?? []).filter((user) => user.isActive));
          this.presents.set((presents.data ?? []).filter((present) => present.isActive));
        }
        this.loadingOptions.set(false);
      },
      error: (error: unknown) => {
        this.optionsError.set(readHttpErrorMessage(error) ?? 'management.loadFailed');
        this.loadingOptions.set(false);
      },
    });
  }

  private emptyForm(): PurchaseFormValues {
    return { userId: null, presentId: null, quantity: 1 };
  }
}
