import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { categoryModel } from '../../models/category';
import { presentModel } from '../../models/present';
import { CategoryService } from '../../services/categoryService/category-service';
import { AuthService } from '../../services/authService/auth-service';
import { CardService } from '../../services/cardService/card-service';
import { PresentQuery, PresentService } from '../../services/presentService/present-service';
import { LocalizedCurrencyPipe } from '../../i18n/localized-currency.pipe';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { hasApiResponseMessage, readHttpErrorCode, readHttpErrorMessage } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { PrimeUiModule } from '../../prime-ui.module';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { LotteryCountdown } from '../lottery-countdown/lottery-countdown';
import { FormFieldError } from '../form-field-error/form-field-error';
import {
  CARD_QUANTITY_MAX,
  CARD_QUANTITY_MIN,
  INT32_MAX,
  POSITIVE_ID_MIN,
  integerValidator,
} from '../../validation/validators';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';
import { createManagementState } from '../management/shared/management-state';

interface CatalogQuantityFormValues {
  // The selected record ID is part of CardDto too, so validate its server range before posting.
  presentId: number | null;
  quantity: number | null;
}

type CatalogQuantityFormControls = {
  [Key in keyof CatalogQuantityFormValues]: FormControl<CatalogQuantityFormValues[Key]>;
};

