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
import {
  EMAIL_MAX_LENGTH,
  EMAIL_PATTERN,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PHONE_MAX_LENGTH,
  PHONE_MIN_LENGTH,
  PHONE_PATTERN,
  notBlank,
} from '../../validation/validators';
import { focusFirstInvalidControl } from '../../validation/focus-first-invalid-control';
import { FormFieldError } from '../form-field-error/form-field-error';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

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
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, PresentImageUrlPipe, AppImageFallbackDirective, PrimeUiModule, CardModule, TagModule, FormFieldError],
  templateUrl: './personal-area.html',
  styleUrl: './personal-area.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalArea implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly profileForm: FormGroup<ProfileFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(PERSON_NAME_MIN_LENGTH),
      Validators.maxLength(PERSON_NAME_MAX_LENGTH),
      notBlank,
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.pattern(EMAIL_PATTERN),
      Validators.maxLength(EMAIL_MAX_LENGTH),
      notBlank,
    ]],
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
      notBlank: 'validation.notBlank',
    },
    email: {
      required: 'personal.invalidEmail',
      email: 'personal.invalidEmail',
      pattern: 'personal.invalidEmail',
      maxlength: 'personal.invalidEmail',
      notBlank: 'validation.notBlank',
    },
    phone: {
      required: 'personal.invalidPhone',
      minlength: 'personal.invalidPhone',
      maxlength: 'personal.invalidPhone',
      pattern: 'personal.invalidPhone',
    },
  };

  readonly profile = signal<UserProfile>({ name: '', email: '', phone: '' });
  readonly profileLoading = signal(true);
  readonly profileSaving = signal(false);
  readonly profileEditing = signal(false);
  readonly profileLoadError = signal('');
  readonly profileActionError = signal('');
  readonly profileSuccessMessage = signal('');
  readonly paidCardSummaries = signal<PersonalCardSummary[]>([]);
  readonly unpaidCardSummaries = signal<PersonalCardSummary[]>([]);
  readonly cardMutationInProgress = signal(false);
  readonly cardActionError = signal('');
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly openLotteryLoading = signal(true);
  readonly openLotteryError = signal(false);
  readonly donatedPresents = signal<presentModel[]>([]);
  readonly loadingDonatedPresents = signal(false);
  readonly donatedPresentError = signal('');
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  private readonly authService = inject(AuthService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  private readonly presentService = inject(PresentService);
  private readonly userService = inject(UserService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loadProfile();
    this.loadCards();
    this.loadOpenLottery();
    if (this.isDonor()) {
      this.loadDonatedPresents();
    }
  }

  readonly canPurchase = computed(() =>
    !this.openLotteryLoading() && this.openLottery()?.isOpen === true
  );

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

  readonly isDonor = computed(() => this.authService.hasRole('Donor'));

  readonly profileInitials = computed(() => this.profile().name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toLocaleUpperCase());

  loadCards(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    forkJoin({
      paid: this.cardService.getMyCards(true),
      unpaid: this.cardService.getMyCards(false),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ paid, unpaid }) => {
        if (!paid.success || !unpaid.success) {
          this.errorMessage.set(this.hasCardData() ? 'personal.refreshFailed' : 'personal.loadFailed');
          this.loading.set(false);
          return;
        }

        this.paidCardSummaries.set(this.summarizeCards(paid.data ?? []));
        this.unpaidCardSummaries.set(this.summarizeCards(unpaid.data ?? []));
        this.errorMessage.set('');
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.hasCardData() ? 'personal.refreshFailed' : 'personal.loadFailed');
        this.loading.set(false);
      }
    });
  }

  loadDonatedPresents(): void {
    this.loadingDonatedPresents.set(true);
    this.donatedPresentError.set('');
    this.presentService.getMyDonatedPresents().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success || !Array.isArray(result.data)) {
          this.donatedPresentError.set(this.donatedPresents().length
            ? 'personal.donatedRefreshFailed'
            : 'personal.donatedLoadFailed');
          this.loadingDonatedPresents.set(false);
          return;
        }

        this.donatedPresents.set(result.data);
        this.donatedPresentError.set('');
        this.loadingDonatedPresents.set(false);
      },
      error: () => {
        this.donatedPresentError.set(this.donatedPresents().length
          ? 'personal.donatedRefreshFailed'
          : 'personal.donatedLoadFailed');
        this.loadingDonatedPresents.set(false);
      }
    });
  }

  readonly hasCardData = computed(() =>
    this.paidCardSummaries().length > 0 || this.unpaidCardSummaries().length > 0
  );

  loadProfile(): void {
    this.profileLoading.set(true);
    this.profileLoadError.set('');
    this.userService.getMyProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        const profile = response.data?.[0];
        if (!response.success || !profile) {
          this.profileLoadError.set(readApiResponseMessage(response)?.message ?? 'personal.profileLoadFailed');
          this.profileLoading.set(false);
          return;
        }

        this.profile.set(profile);
        this.profileForm.setValue(profile);
        this.profileLoading.set(false);
      },
      error: (error: unknown) => {
        this.profileLoadError.set(readHttpErrorMessage(error) ?? 'personal.profileLoadFailed');
        this.profileLoading.set(false);
      }
    });
  }

  openProfileEdit(): void {
    if (this.profileLoading() || this.profileSaving() || this.profileLoadError()) {
      return;
    }

    this.profileForm.setValue(this.profile());
    this.profileActionError.set('');
    this.profileSuccessMessage.set('');
    this.profileEditing.set(true);
  }

  cancelProfileEdit(): void {
    if (this.profileSaving()) {
      return;
    }

    this.profileForm.setValue(this.profile());
    this.profileForm.enable({ emitEvent: false });
    this.profileActionError.set('');
    this.profileEditing.set(false);
  }

  saveProfile(submitEvent?: Event): void {
    if (this.profileSaving()) {
      return;
    }

    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) {
      if (submitEvent) {
        focusFirstInvalidControl(this.profileForm, submitEvent);
      }
      return;
    }

    this.profileSaving.set(true);
    // Disable the profile controls in TypeScript while saving to avoid reactive-form disabled bindings.
    this.profileForm.disable({ emitEvent: false });
    this.profileActionError.set('');
    this.profileSuccessMessage.set('');
    const formValue = this.profileForm.getRawValue();
    const updatedProfile = {
      name: formValue.name.trim(),
      phone: formValue.phone.trim(),
      email: formValue.email.trim()
    };

    this.userService.updateMyProfile(updatedProfile).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        const profile = response.data?.[0];
        if (!response.success || !profile) {
          this.profileActionError.set(
            readApiResponseMessage(response)?.message ?? 'personal.profileUpdateFailed'
          );
          this.profileSaving.set(false);
          this.profileForm.enable({ emitEvent: false });
          return;
        }

        this.profile.set(profile);
        this.profileForm.setValue(profile);
        this.profileForm.enable({ emitEvent: false });
        this.profileEditing.set(false);
        this.profileSuccessMessage.set('personal.profileUpdated');
        this.profileSaving.set(false);
      },
      error: (error: unknown) => {
        this.profileActionError.set(readHttpErrorMessage(error) ?? 'personal.profileUpdateFailed');
        this.profileSaving.set(false);
        this.profileForm.enable({ emitEvent: false });
      }
    });
  }

  addOneCard(summary: PersonalCardSummary): void {
    if (this.cardMutationInProgress() || !summary.presentIsActive || !this.canPurchase()) {
      return;
    }

    this.cardMutationInProgress.set(true);
    this.cardActionError.set('');
    this.cardService.addCard({ presentId: summary.presentId, quantity: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: () => {
        this.cardMutationInProgress.set(false);
        this.loadCards();
      },
      error: (error: unknown) => {
        this.cardMutationInProgress.set(false);
        this.cardActionError.set(readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : 'personal.cardChangeFailed');
        this.loadCards();
      }
    });
  }

  removeOneCard(summary: PersonalCardSummary): void {
    const card = summary.cards.find((item) => !item.isPaid);
    if (this.cardMutationInProgress() || !card) {
      return;
    }

    this.cardMutationInProgress.set(true);
    this.cardActionError.set('');
    this.cardService.removeCard(card.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.cardMutationInProgress.set(false);
        this.loadCards();
      },
      error: () => {
        this.cardMutationInProgress.set(false);
        this.cardActionError.set('personal.cardChangeFailed');
        this.loadCards();
      }
    });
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