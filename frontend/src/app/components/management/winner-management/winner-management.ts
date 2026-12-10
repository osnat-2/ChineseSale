import { Component, inject, OnInit } from '@angular/core';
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
  readonly fieldErrorMessages = {
    time: {
      required: 'lottery.dateRequired',
      date: 'lottery.dateRequired',
    },
  };

  presents: presentModel[] = [];
  lotteries: lotteryModel[] = [];
  openLottery: OpenLotteryModel | null = null;
  winnerSearchTerm = '';
  editingLotteryId: number | null = null;
  latestWinners: winnerResultModel[] = [];
  private winnerResults: winnerResultModel[] = [];
  loading = false;
  openLotteryLoading = true;
  openLotteryError = '';
  saving = false;
  processing = false;
  lotteryFormOpen = false;
  processConfirmationOpen = false;
  loadError = '';
  winnerResultsError = '';
  actionError = '';
  successMessage = '';

  get selectedLotteryId(): number | null {
    return this.lotterySelectorForm.controls.lotteryId.value;
  }

  set selectedLotteryId(value: number | null) {
    this.lotterySelectorForm.controls.lotteryId.setValue(value);
  }

  get lotteryDate(): string {
    return this.lotteryDateForm.controls.time.value;
  }

  set lotteryDate(value: string) {
    this.lotteryDateForm.controls.time.setValue(value);
  }

  ngOnInit(): void {
    this.loadPresents();
    this.loadLotteries();
    this.loadWinnerResults();
    this.loadOpenLottery();
  }

  selectedLottery(): lotteryModel | undefined {
    return this.lotteries.find((lottery) => lottery.id === this.selectedLotteryId);
  }

  get canCreateLottery(): boolean {
    return !this.openLotteryLoading && !this.openLotteryError && this.openLottery?.isOpen !== true;
  }

  get isSelectedOpenLottery(): boolean {
    return this.openLottery?.isOpen === true &&
      this.selectedLotteryId === this.openLottery.lotteryId;
  }

  get filteredWinners(): winnerResultModel[] {
    const query = this.winnerSearchTerm.trim().toLocaleLowerCase();
    return query
      ? this.latestWinners.filter((winner) =>
        [
          winner.presentName,
          winner.winnerName,
          winner.lotteryDate,
          String(winner.year),
        ].some((value) => value.toLocaleLowerCase().includes(query))
      )
      : this.latestWinners;
  }

  clearWinnerSearch(): void {
    this.winnerSearchTerm = '';
  }

  loadOpenLottery(): void {
    this.openLotteryLoading = true;
    this.openLotteryError = '';
    this.lotteryService.getOpenLottery().subscribe({
      next: (status) => {
        this.openLottery = status;
        if (status.isOpen && status.lotteryId !== null) {
          this.selectedLotteryId = status.lotteryId;
          this.lotteryDate = this.selectedLottery()?.time ?? this.lotteryDate;
          this.applyWinnerResults();
        }
        this.openLotteryLoading = false;
      },
      error: (error: unknown) => {
        this.openLottery = null;
        this.openLotteryError = readHttpErrorMessage(error) ?? 'lottery.openStatusFailed';
        this.openLotteryLoading = false;
      },
    });
  }

  openAddLottery(): void {
    if (!this.canCreateLottery || this.saving || this.processing) {
      return;
    }
    this.editingLotteryId = null;
    this.lotteryDate = new Date().toISOString().slice(0, 10);
    this.lotteryDateForm.markAsPristine();
    this.lotteryDateForm.markAsUntouched();
    this.actionError = '';
    this.lotteryFormOpen = true;
  }

  openEditLottery(): void {
    const lottery = this.selectedLottery();
    if (!lottery || !this.isSelectedOpenLottery || this.saving || this.processing) {
      return;
    }
    this.editingLotteryId = lottery.id;
    this.lotteryDate = lottery.time;
    this.lotteryDateForm.markAsPristine();
    this.lotteryDateForm.markAsUntouched();
    this.actionError = '';
    this.lotteryFormOpen = true;
  }

  closeLotteryForm(): void {
    if (!this.saving) {
      this.lotteryFormOpen = false;
    }
  }

  saveLottery(): void {
    this.lotteryDateForm.markAllAsTouched();
    if (this.lotteryDateForm.invalid || this.saving) {
      this.actionError = 'lottery.dateRequired';
      return;
    }

    this.saving = true;
    this.updateLotterySelectorAvailability();
    this.actionError = '';
    this.successMessage = '';
    const editingId = this.editingLotteryId;
    const time = this.lotteryDate;
    const request = editingId === null
      ? this.lotteryService.addLottery({ time })
      : this.lotteryService.updateLottery(editingId, { time });

    request.subscribe({
      next: (response: Result<lotteryModel>) => {
        const savedLottery = response.data?.[0];
        if (!response.success || !savedLottery) {
          this.actionError = 'lottery.saveFailed';
          this.saving = false;
          this.updateLotterySelectorAvailability();
          return;
        }

        this.selectedLotteryId = savedLottery.id;
        this.lotteryFormOpen = false;
        this.latestWinners = [];
        this.successMessage = editingId === null ? 'lottery.addSuccess' : 'lottery.updateSuccess';
        this.saving = false;
        this.updateLotterySelectorAvailability();
        this.loadLotteries(savedLottery.id);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'lottery.saveFailed';
        this.saving = false;
        this.updateLotterySelectorAvailability();
        this.loadOpenLottery();
      },
    });
  }

  selectLottery(): void {
    const lottery = this.selectedLottery();
    this.lotteryDate = lottery?.time ?? '';
    this.actionError = '';
    this.successMessage = '';
    this.applyWinnerResults();
  }

  openProcessConfirmation(): void {
    if (!this.isSelectedOpenLottery || this.processing) {
      return;
    }
    this.actionError = '';
    this.processConfirmationOpen = true;
  }

  cancelProcessConfirmation(): void {
    if (!this.processing) {
      this.processConfirmationOpen = false;
    }
  }

  processLottery(): void {
    if (!this.isSelectedOpenLottery || this.processing) {
      return;
    }

    this.processing = true;
    this.updateLotterySelectorAvailability();
    this.actionError = '';
    this.successMessage = '';
    const lotteryId = this.openLottery?.lotteryId;
    this.lotteryService.drawOpenLottery().subscribe({
      next: (result: LotteryDrawResultModel) => {
        if (result.lotteryId !== lotteryId) {
          this.actionError = 'lottery.processFailed';
          this.processing = false;
          this.updateLotterySelectorAvailability();
          return;
        }

        this.successMessage = 'lottery.processSuccess';
        this.processConfirmationOpen = false;
        this.processing = false;
        this.updateLotterySelectorAvailability();
        this.loadWinnerResults();
        this.loadLotteries(lotteryId ?? undefined);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'lottery.processFailed';
        this.processing = false;
        this.updateLotterySelectorAvailability();
        this.loadLotteries(lotteryId ?? undefined);
        this.loadOpenLottery();
      },
    });
  }

  private loadPresents(): void {
    this.loading = true;
    this.loadError = '';
    this.presentService.getAllPresents().subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError = 'lottery.loadFailed';
          this.presents = [];
        } else {
          this.presents = response.data ?? [];
        }
        this.loading = false;
      },
      error: () => {
        this.loadError = 'lottery.loadFailed';
        this.loading = false;
      },
    });
  }

  private loadLotteries(preferredId?: number): void {
    this.loading = true;
    this.updateLotterySelectorAvailability();
    this.loadError = '';
    this.lotteryService.getLotteries().subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError = 'lottery.loadFailed';
          this.lotteries = [];
          this.selectedLotteryId = null;
        } else {
          this.lotteries = response.data ?? [];
          const preferredLottery = this.lotteries.find((lottery) => lottery.id === preferredId);
          const openLottery = this.lotteries.find((lottery) =>
            lottery.id === this.openLottery?.lotteryId
          );
          const selectedLottery = this.lotteries.find((lottery) => lottery.id === this.selectedLotteryId);
          this.selectedLotteryId = (preferredLottery ?? openLottery ?? selectedLottery ?? this.lotteries[0])?.id ?? null;
          this.lotteryDate = this.selectedLottery()?.time ?? '';
          this.applyWinnerResults();
        }
        this.loading = false;
        this.updateLotterySelectorAvailability();
      },
      error: () => {
        this.loadError = 'lottery.loadFailed';
        this.lotteries = [];
        this.selectedLotteryId = null;
        this.loading = false;
        this.updateLotterySelectorAvailability();
      },
    });
  }

  private updateLotterySelectorAvailability(): void {
    // Keep the select's reactive control state in sync with loading and draw operations.
    const control = this.lotterySelectorForm.controls.lotteryId;
    const shouldDisable = this.loading || this.lotteries.length === 0 || this.saving || this.processing;
    if (shouldDisable && control.enabled) {
      control.disable({ emitEvent: false });
    } else if (!shouldDisable && control.disabled) {
      control.enable({ emitEvent: false });
    }
  }

  private loadWinnerResults(): void {
    this.winnerResultsError = '';
    this.winnerService.getResults().subscribe({
      next: (response) => {
        if (!response.success) {
          this.winnerResultsError = 'winners.loadFailed';
          this.winnerResults = [];
          this.latestWinners = [];
        } else {
          this.winnerResults = response.data ?? [];
          this.applyWinnerResults();
        }
      },
      error: (error: unknown) => {
        this.winnerResultsError = readHttpErrorMessage(error) ?? 'winners.loadFailed';
        this.winnerResults = [];
        this.latestWinners = [];
      },
    });
  }

  private applyWinnerResults(): void {
    const selectedLottery = this.selectedLottery();
    this.latestWinners = selectedLottery
      ? this.winnerResults.filter((winner) => winner.lotteryId === selectedLottery.id)
      : [];
  }
}
