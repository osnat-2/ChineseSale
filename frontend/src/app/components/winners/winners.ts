import { Component, OnInit, inject } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { winnerResultModel } from '../../models/winner';
import { readHttpErrorMessage } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { WinnerService } from '../../services/winnerService/winner-service';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

interface WinnerGroup {
  key: string;
  year: number;
  presentName: string;
  imageUrl: string;
  lotteryDate: string;
  winnerNames: string[];
}

@Component({
  selector: 'app-winners',
  imports: [TranslatePipe, PresentImageUrlPipe, AppImageFallbackDirective],
  templateUrl: './winners.html',
  styleUrl: './winners.scss',
})
export class Winners implements OnInit {
  private readonly winnerService = inject(WinnerService);

  results: winnerResultModel[] = [];
  loading = true;
  errorMessage = '';

  get winnerGroups(): WinnerGroup[] {
    const groups = new Map<string, WinnerGroup>();
    for (const result of this.results) {
      const key = String(result.lotteryPresentId);
      const group = groups.get(key);
      if (group) {
        group.winnerNames.push(result.winnerName);
      } else {
        groups.set(key, {
          key,
          year: result.year,
          presentName: result.presentName,
          imageUrl: result.imageUrl,
          lotteryDate: result.lotteryDate,
          winnerNames: [result.winnerName],
        });
      }
    }

    return [...groups.values()].sort((left, right) =>
      right.year - left.year ||
      left.presentName.localeCompare(right.presentName)
    );
  }

  ngOnInit(): void {
    this.loadResults();
  }
  private loadResults(): void {
    this.loading = true;
    this.errorMessage = '';
    this.winnerService.getResults().subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage = readHttpErrorMessage(response) ?? 'winners.loadFailed';
          this.results = [];
        } else {
          this.results = response.data ?? [];
        }
        this.loading = false;
      },
      error: (error: unknown) => {
        this.errorMessage = readHttpErrorMessage(error) ?? 'winners.loadFailed';
        this.loading = false;
      },
    });
  }
}
