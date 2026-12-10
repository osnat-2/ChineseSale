import { Component, inject, OnInit } from '@angular/core';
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
import { integerValidator } from '../../../validation/validators';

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
})
export class PurchasesManagement implements OnInit {
  private readonly cardService = inject(CardService);
  private readonly userService = inject(UserManagementService);
  private readonly presentService = inject(PresentService);
  private readonly lotteryService = inject(LotteryService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly purchaseForm: FormGroup<PurchaseFormControls> = this.formBuilder.group({
    userId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    presentId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    quantity: new FormControl<number | null>(1, {
      validators: [Validators.required, Validators.min(1), Validators.max(100), integerValidator],
    }),
  });
  readonly fieldErrorMessages = {
    userId: { required: 'validation.required' },
    presentId: { required: 'validation.required' },
    quantity: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
  };

  cards: AdminCard[] = [];
  users: managedUserModel[] = [];
  presents: presentModel[] = [];
  searchTerm = '';
  loading = false;
  loadingOptions = false;
  saving = false;
  formOpen = false;
  deleteConfirmationId: number | null = null;
  savingCardId: number | null = null;
  loadError = '';
  optionsError = '';
  actionError = '';
  actionSuccess = '';
  openLottery: OpenLotteryModel | null = null;
  openLotteryLoading = true;
  openLotteryError = false;
  get filteredCards(): AdminCard[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return query
      ? this.cards.filter((card) =>
        [card.buyerName, card.presentName, String(card.buyerId), String(card.presentId)]
          .some((value) => value.toLocaleLowerCase().includes(query))
      )
      : this.cards;
  }

  get purchaseSummaries(): PurchaseSummary[] {
    const groups = new Map<number, { buyerName: string; cards: AdminCard[]; total: number }>();
    for (const card of this.filteredCards) {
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
  }

  ngOnInit(): void {
    this.loadCards();
    this.loadOpenLottery();
  }

  get canPurchase(): boolean {
    return !this.openLotteryLoading && this.openLottery?.isOpen === true;
  }

  loadOpenLottery(): void {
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

  clearSearch(): void {
    this.searchTerm = '';
  }

  loadCards(): void {
    this.loading = true;
    this.loadError = '';
    this.cardService.getAllCardsForAdmin().subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError = this.cards.length ? 'management.refreshFailed' : 'management.loadFailed';
        } else {
          this.cards = response.data ?? [];
        }
        this.loading = false;
      },
      error: () => {
        this.loadError = this.cards.length ? 'management.refreshFailed' : 'management.loadFailed';
        this.loading = false;
      },
    });
  }

  openAddForm(): void {
    this.loadOpenLottery();
    this.purchaseForm.reset(this.emptyForm());
    this.formOpen = true;
    this.optionsError = '';
    this.resetActionMessages();
    this.loadFormOptions();
  }

  closeForm(): void {
    if (this.saving) {
      return;
    }
    this.formOpen = false;
  }

  addPurchase(): void {
    this.purchaseForm.markAllAsTouched();
    const { userId, presentId, quantity } = this.purchaseForm.getRawValue();
    if (
      this.purchaseForm.invalid ||
      this.saving ||
      !this.canPurchase ||
      userId === null ||
      presentId === null ||
      quantity === null
    ) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.actionSuccess = '';
    this.cardService.addCardsForAdmin({
      userId,
      presentId,
      quantity,
    }).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = readApiResponseMessage(response)?.message ?? 'management.saveFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.saveSuccess';
        this.saving = false;
        this.formOpen = false;
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'management.saveFailed';
        this.saving = false;
      },
    });
  }

  updatePayment(card: AdminCard): void {
    if (this.savingCardId !== null || this.saving) {
      return;
    }

    this.savingCardId = card.id;
    this.resetActionMessages();
    this.cardService.updateCardPaymentForAdmin(card.id, !card.isPaid).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = readApiResponseMessage(response)?.message ?? 'management.saveFailed';
          this.savingCardId = null;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.paymentUpdateSuccess';
        this.savingCardId = null;
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'management.saveFailed';
        this.savingCardId = null;
      },
    });
  }

  requestDelete(cardId: number): void {
    this.resetActionMessages();
    this.deleteConfirmationId = cardId;
  }

  cancelDelete(): void {
    if (!this.saving) {
      this.deleteConfirmationId = null;
    }
  }

  deleteCard(cardId: number): void {
    if (this.saving || this.deleteConfirmationId !== cardId) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.cardService.deleteCardForAdmin(cardId).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = readApiResponseMessage(response)?.message ?? 'management.deleteFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadCards();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  loadFormOptions(): void {
    this.loadingOptions = true;
    forkJoin({
      users: this.userService.getAllUsers(),
      presents: this.presentService.getAllPresents({ onlyActive: true }),
    }).subscribe({
      next: ({ users, presents }) => {
        if (!users.success || !presents.success) {
          this.optionsError =
            readApiResponseMessage(!users.success ? users : presents)?.message ??
            'management.loadFailed';
        } else {
          this.users = (users.data ?? []).filter((user) => user.isActive);
          this.presents = (presents.data ?? []).filter((present) => present.isActive);
        }
        this.loadingOptions = false;
      },
      error: (error: unknown) => {
        this.optionsError = readHttpErrorMessage(error) ?? 'management.loadFailed';
        this.loadingOptions = false;
      },
    });
  }

  private emptyForm(): PurchaseFormValues {
    return { userId: null, presentId: null, quantity: 1 };
  }

  private resetActionMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
