import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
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
import { SelectModule } from 'primeng/select';
import { Search } from '../search/search';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { FormFieldError } from '../form-field-error/form-field-error';
import {
  CARD_QUANTITY_MAX,
  CARD_QUANTITY_MIN,
  INT32_MAX,
  POSITIVE_ID_MIN,
  integerValidator,
} from '../../validation/validators';
import { AppImageFallbackDirective } from '../../shared/directives/app-image-fallback.directive';

interface CatalogFilterFormValues {
  sortBy: PresentQuery['sortBy'];
  sortDirection: PresentQuery['sortDirection'];
}

type CatalogFilterFormControls = {
  [Key in keyof CatalogFilterFormValues]: FormControl<CatalogFilterFormValues[Key]>;
};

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
  imports: [ReactiveFormsModule, TranslatePipe, LocalizedCurrencyPipe, RouterLink, PresentImageUrlPipe, AppImageFallbackDirective, PrimeUiModule, SelectModule, Search, FormFieldError],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Catalog {
  @ViewChild(Search) private searchInput?: Search;

  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly filterForm: FormGroup<CatalogFilterFormControls> = this.formBuilder.group({
    sortBy: this.formBuilder.control<PresentQuery['sortBy']>('name'),
    sortDirection: this.formBuilder.control<PresentQuery['sortDirection']>('asc'),
  });
  readonly quantityErrorMessages = {
    required: 'card.invalidQuantity',
    min: 'card.invalidQuantity',
    max: 'card.invalidQuantity',
    integer: 'card.invalidQuantity',
  };
  readonly presents = signal<presentModel[]>([]);
  readonly categories = signal<categoryModel[]>([]);
  readonly search = signal('');
  private readonly loadedSearch = signal('');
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

  private readonly destroyRef = inject(DestroyRef);
  private readonly presentService = inject(PresentService);
  private readonly categoryService = inject(CategoryService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly isAuthenticated = inject(AuthService).isAuthenticated;

  // Signal-backed results and computed filters notify the OnPush view after API callbacks.
  ngOnInit(): void {
    this.loadOpenLottery();
    const query = this.route.snapshot.queryParamMap;
    this.search.set(query.get('search') ?? '');
    this.loadedSearch.set(this.search().trim());
    const categoryId = query.get('categoryId') ?? '';
    this.categoryId.set(Number.isInteger(Number(categoryId)) && Number(categoryId) > 0 ? categoryId : '');
    this.filterForm.setValue({
      sortBy: query.get('sortBy') === 'price' ? 'price' : 'name',
      sortDirection: query.get('sortDirection') === 'desc' ? 'desc' : 'asc',
    });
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
    const filters = this.filterForm.getRawValue();
    const query: PresentQuery = {
      categoryId: this.categoryId() ? Number(this.categoryId()) : undefined,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
    };

    this.presentService.getAllPresents(query).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (result.success) {
          this.presents.set(result.data ?? []);
          for (const present of this.presents()) {
            if (!this.quantityForms.has(present.id)) {
              this.quantityForms.set(present.id, this.createQuantityForm(present.id));
            }
          }
          this.loadedSearch.set(this.search().trim());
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

  applyFilters(): void {
    if (this.searchInput) {
      this.search.set(this.searchInput.searchControl.value);
    }
    this.loadPresents();
  }

  clearFilters(): void {
    this.search.set('');
    this.categoryId.set('');
    this.filterForm.reset({ sortBy: 'name', sortDirection: 'asc' });
    this.loadPresents();
  }

  clearSearch(): void {
    this.search.set('');
    this.loadPresents();
  }

  retryCategories(): void {
    this.loadCategories();
  }

  readonly hasContentFilters = computed(() => Boolean(this.search().trim() || this.categoryId()));

  readonly filteredPresents = computed(() => {
    const query = this.loadedSearch().toLocaleLowerCase();
    if (!query) {
      return this.presents();
    }

    return this.presents().filter((present) => {
      const categoryName = present.categoryName ?? '';
      return [present.name, present.description, categoryName]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  });

  readonly catalogQueryParams = computed<Params>(() => {
    const filters = this.filterForm.getRawValue();
    return {
      search: this.search().trim() || null,
      categoryId: this.categoryId() || null,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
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