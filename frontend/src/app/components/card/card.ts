import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { cardModel } from '../../models/card';
import { CardService } from '../../services/cardService/card-service';
import { RouterLink } from '@angular/router';
import { hasApiResponseMessage } from '../../models/api-message';
import { PrimeUiModule } from '../../prime-ui.module';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';
import { LocalizedCurrencyPipe } from '../../i18n/localized-currency.pipe';

interface CardGroup {
  presentId: number;
  presentName: string;
  categoryName: string;
  imageUrl: string;
  unitPrice: number;
  cards: cardModel[];
}

@Component({
  selector: 'app-card',
  imports: [RouterLink, TranslatePipe, PrimeUiModule, PresentImageUrlPipe, AppImageFallbackDirective, LocalizedCurrencyPipe],
  templateUrl: './card.html',
  styleUrl: './card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Card implements OnInit {
  readonly cardGroups = signal<CardGroup[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  private readonly destroyRef = inject(DestroyRef);
  private readonly cardService = inject(CardService);

  ngOnInit(): void {
    this.loadCards();
  }

  loadCards(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.cardService.getMyCards(false).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (result.success) {
          this.cardGroups.set(this.groupCards(result.data ?? []));
        } else {
          this.errorMessage.set(this.cardGroups().length ? 'card.refreshFailed' : 'card.loadFailed');
        }
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.cardGroups().length ? 'card.refreshFailed' : 'card.loadFailed');
        this.loading.set(false);
      }
    });
  }

  readonly totalCardCount = computed(() =>
    this.cardGroups().reduce((total, group) => total + group.cards.length, 0)
  );

  removeCard(group: CardGroup): void {
    const card = group.cards[0];
    if (this.submitting() || !card) return;
    this.submitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.cardService.removeCard(card.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.cardGroups.update((groups) => groups.flatMap((currentGroup) => {
          if (currentGroup.presentId !== group.presentId) return [currentGroup];
          const remainingCards = currentGroup.cards.filter((item) => item.id !== card.id);
          return remainingCards.length ? [{ ...currentGroup, cards: remainingCards }] : [];
        }));
        this.successMessage.set(hasApiResponseMessage(response) ? '' : 'card.removeSuccess');
        this.submitting.set(false);
      },
      error: () => {
        this.errorMessage.set('card.removeFailed');
        this.submitting.set(false);
      }
    });
  }

  private groupCards(cards: cardModel[]): CardGroup[] {
    const groups = new Map<number, CardGroup>();

    for (const card of cards) {
      const group = groups.get(card.presentId);
      if (group) {
        group.cards.push(card);
        continue;
      }

      const presentName = typeof card.present?.name === 'string' ? card.present.name.trim() : '';
      const categoryName = typeof card.present?.categoryName === 'string'
        ? card.present.categoryName.trim()
        : '';
      // Build ticket metadata once so each present appears as one visual gift card.
      const imageUrl = typeof card.present?.imageUrl === 'string' ? card.present.imageUrl : '';
      const unitPrice = Number.isFinite(card.unitPrice) ? card.unitPrice : card.present?.price ?? 0;
      groups.set(card.presentId, { presentId: card.presentId, presentName, categoryName, imageUrl, unitPrice, cards: [card] });
    }

    return Array.from(groups.values());
  }
}