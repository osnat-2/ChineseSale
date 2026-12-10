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
import { TranslatePipe } from '../../i18n/translate.pipe';
import { readApiResponseMessage, readHttpErrorCode, readHttpErrorMessage } from '../../models/api-message';
import { cardModel } from '../../models/card';
import { OpenLotteryModel } from '../../models/lottery';
import { presentModel } from '../../models/present';
import { AuthService } from '../../services/authService/auth-service';
import { CardService } from '../../services/cardService/card-service';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { PresentService } from '../../services/presentService/present-service';
import { LocalizedCurrencyPipe } from '../../i18n/localized-currency.pipe';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { UserProfile, UserService } from '../../services/userService/user-service';
import { PrimeUiModule } from '../../prime-ui.module';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { PHONE_MAX_LENGTH, PHONE_MIN_LENGTH, PHONE_PATTERN } from '../../validation/validators';
import { focusFirstInvalidControl } from '../../validation/focus-first-invalid-control';
import { FormFieldError } from '../form-field-error/form-field-error';

interface PersonalCardSummary {
  presentId: number;
  presentName: string;
  description: string;
  categoryName: string;
  imageUrl: string;
  totalPrice: number;
  presentIsActive: boolean;
  count: number;
  cards: cardModel[];
}

interface ProfileFormValues {
  name: string;
  email: string;
  phone: string;
}

type ProfileFormControls = {
  [Key in keyof ProfileFormValues]: FormControl<ProfileFormValues[Key]>;
};

