import { Component, inject, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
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

@Component({
  selector: 'app-catalog',
  imports: [FormsModule, TranslatePipe, LocalizedCurrencyPipe, RouterLink, PresentImageUrlPipe, PrimeUiModule, SelectModule, Search],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss'
})
export class Catalog {
  @ViewChild(Search) private searchInput?: Search;

  presents: presentModel[] = [];
  categories: categoryModel[] = [];
  search = '';
  private loadedSearch = '';
  categoryId = '';
  sortBy: PresentQuery['sortBy'] = 'name';
  sortDirection: PresentQuery['sortDirection'] = 'asc';
  loading = true;
  errorMessage = '';
  categoryErrorMessage = '';
  addingPresentId: number | null = null;
  quantities: Record<number, number | null> = {};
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
    this.sortBy = query.get('sortBy') === 'price' ? 'price' : 'name';
    this.sortDirection = query.get('sortDirection') === 'desc' ? 'desc' : 'asc';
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
    const query: PresentQuery = {
      categoryId: this.categoryId ? Number(this.categoryId) : undefined,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection
    };

    this.presentService.getAllPresents(query).subscribe({
      next: (result) => {
        if (result.success) {
          this.presents = result.data ?? [];
          for (const present of this.presents) {
            if (this.quantities[present.id] === undefined) {
              this.quantities[present.id] = 1;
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
    this.sortBy = 'name';
    this.sortDirection = 'asc';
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
    return {
      search: this.search.trim() || null,
      categoryId: this.categoryId || null,
      sortBy: this.sortBy,
      sortDirection: this.sortDirection,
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
    return this.quantities[presentId] === undefined ? 1 : this.quantities[presentId];
  }

  adjustQuantity(presentId: number, adjustment: -1 | 1): void {
    const quantity = this.quantityFor(presentId);
    if (!this.isValidQuantity(quantity)) {
      return;
    }

    const nextQuantity = quantity + adjustment;
    if (this.isValidQuantity(nextQuantity)) {
      this.quantities[presentId] = nextQuantity;
    }
  }

  isQuantityValid(presentId: number): boolean {
    return this.isValidQuantity(this.quantityFor(presentId));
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