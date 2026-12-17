import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../../../i18n/translate.pipe';
import { LocalizedCurrencyPipe } from '../../../../i18n/localized-currency.pipe';
import { presentModel } from '../../../../models/present';
import { PresentImageUrlPipe } from '../../../../services/presentService/present-image-url.pipe';

@Component({
  selector: 'app-donor-gifts',
  imports: [TranslatePipe, LocalizedCurrencyPipe, PresentImageUrlPipe],
  templateUrl: './donor-gifts.html',
  styleUrl: './donor-gifts.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DonorGiftsComponent {
  // The parent owns fetching and grouping; this component only presents one donor's expandable gift list.
  readonly gifts = input.required<presentModel[]>();
  readonly loading = input(false);
  readonly loadError = input('');

  imageFallback(event: Event): void {
    if (event.target instanceof HTMLImageElement) {
      event.target.src = 'assets/present-placeholder.svg';
    }
  }
}
