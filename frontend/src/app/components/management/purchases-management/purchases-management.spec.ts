import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminCard, CardService } from '../../../services/cardService/card-service';
import { PresentService } from '../../../services/presentService/present-service';
import { LotteryService } from '../../../services/lotteryService/lottery-service';
import { UserManagementService } from '../../../services/userManagementService/user-management-service';
import { PurchasesManagement } from './purchases-management';

describe('PurchasesManagement', () => {
  let fixture: ComponentFixture<PurchasesManagement>;
  let cardService: jasmine.SpyObj<CardService>;
  let userService: jasmine.SpyObj<UserManagementService>;
  let presentService: jasmine.SpyObj<PresentService>;
  let lotteryService: jasmine.SpyObj<LotteryService>;

  const card = (values: Partial<AdminCard> = {}): AdminCard => ({
    id: 1,
    buyerId: 7,
    buyerName: 'Ada',
    presentId: 4,
    presentName: 'Books',
    lotteryId: 1,
    year: 2026,
    unitPrice: 25,
    isPaid: false,
    paidAt: null,
    createdAt: '2026-01-02T12:00:00Z',
    ...values,
  });

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    cardService = jasmine.createSpyObj<CardService>('CardService', [
      'getAllCardsForAdmin',
      'addCardsForAdmin',
      'updateCardPaymentForAdmin',
      'deleteCardForAdmin',
    ]);
    userService = jasmine.createSpyObj<UserManagementService>('UserManagementService', ['getAllUsers']);
    presentService = jasmine.createSpyObj<PresentService>('PresentService', ['getAllPresents']);
    lotteryService = jasmine.createSpyObj<LotteryService>('LotteryService', ['getOpenLottery']);
    cardService.getAllCardsForAdmin.and.returnValue(of({ success: true, message: null, data: [] }));
    cardService.addCardsForAdmin.and.returnValue(of({ success: true, message: null, data: null }));
    cardService.updateCardPaymentForAdmin.and.returnValue(of({ success: true, message: null, data: null }));
    cardService.deleteCardForAdmin.and.returnValue(of({ success: true, message: null, data: null }));
    userService.getAllUsers.and.returnValue(of({ success: true, message: null, data: [] }));
    presentService.getAllPresents.and.returnValue(of({ success: true, message: null, data: [] }));
    lotteryService.getOpenLottery.and.returnValue(of({ isOpen: true, lotteryId: 1, year: 2026 }));

    await TestBed.configureTestingModule({
      imports: [PurchasesManagement],
      providers: [
        provideRouter([]),
        { provide: CardService, useValue: cardService },
        { provide: UserManagementService, useValue: userService },
        { provide: PresentService, useValue: presentService },
        { provide: LotteryService, useValue: lotteryService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PurchasesManagement);
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('loads real card data and keeps the separate empty states when the API returns no records', () => {
    const link = fixture.nativeElement.querySelector('.management-back-link') as HTMLAnchorElement;
    const content = fixture.nativeElement.textContent as string;

    expect(cardService.getAllCardsForAdmin).toHaveBeenCalledTimes(1);
    expect(link.getAttribute('href')).toBe('/admin');
    expect(content).toContain('No card records are available yet.');
    expect(content).toContain('No purchase records are available yet.');
  });

  it('renders the card-list HTTP error under OnPush', () => {
    cardService.getAllCardsForAdmin.and.returnValue(throwError(() => new Error('offline')));

    fixture.componentInstance.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
  });

  it('renders cards and computes per-buyer ticket, total, and mixed payment summaries', () => {
    const component = fixture.componentInstance;
    component.cards.set([
      card({ id: 1, isPaid: true }),
      card({ id: 2, presentName: 'Tea', unitPrice: 10, isPaid: false }),
      card({ id: 3, buyerId: 8, buyerName: 'Lin', isPaid: false }),
    ]);
    fixture.detectChanges();

    expect(component.purchaseSummaries()).toEqual([
      { buyerId: 7, buyerName: 'Ada', tickets: 2, total: 35, statusKey: 'management.mixed' },
      { buyerId: 8, buyerName: 'Lin', tickets: 1, total: 25, statusKey: 'management.unpaid' },
    ]);
    expect(fixture.nativeElement.querySelectorAll('p-table').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Ada');
    expect(fixture.nativeElement.textContent).toContain('Books');
    expect(fixture.nativeElement.textContent).toContain('Mark paid');
  });

  it('loads active buyers and presents, then creates the selected purchase', () => {
    userService.getAllUsers.and.returnValue(of({
      success: true,
      message: null,
      data: [
        { id: 7, name: 'Ada', phone: '123', email: 'ada@example.test', roleId: 1, roleName: 'User', isActive: true },
        { id: 8, name: 'Inactive', phone: '123', email: 'inactive@example.test', roleId: 1, roleName: 'User', isActive: false },
      ],
    }));
    presentService.getAllPresents.and.returnValue(of({
      success: true,
      message: null,
      data: [{
        id: 4,
        name: 'Books',
        donorId: 1,
        categoryId: 1,
        quantity: 1,
        price: 25,
        description: '',
        imageUrl: '',
        isActive: true,
      }],
    }));
    const component = fixture.componentInstance;
    component.openAddForm();
    component.purchaseForm.setValue({ userId: 7, presentId: 4, quantity: 2 });
    component.addPurchase();

    expect(component.users().map((user) => user.name)).toEqual(['Ada']);
    expect(userService.getAllUsers).toHaveBeenCalled();
    expect(presentService.getAllPresents).toHaveBeenCalledWith({ onlyActive: true });
    expect(cardService.addCardsForAdmin).toHaveBeenCalledWith({ userId: 7, presentId: 4, quantity: 2 });
  });

  it('prevents admin purchase creation when there is no open lottery', () => {
    lotteryService.getOpenLottery.and.returnValue(of({ isOpen: false, lotteryId: null, year: null }));
    const component = fixture.componentInstance;
    component.openAddForm();
    component.purchaseForm.setValue({ userId: 7, presentId: 4, quantity: 1 });
    component.addPurchase();

    expect(component.canPurchase()).toBeFalse();
    expect(cardService.addCardsForAdmin).not.toHaveBeenCalled();
  });

  it('does not create a purchase when the typed form is invalid', () => {
    const component = fixture.componentInstance;
    component.openAddForm();

    component.addPurchase();

    expect(cardService.addCardsForAdmin).not.toHaveBeenCalled();
    expect(component.purchaseForm.controls.userId.touched).toBeTrue();
  });

  it('updates payment state and reloads the authoritative card list', () => {
    cardService.getAllCardsForAdmin.and.returnValues(
      of({ success: true, message: null, data: [card()] }),
      of({ success: true, message: null, data: [card({ isPaid: true })] }),
    );
    cardService.getAllCardsForAdmin.calls.reset();
    fixture.destroy();
    fixture = TestBed.createComponent(PurchasesManagement);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.updatePayment(component.cards()[0]);

    expect(cardService.updateCardPaymentForAdmin).toHaveBeenCalledWith(1, true);
    expect(cardService.getAllCardsForAdmin).toHaveBeenCalledTimes(2);
    expect(component.cards()[0].isPaid).toBeTrue();
  });

  it('keeps delete behind confirmation and shows the winner-reference error', () => {
    const message = 'Cannot delete this card because a Winner references it.';
    cardService.deleteCardForAdmin.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { success: false, message, data: null },
    })));
    const component = fixture.componentInstance;

    component.deleteCard(1);
    expect(cardService.deleteCardForAdmin).not.toHaveBeenCalled();

    component.requestDelete(1);
    component.deleteCard(1);

    expect(cardService.deleteCardForAdmin).toHaveBeenCalledWith(1);
    expect(component.actionError()).toBe(message);
    expect(component.deleteConfirmationId()).toBe(1);
  });
});
