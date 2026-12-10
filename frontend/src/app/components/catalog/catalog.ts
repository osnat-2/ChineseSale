import { Component, inject, ViewChild } from '@angular/core';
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
import { hasApiResponseMessage, readHttpErrorCode } from '../../models/api-message';
import { PresentImageUrlPipe } from '../../services/presentService/present-image-url.pipe';
import { PrimeUiModule } from '../../prime-ui.module';
import { SelectModule } from 'primeng/select';
import { Search } from '../search/search';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { FormFieldError } from '../form-field-error/form-field-error';
import { integerValidator } from '../../validation/validators';

interface CatalogFilterFormValues {
  sortBy: PresentQuery['sortBy'];
  sortDirection: PresentQuery['sortDirection'];
}

type CatalogFilterFormControls = {
  [Key in keyof CatalogFilterFormValues]: FormControl<CatalogFilterFormValues[Key]>;
};

interface CatalogQuantityFormValues {
  quantity: number | null;
}

type CatalogQuantityFormControls = {
  [Key in keyof CatalogQuantityFormValues]: FormControl<CatalogQuantityFormValues[Key]>;
};

@Component({
  selector: 'app-catalog',
  imports: [ReactiveFormsModule, TranslatePipe, LocalizedCurrencyPipe, RouterLink, PresentImageUrlPipe, PrimeUiModule, SelectModule, Search, FormFieldError],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss'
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
  presents: presentModel[] = [];
  categories: categoryModel[] = [];
  search = '';
  private loadedSearch = '';
  categoryId = '';
  loading = true;
  errorMessage = '';
  categoryErrorMessage = '';
  addingPresentId: number | null = null;
  private readonly quantityForms = new Map<number, FormGroup<CatalogQuantityFormControls>>();
  addCardSuccessMessage = '';
  addCardErrorMessage = '';
  addCardErrorPresentId: number | null = null;
  openLottery: OpenLotteryModel | null = null;
  openLotteryLoading = true;
  openLotteryError = false;
  readonly maximumQuantity = 100;

  private readonly presentService = inject(PresentService);
  private readonly categoryService = inject(CategoryService);
  private readonly cardService = inject(CardService);
  private readonly lotteryService = inject(LotteryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly isAuthenticated = inject(AuthService).isAuthenticated;

  ngOnInit(): void {
    this.loadOpenLottery();
    const query = this.route.snapshot.queryParamMap;
    this.search = query.get('search') ?? '';
    this.loadedSearch = this.search.trim();
    const categoryId = query.get('categoryId') ?? '';
    this.categoryId = Number.isInteger(Number(categoryId)) && Number(categoryId) > 0 ? categoryId : '';
    this.filterForm.setValue({
      sortBy: query.get('sortBy') === 'price' ? 'price' : 'name',
      sortDirection: query.get('sortDirection') === 'desc' ? 'desc' : 'asc',
    });
    this.loadCategories();
    this.loadPresents();
  }

  get canPurchase(): boolean {
    return !this.openLotteryLoading && this.openLottery?.isOpen === true;
  }

  loadOpenLottery(): void {
    this.openLotteryLoading = true;
    this.openLotteryError = false;
    this.lotteryService.getOpenLottery().subscribe({
      next: (status) => {
        this.openLottery = status;
        this.openLotteryLoading = false;
      },
      error: () => {
        this.openLottery = null;
        this.openLotteryError = true;
        this.openLotteryLoading = false;
      },
    });
  }

  loadPresents(): void {
    this.loading = true;
    this.errorMessage = '';
    const filters = this.filterForm.getRawValue();
    const query: PresentQuery = {
      categoryId: this.categoryId ? Number(this.categoryId) : undefined,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
    };

    this.presentService.getAllPresents(query).subscribe({
      next: (result) => {
        if (result.success) {
          this.presents = result.data ?? [];
          for (const present of this.presents) {
            if (!this.quantityForms.has(present.id)) {
              this.quantityForms.set(present.id, this.createQuantityForm());
            }
          }
          this.loadedSearch = this.search.trim();
          this.errorMessage = '';
        } else {
          this.errorMessage = this.presents.length ? 'catalog.refreshFailed' : 'catalog.loadFailed';
        }
        this.loading = false;
      },
      error: () => {
        this.errorMessage = this.presents.length ? 'catalog.refreshFailed' : 'catalog.loadFailed';
        this.loading = false;
      }
    });
  }

  applyFilters(): void {
    if (this.searchInput) {
      this.search = this.searchInput.searchControl.value;
    }
    this.loadPresents();
  }

  clearFilters(): void {
    this.search = '';
    this.categoryId = '';
    this.filterForm.reset({ sortBy: 'name', sortDirection: 'asc' });
    this.loadPresents();
  }

  clearSearch(): void {
    this.search = '';
    this.loadPresents();
  }

  retryCategories(): void {
    this.loadCategories();
  }

  get hasContentFilters(): boolean {
    return Boolean(this.search.trim() || this.categoryId);
  }

  get filteredPresents(): presentModel[] {
    const query = this.loadedSearch.toLocaleLowerCase();
    if (!query) {
      return this.presents;
    }

    return this.presents.filter((present) => {
      const categoryName = present.categoryName ?? '';
      return [present.name, present.description, categoryName]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  }

  get catalogQueryParams(): Params {
    const filters = this.filterForm.getRawValue();
    return {
      search: this.search.trim() || null,
      categoryId: this.categoryId || null,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
    };
  }

  signInQueryParams(present: presentModel): Params {
    const returnUrl = this.router.serializeUrl(this.router.createUrlTree(
      ['/catalog', present.id],
      { queryParams: this.catalogQueryParams }
    ));
    return { returnUrl };
  }

  addPresentToBasket(present: presentModel): void {
    const quantity = this.quantityFor(present.id);
    if (
      !this.isAuthenticated() ||
      !this.canPurchase ||
      this.addingPresentId !== null ||
      !this.isValidQuantity(quantity)
    ) {
      return;
    }

    this.addingPresentId = present.id;
    this.addCardSuccessMessage = '';
    this.addCardErrorMessage = '';
    this.addCardErrorPresentId = null;

    this.cardService.addCard({ presentId: present.id, quantity }).subscribe({
      next: (response) => {
        this.addCardSuccessMessage = hasApiResponseMessage(response) ? '' : 'card.addQuantitySuccess';
        this.addingPresentId = null;
      },
      error: (error: unknown) => {
        this.addCardErrorMessage = readHttpErrorCode(error) === 'LOTTERY_NOT_OPEN'
          ? 'lottery.noOpenPurchases'
          : 'card.addFailed';
        this.addCardErrorPresentId = present.id;
        this.addingPresentId = null;
      }
    });
  }

  quantityFor(presentId: number): number | null {
    return this.quantityFormFor(presentId).controls.quantity.value;
  }

  quantityFormFor(presentId: number): FormGroup<CatalogQuantityFormControls> {
    let form = this.quantityForms.get(presentId);
    if (!form) {
      form = this.createQuantityForm();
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
    const control = this.quantityFormFor(presentId).controls.quantity;
    return control.valid && this.isValidQuantity(control.value);
  }

  private createQuantityForm(): FormGroup<CatalogQuantityFormControls> {
    return this.formBuilder.group({
      quantity: new FormControl<number | null>(1, {
        validators: [
          Validators.required,
          Validators.min(1),
          Validators.max(this.maximumQuantity),
          integerValidator,
        ],
      }),
    });
  }

  private isValidQuantity(quantity: number | null): quantity is number {
    return typeof quantity === 'number' &&
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= this.maximumQuantity;
  }

  private loadCategories(): void {
    this.categoryService.getAllCategories().subscribe({
      next: (result) => {
        this.categories = result.success ? result.data ?? [] : [];
        this.categoryErrorMessage = result.success ? '' : 'catalog.categoriesUnavailable';
      },
      error: () => {
        this.categories = [];
        this.categoryErrorMessage = 'catalog.categoriesUnavailable';
      },
    });
  }

  imageFallback(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/present-placeholder.svg';
  }
}