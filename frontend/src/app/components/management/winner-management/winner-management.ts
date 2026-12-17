import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { presentModel } from '../../../models/present';
import { Result } from '../../../models/result';
import { LotteryDrawResultModel, lotteryModel, OpenLotteryModel } from '../../../models/lottery';
import { winnerResultModel } from '../../../models/winner';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { LotteryService } from '../../../services/lotteryService/lottery-service';
import { PresentService } from '../../../services/presentService/present-service';
import { readHttpErrorMessage } from '../../../models/api-message';
import { WinnerService } from '../../../services/winnerService/winner-service';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import {
  DATE_ONLY_DEFAULT,
  DATE_ONLY_YEAR_MAX,
  DATE_ONLY_YEAR_MIN,
} from '../../../validation/validators';

interface LotterySelectorValues {
  lotteryId: number | null;
}

interface LotteryDateValues {
  time: string;
}

type LotterySelectorControls = {
  [Key in keyof LotterySelectorValues]: FormControl<LotterySelectorValues[Key]>;
};

type LotteryDateControls = {
  [Key in keyof LotteryDateValues]: FormControl<LotteryDateValues[Key]>;
};

// Reject impossible calendar dates, not just malformed date strings.
function validLotteryDate(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return { date: true };
  }
  const year = Number(match[1]);
  if (
    year < DATE_ONLY_YEAR_MIN ||
    year > DATE_ONLY_YEAR_MAX ||
    value === DATE_ONLY_DEFAULT
  ) {
    return { date: true };
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? { date: true }
    : null;
}

