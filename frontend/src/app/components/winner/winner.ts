import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { winnerResultModel } from '../../models/winner';
import { readHttpErrorMessage } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { WinnerService } from '../../services/winnerService/winner-service';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

@Component({
  selector: 'app-winner',
  imports: [TranslatePipe, PresentImageUrlPipe, AppImageFallbackDirective],
  templateUrl: './winner.html',
  styleUrl: './winner.scss',
})
export class Winner implements OnInit {
  private readonly winnerService = inject(WinnerService);
  private readonly destroyRef = inject(DestroyRef);

  readonly results = signal<winnerResultModel[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadResults();
  }
  loadResults(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.winnerService.getResults().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage.set('winner.loadFailed');
          this.results.set([]);
        } else {
          this.results.set(response.data ?? []);
        }
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(readHttpErrorMessage(error) ?? 'winner.loadFailed');
        this.loading.set(false);
      },
    });
  }
}