@Component({
  selector: 'app-personal-area',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, PresentImageUrlPipe, PrimeUiModule, CardModule, TagModule, FormFieldError],
  templateUrl: './personal-area.html',
  styleUrl: './personal-area.scss',
})
export class PersonalArea implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly profileForm: FormGroup<ProfileFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(100),
      Validators.pattern(/.*\S.*/),
    ]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(100)]],
    phone: ['', [
      Validators.required,
      Validators.minLength(PHONE_MIN_LENGTH),
      Validators.maxLength(PHONE_MAX_LENGTH),
      Validators.pattern(PHONE_PATTERN),
    ]],
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'personal.invalidName',
      minlength: 'personal.invalidName',
      maxlength: 'personal.invalidName',
      pattern: 'personal.invalidName',
    },
    email: {
      required: 'personal.invalidEmail',
      email: 'personal.invalidEmail',
      maxlength: 'personal.invalidEmail',
    },
    phone: {
      required: 'personal.invalidPhone',
      minlength: 'personal.invalidPhone',
      maxlength: 'personal.invalidPhone',
      pattern: 'personal.invalidPhone',
    },
  };

  profile: UserProfile = { name: '', email: '', phone: '' };
  profileLoading = true;
  profileSaving = false;
  profileEditing = false;
  profileLoadError = '';
  profileActionError = '';
  profileSuccessMessage = '';
  paidCardSummaries: PersonalCardSummary[] = [];
  unpaidCardSummaries: PersonalCardSummary[] = [];
  cardMutationInProgress = false;
  cardActionError = '';
  openLottery: OpenLotteryModel | null = null;
  openLotteryLoading = true;
  openLotteryError = false;
  donatedPresents: presentModel[] = [];
  loadingDonatedPresents = false;
  donatedPresentError = '';
  loading = true;
  errorMessage = '';
  private readonly authService = inject(AuthService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  private readonly presentService = inject(PresentService);
  private readonly userService = inject(UserService);

  ngOnInit(): void {
    this.loadProfile();
    this.loadCards();
    this.loadOpenLottery();
    if (this.isDonor) {
      this.loadDonatedPresents();
    }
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

  get isDonor(): boolean {
    return this.authService.hasRole('Donor');
  }

  get profileInitials(): string {
    return this.profile.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toLocaleUpperCase();
  }

  loadCards(): void {
    this.loading = true;
    this.errorMessage = '';
    forkJoin({
      paid: this.cardService.getMyCards(true),
      unpaid: this.cardService.getMyCards(false),
    }).subscribe({
      next: ({ paid, unpaid }) => {
        if (!paid.success || !unpaid.success) {
          this.errorMessage = this.hasCardData ? 'personal.refreshFailed' : 'personal.loadFailed';
          this.loading = false;
          return;
        }

        this.paidCardSummaries = this.summarizeCards(paid.data ?? []);
        this.unpaidCardSummaries = this.summarizeCards(unpaid.data ?? []);
        this.errorMessage = '';
        this.loading = false;
      },
      error: () => {
        this.errorMessage = this.hasCardData ? 'personal.refreshFailed' : 'personal.loadFailed';
        this.loading = false;
      }
    });
  }

  loadDonatedPresents(): void {
    this.loadingDonatedPresents = true;
    this.donatedPresentError = '';
    this.presentService.getMyDonatedPresents().subscribe({
      next: (result) => {
        if (!result.success || !Array.isArray(result.data)) {
          this.donatedPresentError = this.donatedPresents.length
            ? 'personal.donatedRefreshFailed'
            : 'personal.donatedLoadFailed';
          this.loadingDonatedPresents = false;
          return;
        }

        this.donatedPresents = result.data;
        this.donatedPresentError = '';
        this.loadingDonatedPresents = false;
      },
      error: () => {
        this.donatedPresentError = this.donatedPresents.length
          ? 'personal.donatedRefreshFailed'
          : 'personal.donatedLoadFailed';
        this.loadingDonatedPresents = false;
      }
    });
  }

  get hasCardData(): boolean {
    return this.paidCardSummaries.length > 0 || this.unpaidCardSummaries.length > 0;
  }

  loadProfile(): void {
    this.profileLoading = true;
    this.profileLoadError = '';
    this.userService.getMyProfile().subscribe({
      next: (response) => {
        const profile = response.data?.[0];
        if (!response.success || !profile) {
          this.profileLoadError = readApiResponseMessage(response)?.message ?? 'personal.profileLoadFailed';
          this.profileLoading = false;
          return;
        }

        this.profile = profile;
        this.profileForm.setValue(profile);
        this.profileLoading = false;
      },
      error: (error: unknown) => {
        this.profileLoadError = readHttpErrorMessage(error) ?? 'personal.profileLoadFailed';
        this.profileLoading = false;
      }
    });
  }

  openProfileEdit(): void {
    if (this.profileLoading || this.profileSaving || this.profileLoadError) {
      return;
    }

    this.profileForm.setValue(this.profile);
    this.profileActionError = '';
    this.profileSuccessMessage = '';
    this.profileEditing = true;
  }

  cancelProfileEdit(): void {
    if (this.profileSaving) {
      return;
    }

    this.profileForm.setValue(this.profile);
    this.profileForm.enable({ emitEvent: false });
    this.profileActionError = '';
    this.profileEditing = false;
  }

  saveProfile(submitEvent?: Event): void {
    if (this.profileSaving) {
      return;
    }

    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) {
      if (submitEvent) {
        focusFirstInvalidControl(this.profileForm, submitEvent);
      }
      return;
    }

    this.profileSaving = true;
    // Disable the profile controls in TypeScript while saving to avoid reactive-form disabled bindings.
    this.profileForm.disable({ emitEvent: false });
    this.profileActionError = '';
    this.profileSuccessMessage = '';
    const formValue = this.profileForm.getRawValue();
    const updatedProfile = {
      name: formValue.name.trim(),
      phone: formValue.phone.trim(),
      email: formValue.email.trim()
    };

    this.userService.updateMyProfile(updatedProfile).subscribe({
      next: (response) => {
        const profile = response.data?.[0];
        if (!response.success || !profile) {
          this.profileActionError =
            readApiResponseMessage(response)?.message ?? 'personal.profileUpdateFailed';
          this.profileSaving = false;
          this.profileForm.enable({ emitEvent: false });
          return;
        }

        this.profile = profile;
        this.profileForm.setValue(profile);
        this.profileForm.enable({ emitEvent: false });
        this.profileEditing = false;
        this.profileSuccessMessage = 'personal.profileUpdated';
        this.profileSaving = false;
      },
      error: (error: unknown) => {
        this.profileActionError = readHttpErrorMessage(error) ?? 'personal.profileUpdateFailed';
        this.profileSaving = false;
        this.profileForm.enable({ emitEvent: false });
      }
    });
  }

  addOneCard(summary: PersonalCardSummary): void {
    if (this.cardMutationInProgress || !summary.presentIsActive || !this.canPurchase) {
      return;
    }

    this.cardMutationInProgress = true;
    this.cardActionError = '';
    this.cardService.addCard({ presentId: summary.presentId, quantity: 1 }).subscribe({
      next: () => {
        this.cardMutationInProgress = false;
        this.loadCards();
      },
      error: (error: unknown) => {
        this.cardMutationInProgress = false;
        this.cardActionError = readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : 'personal.cardChangeFailed';
        this.loadCards();
      }
    });
  }

  removeOneCard(summary: PersonalCardSummary): void {
    const card = summary.cards.find((item) => !item.isPaid);
    if (this.cardMutationInProgress || !card) {
      return;
    }

    this.cardMutationInProgress = true;
    this.cardActionError = '';
    this.cardService.removeCard(card.id).subscribe({
      next: () => {
        this.cardMutationInProgress = false;
        this.loadCards();
      },
      error: () => {
        this.cardMutationInProgress = false;
        this.cardActionError = 'personal.cardChangeFailed';
        this.loadCards();
      }
    });
  }

  imageFallback(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/present-placeholder.svg';
  }

  private summarizeCards(cards: cardModel[]): PersonalCardSummary[] {
    const summaries = new Map<number, PersonalCardSummary>();

    for (const card of cards) {
      const summary = summaries.get(card.presentId);
      if (summary) {
        summary.count++;
        summary.totalPrice += card.unitPrice;
        summary.cards.push(card);
        continue;
      }

      const presentName = typeof card.present?.name === 'string' ? card.present.name.trim() : '';
      const description = typeof card.present?.description === 'string' ? card.present.description.trim() : '';
      const categoryName = typeof card.present?.categoryName === 'string'
        ? card.present.categoryName.trim()
        : '';
      summaries.set(card.presentId, {
        presentId: card.presentId,
        presentName,
        description,
        categoryName,
        imageUrl: card.present?.imageUrl ?? '',
        totalPrice: card.unitPrice,
        presentIsActive: card.present?.isActive === true,
        count: 1,
        cards: [card]
      });
    }

    return Array.from(summaries.values());
  }
}