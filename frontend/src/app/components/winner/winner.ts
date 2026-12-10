import { Component, OnInit, inject } from '@angular/core';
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

  results: winnerResultModel[] = [];
  loading = true;
  errorMessage = '';

  ngOnInit(): void {
    this.loadResults();
  }
  loadResults(): void {
    this.loading = true;
    this.errorMessage = '';
    this.winnerService.getResults().subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage = 'winner.loadFailed';
          this.results = [];
        } else {
          this.results = response.data ?? [];
        }
        this.loading = false;
      },
      error: (error: unknown) => {
        this.errorMessage = readHttpErrorMessage(error) ?? 'winner.loadFailed';
        this.loading = false;
      },
    });
  }
}
