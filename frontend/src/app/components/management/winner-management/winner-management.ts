import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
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

@Component({
  selector: 'app-winner-management',
  imports: [FormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, SelectModule, TagModule, Search],
  templateUrl: './winner-management.html',
  styleUrl: './winner-management.scss',
})
export class WinnerManagement implements OnInit {
  private readonly presentService = inject(PresentService);
  private readonly lotteryService = inject(LotteryService);
  private readonly winnerService = inject(WinnerService);

  presents: presentModel[] = [];
  lotteries: lotteryModel[] = [];
  openLottery: OpenLotteryModel | null = null;
  selectedLotteryId: number | null = null;
  winnerSearchTerm = '';
  lotteryDate = '';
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
    this.actionError = '';
    this.lotteryFormOpen = true;
  }

  closeLotteryForm(): void {
    if (!this.saving) {
      this.lotteryFormOpen = false;
    }
  }

  saveLottery(): void {
    const parsedDate = new Date(`${this.lotteryDate}T00:00:00.000Z`);
    if (
      !this.lotteryDate ||
      this.saving ||
      !/^\d{4}-\d{2}-\d{2}$/.test(this.lotteryDate) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== this.lotteryDate
    ) {
      this.actionError = 'lottery.dateRequired';
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.successMessage = '';
    const editingId = this.editingLotteryId;
    const request = editingId === null
      ? this.lotteryService.addLottery({ time: this.lotteryDate })
      : this.lotteryService.updateLottery(editingId, { time: this.lotteryDate });

    request.subscribe({
      next: (response: Result<lotteryModel>) => {
        const savedLottery = response.data?.[0];
        if (!response.success || !savedLottery) {
          this.actionError = 'lottery.saveFailed';
          this.saving = false;
          return;
        }

        this.selectedLotteryId = savedLottery.id;
        this.lotteryFormOpen = false;
        this.latestWinners = [];
        this.successMessage = editingId === null ? 'lottery.addSuccess' : 'lottery.updateSuccess';
        this.saving = false;
        this.loadLotteries(savedLottery.id);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'lottery.saveFailed';
        this.saving = false;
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
    this.actionError = '';
    this.successMessage = '';
    const lotteryId = this.openLottery?.lotteryId;
    this.lotteryService.drawOpenLottery().subscribe({
      next: (result: LotteryDrawResultModel) => {
        if (result.lotteryId !== lotteryId) {
          this.actionError = 'lottery.processFailed';
          this.processing = false;
          return;
        }

        this.successMessage = 'lottery.processSuccess';
        this.processConfirmationOpen = false;
        this.processing = false;
        this.loadWinnerResults();
        this.loadLotteries(lotteryId ?? undefined);
        this.loadOpenLottery();
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'lottery.processFailed';
        this.processing = false;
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
      },
      error: () => {
        this.loadError = 'lottery.loadFailed';
        this.lotteries = [];
        this.selectedLotteryId = null;
        this.loading = false;
      },
    });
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
