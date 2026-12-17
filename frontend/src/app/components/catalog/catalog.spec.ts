import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { Catalog } from './catalog';
import { AuthService } from '../../services/authService/auth-service';
import { CardService } from '../../services/cardService/card-service';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { PresentService } from '../../services/presentService/present-service';
import { CategoryService } from '../../services/categoryService/category-service';
import { LanguageService } from '../../i18n/language.service';
import { presentModel } from '../../models/present';

describe('Catalog', () => {
  let component: Catalog;
  let fixture: ComponentFixture<Catalog>;
  const presentService = { getAllPresents: jasmine.createSpy().and.returnValue(of({ success: true, data: [] })) };
  const categoryService = { getAllCategories: jasmine.createSpy().and.returnValue(of({ success: true, data: [] })) };
  const cardService = { addCard: jasmine.createSpy().and.returnValue(of('Card added successfully.')) };
  const lotteryService = {
    getOpenLottery: jasmine.createSpy().and.returnValue(of({
      isOpen: true,
      lotteryId: 1,
      year: 2099,
      time: '2099-12-31',
    })),
  };
  const isAuthenticated = signal(false);

  const createPresent = (id: number): presentModel => ({
    id,
    name: `Present ${id}`,
    donorId: 1,
    categoryId: 1,
    quantity: 1,
    price: 10,
    description: 'Test present',
    imageUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
    isActive: true
  });

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    presentService.getAllPresents.calls.reset();
    categoryService.getAllCategories.calls.reset();
    cardService.addCard.calls.reset();
    lotteryService.getOpenLottery.calls.reset();
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [] }));
    categoryService.getAllCategories.and.returnValue(of({ success: true, data: [] }));
    cardService.addCard.and.returnValue(of('Card added successfully.'));
    lotteryService.getOpenLottery.and.returnValue(of({
      isOpen: true,
      lotteryId: 1,
      year: 2099,
      time: '2099-12-31',
    }));
    isAuthenticated.set(false);
    await TestBed.configureTestingModule({
      imports: [Catalog],
      providers: [
        provideHttpClient(),
        { provide: PresentService, useValue: presentService },
        { provide: CategoryService, useValue: categoryService },
        { provide: CardService, useValue: cardService },
        { provide: LotteryService, useValue: lotteryService },
        { provide: AuthService, useValue: { isAuthenticated } },
        provideRouter([])
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(Catalog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('shows the empty state when the API returns no active presents', () => {
    expect(component.presents()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('There are no active presents right now.');
  });

  it('shows the open lottery countdown and hides it when there is no open lottery', () => {
    expect(lotteryService.getOpenLottery).toHaveBeenCalledTimes(1);
    const catalog = fixture.nativeElement.querySelector('.catalog-page') as HTMLElement;
    const countdown = fixture.nativeElement.querySelector('app-lottery-countdown') as HTMLElement;
    expect(catalog.firstElementChild).toBe(countdown);

    component.openLottery.set({ isOpen: false, lotteryId: null, year: null, time: null });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-lottery-countdown')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No lottery is open for ticket purchases right now.');
  });

  it('shows the API category name or a clear fallback on present cards', () => {
    component.presents.set([{ ...createPresent(1), categoryName: 'Books' }, createPresent(2)]);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.present-card');
    expect(cards[0].querySelector('.category-tag')?.textContent).toContain('Books');
    expect(cards[1].querySelector('.category-tag')?.textContent).toContain('Category unavailable');
  });

  it('uses the available placeholder when a present image fails to load', () => {
    component.presents.set([createPresent(1)]);
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('.present-card img') as HTMLImageElement;
    image.dispatchEvent(new Event('error'));

    expect(image.getAttribute('src')).toBe('assets/present-placeholder.svg');
  });

  it('keeps the previous results visible and offers retry when refreshing fails', () => {
    const present = createPresent(1);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [present] }));
    component.loadPresents();
    fixture.detectChanges();

    presentService.getAllPresents.and.returnValue(throwError(() => new Error('offline')));
    component.loadPresents();
    fixture.detectChanges();

    expect(component.presents()).toEqual([present]);
    expect(fixture.nativeElement.querySelector('.present-card')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain(
      'Unable to update the catalog. Your previous results are still shown.'
    );
    expect(fixture.nativeElement.querySelector('.state-message button')?.textContent).toContain('Retry');
  });

  it('distinguishes an empty catalog from filters with no matches and can clear filters', () => {
    component.search.set('missing');
    component.loadPresents();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No presents match these filters.');

    component.clearFilters();
    fixture.detectChanges();

    expect(component.search()).toBe('');
    expect(component.categoryId()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('There are no active presents right now.');
  });

  it('combines category and search client-side without another presents request', () => {
    const present = { ...createPresent(1), name: 'Handmade gift', categoryId: 1 };
    const otherPresent = { ...createPresent(2), name: 'Handmade bowl', categoryId: 2 };
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [present, otherPresent] }));
    component.loadPresents();
    fixture.detectChanges();

    component.search.set('  handmade  ');
    component.categoryId.set('2');
    fixture.detectChanges();

    expect(component.filteredPresents()).toEqual([otherPresent]);
    expect(presentService.getAllPresents).toHaveBeenCalledWith({ onlyActive: true });
  });

  it('matches catalogue search against present names and descriptions', () => {
    const present = createPresent(1);
    const otherPresent = { ...createPresent(2), categoryId: 2, description: 'Home goods' };
    presentService.getAllPresents.and.returnValue(of({
      success: true,
      data: [present, otherPresent],
    }));
    component.categories.set([]);
    component.search.set('HOME');

    component.loadPresents();
    fixture.detectChanges();

    expect(component.filteredPresents()).toEqual([otherPresent]);
    expect(fixture.nativeElement.querySelectorAll('.present-card').length).toBe(1);
    expect(presentService.getAllPresents).toHaveBeenCalledWith({ onlyActive: true });
  });

  it('applies the latest search value immediately while typing', () => {
    const present = createPresent(1);
    const otherPresent = { ...createPresent(2), name: 'Handmade gift' };
    presentService.getAllPresents.and.returnValue(of({
      success: true,
      data: [present, otherPresent],
    }));
    component.loadPresents();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#catalog-search') as HTMLInputElement;
    input.value = 'handmade';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.search()).toBe('handmade');
    expect(component.filteredPresents()).toEqual([otherPresent]);
  });

  it('clears only the search query and reapplies the other selected filters', () => {
    component.search.set('handmade');
    component.categoryId.set('2');
    component.sortBy.set('price');
    component.sortDirection.set('desc');
    fixture.detectChanges();

    const clearSearchButton = fixture.nativeElement.querySelector(
      '.catalog-search-control .clear-search'
    ) as HTMLButtonElement;
    expect(clearSearchButton.getAttribute('aria-label')).toBe('Clear search');
    clearSearchButton.click();
    fixture.detectChanges();

    expect(component.search()).toBe('');
    expect(component.categoryId()).toBe('2');
    expect(component.sortBy()).toBe('price');
    expect(component.sortDirection()).toBe('desc');
  });

  it('toggles sort direction in the segmented control and exposes its pressed state', () => {
    component.presents.set([
      { ...createPresent(1), name: 'Zulu', price: 20 },
      { ...createPresent(2), name: 'Alpha', price: 10 },
    ]);
    fixture.detectChanges();

    const nameSort = fixture.nativeElement.querySelectorAll('.sort-pill')[0] as HTMLButtonElement;
    nameSort.click();
    fixture.detectChanges();

    expect(component.sortBy()).toBe('name');
    expect(component.sortDirection()).toBe('desc');
    expect(nameSort.getAttribute('aria-pressed')).toBe('true');

    nameSort.click();
    fixture.detectChanges();
    expect(component.sortDirection()).toBe('asc');
  });

  it('combines category chips with search and clears all active filters', () => {
    component.categories.set([
      { id: 1, name: 'Books', isActive: true },
      { id: 2, name: 'Home', isActive: true },
    ] as never);
    component.presents.set([
      { ...createPresent(1), categoryId: 1, name: 'Desk', description: 'Wooden desk' },
      { ...createPresent(2), categoryId: 2, name: 'Home gift', description: 'A gift' },
    ]);
    fixture.detectChanges();

    const homeChip = Array.from(fixture.nativeElement.querySelectorAll('.category-chip'))[2] as HTMLButtonElement;
    homeChip.click();
    const input = fixture.nativeElement.querySelector('#catalog-search') as HTMLInputElement;
    input.value = 'gift';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.categoryId()).toBe('2');
    expect(component.filteredPresents().map((present) => present.id)).toEqual([2]);

    const clearButton = fixture.nativeElement.querySelector('.clear-filters') as HTMLButtonElement;
    clearButton.click();
    fixture.detectChanges();
    expect(component.searchTerm()).toBe('');
    expect(component.categoryId()).toBe('');
    expect(component.sortBy()).toBe('name');
    expect(component.sortDirection()).toBe('asc');
  });

  it('builds catalog URL params from search, category, and sort signals', () => {
    component.searchTerm.set('  handmade ');
    component.categoryId.set('2');
    component.sortBy.set('price');
    component.sortDirection.set('desc');

    expect(component.catalogQueryParams()).toEqual({
      search: 'handmade',
      categoryId: '2',
      sortBy: 'price',
      sortDirection: 'desc',
    });
  });

  it('shows category loading feedback and allows categories to be retried', () => {
    categoryService.getAllCategories.and.returnValue(throwError(() => new Error('offline')));
    component.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Categories could not be loaded. You can still browse all presents.'
    );

    categoryService.getAllCategories.and.returnValue(of({ success: true, data: [] }));
    (fixture.nativeElement.querySelector('.state-warning button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.categoryErrorMessage()).toBe('');
    expect(fixture.nativeElement.querySelector('.state-warning')).toBeNull();
  });

  it('shows an error state when loading fails', () => {
    presentService.getAllPresents.and.returnValue(throwError(() => new Error('offline')));
    component.loadPresents();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Unable to load the catalog. Please try again.');

    TestBed.inject(LanguageService).setLanguage('he');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('לא ניתן לטעון את הקטלוג. נסו שוב.');
  });

  it('shows sign-in links but no add buttons to anonymous visitors', () => {
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(1)] }));
    component.loadPresents();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button.add-to-basket')).toBeNull();
    expect(fixture.nativeElement.querySelector('.sign-in-to-add')).toBeTruthy();
  });

  it('shows one add-to-basket button per present to authenticated users', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({
      success: true,
      data: [createPresent(1), createPresent(2)]
    }));
    component.loadPresents();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('button.add-to-basket').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.purchase-controls input[type="number"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('disables purchase actions when no lottery is open', () => {
    isAuthenticated.set(true);
    lotteryService.getOpenLottery.and.returnValue(of({ isOpen: false, lotteryId: null, year: null }));
    presentService.getAllPresents.and.returnValue(of({
      success: true,
      data: [createPresent(1)],
    }));
    component.loadOpenLottery();
    component.loadPresents();
    fixture.detectChanges();

    expect(component.canPurchase()).toBeFalse();
    expect((fixture.nativeElement.querySelector('button.add-to-basket') as HTMLButtonElement).disabled)
      .toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('No lottery is open for ticket purchases right now.');
  });

  it('keeps the quantity selector and add action inside each present card', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(1)] }));
    component.loadPresents();
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.present-card') as HTMLElement;
    expect(card.querySelector('.purchase-controls input[type="number"]')).toBeTruthy();
    expect(card.querySelector('.purchase-controls button[type="submit"]')).toBeTruthy();
    expect(card.querySelector('[role="dialog"]')).toBeNull();
  });

  it('increments and decrements the inline quantity without crossing its limits', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(7)] }));
    component.loadPresents();
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('.number-stepper button') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].disabled).toBeTrue();
    buttons[1].click();
    fixture.detectChanges();
    expect(component.quantityFor(7)).toBe(2);
    buttons[0].click();
    fixture.detectChanges();
    expect(component.quantityFor(7)).toBe(1);

    component.quantityFormFor(7).controls.quantity.setValue(component.maximumQuantity);
    fixture.detectChanges();
    expect(buttons[1].disabled).toBeTrue();
    component.adjustQuantity(7, 1);
    expect(component.quantityFor(7)).toBe(component.maximumQuantity);
  });

  it('does not repeat the endpoint success message inline after adding from a present card', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(7)] }));
    component.loadPresents();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.purchase-controls button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(cardService.addCard).toHaveBeenCalledWith({ presentId: 7, quantity: 1 });
    expect(component.addCardSuccessMessage()).toBe('');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('adds the chosen quantity from a catalogue card', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(7)] }));
    component.loadPresents();
    component.quantityFormFor(7).controls.quantity.setValue(4);
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.present-card') as HTMLElement;
    (card.querySelector('.purchase-controls button[type="submit"]') as HTMLButtonElement).click();

    expect(cardService.addCard).toHaveBeenCalledWith({ presentId: 7, quantity: 4 });
  });

  it('disables adding when the quantity is outside the allowed range', () => {
    isAuthenticated.set(true);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(7)] }));
    component.loadPresents();
    component.quantityFormFor(7).controls.quantity.setValue(101);
    component.quantityFormFor(7).controls.quantity.markAsTouched();
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.present-card') as HTMLElement;
    const form = card.querySelector('form.purchase-controls') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect((card.querySelector('.purchase-controls button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
    expect(card.querySelector('.purchase-controls .field-error')?.textContent).toContain(
      'Choose a quantity from 1 to 100.'
    );
  });

  it('disables the card actions while an add request is pending', () => {
    const pendingResponse = new Subject<string>();
    isAuthenticated.set(true);
    cardService.addCard.and.returnValue(pendingResponse);
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(1)] }));
    component.loadPresents();
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '.purchase-controls button[type="submit"]'
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-busy')).toBe('true');

    pendingResponse.next('Card added successfully.');
    pendingResponse.complete();
    fixture.detectChanges();

    expect(button.disabled).toBeFalse();
  });

  it('shows server add errors inline on the matching present card', () => {
    isAuthenticated.set(true);
    cardService.addCard.and.returnValue(
      throwError(() => new HttpErrorResponse({ error: 'This present is no longer available.' }))
    );
    presentService.getAllPresents.and.returnValue(of({ success: true, data: [createPresent(1)] }));
    component.loadPresents();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(
      '.purchase-controls button[type="submit"]'
    ) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.purchase-controls [role="alert"]')?.textContent)
      .toContain('This present is no longer available.');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });
});