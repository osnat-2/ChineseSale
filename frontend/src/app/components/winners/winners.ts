import { ChangeDetectionStrategy, Component, computed, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Winners implements OnInit {
  private readonly winnerService = inject(WinnerService);
  private readonly destroyRef = inject(DestroyRef);

  readonly results = signal<winnerResultModel[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  readonly winnerGroups = computed<WinnerGroup[]>(() => {
    const groups = new Map<string, WinnerGroup>();
    for (const result of this.results()) {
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
  });

  ngOnInit(): void {
    this.loadResults();
  }
  private loadResults(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.winnerService.getResults().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage.set(readHttpErrorMessage(response) ?? 'winners.loadFailed');
          this.results.set([]);
        } else {
          this.results.set(response.data ?? []);
        }
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(readHttpErrorMessage(error) ?? 'winners.loadFailed');
        this.loading.set(false);
      },
    });
  }
}