@Component({
  selector: 'app-catalog',
  imports: [ReactiveFormsModule, TranslatePipe, LocalizedCurrencyPipe, RouterLink, PresentImageUrlPipe, AppImageFallbackDirective, PrimeUiModule, LotteryCountdown, FormFieldError],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Catalog implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly quantityErrorMessages = {
    required: 'card.invalidQuantity',
    min: 'card.invalidQuantity',
    max: 'card.invalidQuantity',
    integer: 'card.invalidQuantity',
  };
  readonly categories = signal<categoryModel[]>([]);
  readonly categoryId = signal('');
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly categoryErrorMessage = signal('');
  readonly addingPresentId = signal<number | null>(null);
  private readonly quantityForms = new Map<number, FormGroup<CatalogQuantityFormControls>>();
  private readonly quantityFormRevision = signal(0);
  readonly addCardSuccessMessage = signal('');
  readonly addCardErrorMessage = signal('');
  readonly addCardErrorPresentId = signal<number | null>(null);
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly openLotteryLoading = signal(true);
  readonly openLotteryError = signal(false);
  readonly maximumQuantity = CARD_QUANTITY_MAX;
  readonly sortBy = signal<PresentQuery['sortBy']>('name');
  readonly sortDirection = signal<PresentQuery['sortDirection']>('asc');

  private readonly destroyRef = inject(DestroyRef);
  private readonly presentService = inject(PresentService);
  private readonly categoryService = inject(CategoryService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly isAuthenticated = inject(AuthService).isAuthenticated;
  private readonly state = createManagementState<presentModel>({
    matchesSearch: (present, query) =>
      [present.name, present.description]
        .some((value) => value?.toLocaleLowerCase().includes(query)),
    matchesAdditionalFilters: (present) => {
      const selectedCategoryId = this.categoryId();
      return !selectedCategoryId || String(present.categoryId) === selectedCategoryId;
    },
  });
  readonly presents = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly search = this.searchTerm;

  // כל ערך סינון ומיון נשמר ב־URL כדי ששינוי רענון והיסטוריית דפדפן ישמרו את התצוגה.
  private readonly syncCatalogUrl = effect(() => {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: this.searchTerm().trim() || null,
        categoryId: this.categoryId() || null,
        sortBy: this.sortBy(),
        sortDirection: this.sortDirection(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  // טעינה אחת של מתנות פעילות מספקת את כל הסינון והמיון המיידי בצד הלקוח.
  ngOnInit(): void {
    this.loadOpenLottery();
    this.restoreQueryState(this.route.snapshot.queryParamMap);
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((query) => this.restoreQueryState(query));
    this.loadCategories();
    this.loadPresents();
  }

  readonly canPurchase = computed(() => !this.openLotteryLoading() && this.openLottery()?.isOpen === true);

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

  loadPresents(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.presentService.getAllPresents({ onlyActive: true }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (result.success) {
          this.presents.set(result.data ?? []);
          for (const present of this.presents()) {
            if (!this.quantityForms.has(present.id)) {
              this.quantityForms.set(present.id, this.createQuantityForm(present.id));
            }
          }
          this.errorMessage.set('');
        } else {
          this.errorMessage.set(this.presents().length ? 'catalog.refreshFailed' : 'catalog.loadFailed');
        }
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.presents().length ? 'catalog.refreshFailed' : 'catalog.loadFailed');
        this.loading.set(false);
      }
    });
  }

  onSearchInput(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  setCategory(categoryId: number | null): void {
    this.categoryId.set(categoryId === null ? '' : String(categoryId));
  }

  setSort(sortBy: 'name' | 'price'): void {
    if (this.sortBy() === sortBy) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortBy.set(sortBy);
      this.sortDirection.set('asc');
    }
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.categoryId.set('');
    this.sortBy.set('name');
    this.sortDirection.set('asc');
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  retryCategories(): void {
    this.loadCategories();
  }

  readonly filteredPresents = computed(() => {
    const items = [...this.state.filteredItems()];
    const direction = this.sortDirection() === 'asc' ? 1 : -1;
    return items.sort((left, right) => {
      const comparison = this.sortBy() === 'price'
        ? left.price - right.price
        : left.name.localeCompare(right.name);
      return comparison * direction;
    });
  });
  readonly hasContentFilters = computed(() => Boolean(this.searchTerm().trim() || this.categoryId()));
  readonly hasAnyFilters = computed(() =>
    Boolean(this.searchTerm().trim() ||
      this.categoryId() ||
      this.sortBy() !== 'name' ||
      this.sortDirection() !== 'asc')
  );

  readonly catalogQueryParams = computed<Params>(() => {
    return {
      search: this.searchTerm().trim() || null,
      categoryId: this.categoryId() || null,
      sortBy: this.sortBy(),
      sortDirection: this.sortDirection(),
    };
  });

  signInQueryParams(present: presentModel): Params {
    const returnUrl = this.router.serializeUrl(this.router.createUrlTree(
      ['/catalog', present.id],
      { queryParams: this.catalogQueryParams() }
    ));
    return { returnUrl };
  }

  addPresentToBasket(present: presentModel): void {
    const form = this.quantityFormFor(present.id);
    const presentId = form.controls.presentId.value;
    const quantity = form.controls.quantity.value;
    if (
      !this.isAuthenticated() ||
      !this.canPurchase() ||
      this.addingPresentId() !== null ||
      !form.controls.presentId.valid ||
      presentId !== present.id ||
      !this.isValidQuantity(quantity)
    ) {
      return;
    }

    this.addingPresentId.set(present.id);
    this.addCardSuccessMessage.set('');
    this.addCardErrorMessage.set('');
    this.addCardErrorPresentId.set(null);

    this.cardService.addCard({ presentId, quantity })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (response) => {
        this.addCardSuccessMessage.set(hasApiResponseMessage(response) ? '' : 'card.addQuantitySuccess');
        this.addingPresentId.set(null);
      },
      error: (error: unknown) => {
        this.addCardErrorMessage.set(readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : readHttpErrorMessage(error) ?? 'card.addFailed');
        this.addCardErrorPresentId.set(present.id);
        this.addingPresentId.set(null);
      }
    });
  }

  quantityFor(presentId: number): number | null {
    this.quantityFormRevision();
    return this.quantityFormFor(presentId).controls.quantity.value;
  }

  quantityFormFor(presentId: number): FormGroup<CatalogQuantityFormControls> {
    let form = this.quantityForms.get(presentId);
    if (!form) {
      form = this.createQuantityForm(presentId);
      this.quantityForms.set(presentId, form);
    }
    return form;
  }

  adjustQuantity(presentId: number, adjustment: -1 | 1): void {
    const control = this.quantityFormFor(presentId).controls.quantity;
    const quantity = control.value;
    if (!this.isValidQuantity(quantity)) {
      return;
    }

    const nextQuantity = quantity + adjustment;
    if (this.isValidQuantity(nextQuantity)) {
      control.setValue(nextQuantity);
    }
  }

  isQuantityValid(presentId: number): boolean {
    this.quantityFormRevision();
    const control = this.quantityFormFor(presentId).controls.quantity;
    return control.valid && this.isValidQuantity(control.value);
  }

  private createQuantityForm(presentId: number): FormGroup<CatalogQuantityFormControls> {
    const form = this.formBuilder.group({
      presentId: new FormControl<number | null>(presentId, {
        validators: [
          Validators.required,
          Validators.min(POSITIVE_ID_MIN),
          Validators.max(INT32_MAX),
          integerValidator,
        ],
      }),
      quantity: new FormControl<number | null>(1, {
        validators: [
          Validators.required,
          Validators.min(CARD_QUANTITY_MIN),
          Validators.max(this.maximumQuantity),
          integerValidator,
        ],
      }),
    });
    form.controls.quantity.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.quantityFormRevision.update((revision) => revision + 1));
    return form;
  }

  private isValidQuantity(quantity: number | null): quantity is number {
    return typeof quantity === 'number' &&
      Number.isInteger(quantity) &&
      quantity >= CARD_QUANTITY_MIN &&
      quantity <= this.maximumQuantity;
  }

  private restoreQueryState(query: { get: (name: string) => string | null }): void {
    this.searchTerm.set(query.get('search') ?? '');
    const categoryId = query.get('categoryId') ?? query.get('category') ?? '';
    this.categoryId.set(Number.isInteger(Number(categoryId)) && Number(categoryId) > 0 ? categoryId : '');
    this.sortBy.set(query.get('sortBy') === 'price' ? 'price' : 'name');
    this.sortDirection.set(query.get('sortDirection') === 'desc' ? 'desc' : 'asc');
  }

  private loadCategories(): void {
    this.categoryService.getAllCategories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.categories.set(result.success ? result.data ?? [] : []);
        this.categoryErrorMessage.set(result.success ? '' : 'catalog.categoriesUnavailable');
      },
      error: () => {
        this.categories.set([]);
        this.categoryErrorMessage.set('catalog.categoriesUnavailable');
      },
    });
  }
}