@Component({
  selector: 'app-winner-management',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, SelectModule, TagModule, Search, FormFieldError],
  templateUrl: './winner-management.html',
  styleUrl: './winner-management.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WinnerManagement implements OnInit {
  private readonly presentService = inject(PresentService);
  private readonly lotteryService = inject(LotteryService);
  private readonly winnerService = inject(WinnerService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly lotterySelectorForm: FormGroup<LotterySelectorControls> = this.formBuilder.group({
    lotteryId: new FormControl<number | null>({ value: null, disabled: true }),
  });
  readonly lotteryDateForm: FormGroup<LotteryDateControls> = this.formBuilder.group({
    time: this.formBuilder.control('', [Validators.required, validLotteryDate]),
  });
  private readonly selectedLotteryIdValue = toSignal(
    this.lotterySelectorForm.controls.lotteryId.valueChanges,
    { initialValue: this.lotterySelectorForm.controls.lotteryId.value }
  );
  private readonly lotteryDateValue = toSignal(
    this.lotteryDateForm.controls.time.valueChanges,
    { initialValue: this.lotteryDateForm.controls.time.value }
  );
  readonly selectedLotteryId = computed(() => this.selectedLotteryIdValue());
  readonly lotteryDate = computed(() => this.lotteryDateValue());
  readonly fieldErrorMessages = {
    time: {
      required: 'lottery.dateRequired',
      date: 'lottery.dateRequired',
    },
  };

  readonly presents = signal<presentModel[]>([]);
  readonly lotteries = signal<lotteryModel[]>([]);
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly winnerSearchTerm = signal('');
  readonly editingLotteryId = signal<number | null>(null);
  readonly latestWinners = signal<winnerResultModel[]>([]);
  private readonly winnerResults = signal<winnerResultModel[]>([]);
  readonly loading = signal(false);
  readonly openLotteryLoading = signal(true);
  readonly openLotteryError = signal('');
  readonly saving = signal(false);
  readonly processing = signal(false);
  readonly lotteryFormOpen = signal(false);
  readonly processConfirmationOpen = signal(false);
  readonly loadError = signal('');
  readonly winnerResultsError = signal('');
  readonly actionError = signal('');
  readonly successMessage = signal('');
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedLottery = computed(() =>
    this.lotteries().find((lottery) => lottery.id === this.selectedLotteryId())
  );
  readonly canCreateLottery = computed(() =>
    !this.openLotteryLoading() && !this.openLotteryError() && this.openLottery()?.isOpen !== true
  );
  readonly isSelectedOpenLottery = computed(() =>
    this.openLottery()?.isOpen === true &&
    this.selectedLotteryId() === this.openLottery()?.lotteryId
  );
  readonly filteredWinners = computed(() => {
    const query = this.winnerSearchTerm().trim().toLocaleLowerCase();
    const latestWinners = this.latestWinners();
    return query
      ? latestWinners.filter((winner) =>
        [
          winner.presentName,
          winner.winnerName,
          winner.lotteryDate,
          String(winner.year),
        ].some((value) => value.toLocaleLowerCase().includes(query))
      )
      : latestWinners;
  });

  ngOnInit(): void {
    this.loadPresents();
    this.loadLotteries();
    this.loadWinnerResults();
    this.loadOpenLottery();
  }

  clearWinnerSearch(): void {
    this.winnerSearchTerm.set('');
  }

  loadOpenLottery(): void {
    this.openLotteryLoading.set(true);
    this.openLotteryError.set('');
    this.lotteryService.getOpenLottery().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => {
        this.openLottery.set(status);
        if (status.isOpen && status.lotteryId !== null) {
          this.lotterySelectorForm.controls.lotteryId.setValue(status.lotteryId);
          this.lotteryDateForm.controls.time.setValue(
            this.selectedLottery()?.time ?? this.lotteryDate()
          );
          this.applyWinnerResults();
        }
        this.openLotteryLoading.set(false);
      },
      error: (error: unknown) => {
        this.openLottery.set(null);
        this.openLotteryError.set(readHttpErrorMessage(error) ?? 'lottery.openStatusFailed');
        this.openLotteryLoading.set(false);
      },
    });
  }

  openAddLottery(): void {
    if (!this.canCreateLottery() || this.saving() || this.processing()) {
      return;
    }
    this.editingLotteryId.set(null);
    this.lotteryDateForm.controls.time.setValue(new Date().toISOString().slice(0, 10));
    this.lotteryDateForm.markAsPristine();
    this.lotteryDateForm.markAsUntouched();
    this.actionError.set('');
    this.lotteryFormOpen.set(true);
  }

  openEditLottery(): void {
    const lottery = this.selectedLottery();
    if (!lottery || !this.isSelectedOpenLottery() || this.saving() || this.processing()) {
      return;
    }
    this.editingLotteryId.set(lottery.id);
    this.lotteryDateForm.controls.time.setValue(lottery.time);
    this.lotteryDateForm.markAsPristine();
    this.lotteryDateForm.markAsUntouched();
    this.actionError.set('');
    this.lotteryFormOpen.set(true);
  }

  closeLotteryForm(): void {
    if (!this.saving()) {
      this.lotteryFormOpen.set(false);
    }
  }

  saveLottery(): void {
    this.lotteryDateForm.markAllAsTouched();
    if (this.lotteryDateForm.invalid || this.saving()) {
      this.actionError.set('lottery.dateRequired');
      return;
    }

    this.saving.set(true);
    this.updateLotterySelectorAvailability();
    this.actionError.set('');
    this.successMessage.set('');
    const editingId = this.editingLotteryId();
    const time = this.lotteryDate();
    const request = editingId === null
      ? this.lotteryService.addLottery({ time })
      : this.lotteryService.updateLottery(editingId, { time });

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response: Result<lotteryModel>) => {
        const savedLottery = response.data?.[0];
        if (!response.success || !savedLottery) {
          this.actionError.set('lottery.saveFailed');
          this.saving.set(false);
          this.updateLotterySelectorAvailability();
          return;
        }

        this.lotterySelectorForm.controls.lotteryId.setValue(savedLottery.id);
        this.lotteryFormOpen.set(false);
        this.latestWinners.set([]);
        this.successMessage.set(editingId === null ? 'lottery.addSuccess' : 'lottery.updateSuccess');
        this.saving.set(false);
        this.updateLotterySelectorAvailability();
        this.loadLotteries(savedLottery.id);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'lottery.saveFailed');
        this.saving.set(false);
        this.updateLotterySelectorAvailability();
        this.loadOpenLottery();
      },
    });
  }

  selectLottery(): void {
    const lottery = this.selectedLottery();
    this.lotteryDateForm.controls.time.setValue(lottery?.time ?? '');
    this.actionError.set('');
    this.successMessage.set('');
    this.applyWinnerResults();
  }

  openProcessConfirmation(): void {
    if (!this.isSelectedOpenLottery() || this.processing()) {
      return;
    }
    this.actionError.set('');
    this.processConfirmationOpen.set(true);
  }

  cancelProcessConfirmation(): void {
    if (!this.processing()) {
      this.processConfirmationOpen.set(false);
    }
  }

  processLottery(): void {
    if (!this.isSelectedOpenLottery() || this.processing()) {
      return;
    }

    this.processing.set(true);
    this.updateLotterySelectorAvailability();
    this.actionError.set('');
    this.successMessage.set('');
    const lotteryId = this.openLottery()?.lotteryId;
    this.lotteryService.drawOpenLottery().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result: LotteryDrawResultModel) => {
        if (result.lotteryId !== lotteryId) {
          this.actionError.set('lottery.processFailed');
          this.processing.set(false);
          this.updateLotterySelectorAvailability();
          return;
        }

        this.successMessage.set('lottery.processSuccess');
        this.processConfirmationOpen.set(false);
        this.processing.set(false);
        this.updateLotterySelectorAvailability();
        this.loadWinnerResults();
        this.loadLotteries(lotteryId ?? undefined);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'lottery.processFailed');
        this.processing.set(false);
        this.updateLotterySelectorAvailability();
        this.loadLotteries(lotteryId ?? undefined);
        this.loadOpenLottery();
      },
    });
  }

  private loadPresents(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.presentService.getAllPresents().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError.set('lottery.loadFailed');
          this.presents.set([]);
        } else {
          this.presents.set(response.data ?? []);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('lottery.loadFailed');
        this.loading.set(false);
      },
    });
  }

  private loadLotteries(preferredId?: number): void {
    this.loading.set(true);
    this.updateLotterySelectorAvailability();
    this.loadError.set('');
    this.lotteryService.getLotteries().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError.set('lottery.loadFailed');
          this.lotteries.set([]);
          this.lotterySelectorForm.controls.lotteryId.setValue(null);
        } else {
          this.lotteries.set(response.data ?? []);
          const preferredLottery = this.lotteries().find((lottery) => lottery.id === preferredId);
          const openLottery = this.lotteries().find((lottery) =>
            lottery.id === this.openLottery()?.lotteryId
          );
          const selectedLottery = this.lotteries().find((lottery) => lottery.id === this.selectedLotteryId());
          this.lotterySelectorForm.controls.lotteryId.setValue(
            (preferredLottery ?? openLottery ?? selectedLottery ?? this.lotteries()[0])?.id ?? null
          );
          this.lotteryDateForm.controls.time.setValue(this.selectedLottery()?.time ?? '');
          this.applyWinnerResults();
        }
        this.loading.set(false);
        this.updateLotterySelectorAvailability();
      },
      error: () => {
        this.loadError.set('lottery.loadFailed');
        this.lotteries.set([]);
        this.lotterySelectorForm.controls.lotteryId.setValue(null);
        this.loading.set(false);
        this.updateLotterySelectorAvailability();
      },
    });
  }

  private updateLotterySelectorAvailability(): void {
    // Keep the select's reactive control state in sync with loading and draw operations.
    const control = this.lotterySelectorForm.controls.lotteryId;
    const shouldDisable = this.loading() || this.lotteries().length === 0 || this.saving() || this.processing();
    if (shouldDisable && control.enabled) {
      control.disable({ emitEvent: false });
    } else if (!shouldDisable && control.disabled) {
      control.enable({ emitEvent: false });
    }
  }

  private loadWinnerResults(): void {
    this.winnerResultsError.set('');
    this.winnerService.getResults().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.winnerResultsError.set('winners.loadFailed');
          this.winnerResults.set([]);
          this.latestWinners.set([]);
        } else {
          this.winnerResults.set(response.data ?? []);
          this.applyWinnerResults();
        }
      },
      error: (error: unknown) => {
        this.winnerResultsError.set(readHttpErrorMessage(error) ?? 'winners.loadFailed');
        this.winnerResults.set([]);
        this.latestWinners.set([]);
      },
    });
  }

  private applyWinnerResults(): void {
    const selectedLottery = this.selectedLottery();
    this.latestWinners.set(selectedLottery
      ? this.winnerResults().filter((winner) => winner.lotteryId === selectedLottery.id)
      : []);
  }
}
