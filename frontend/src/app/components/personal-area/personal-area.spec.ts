import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { provideRouter } from '@angular/router';

import { PersonalArea } from './personal-area';
import { LanguageService } from '../../i18n/language.service';
import { AuthService } from '../../services/authService/auth-service';
import { CardService } from '../../services/cardService/card-service';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { PresentService } from '../../services/presentService/present-service';
import { UserService } from '../../services/userService/user-service';
import { HttpService } from '../../services/httpService/http-service';

function createToken(claims: Record<string, unknown>): string {
  const encode = (value: string) => btoa(String.fromCharCode(...new TextEncoder().encode(value)))
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode('{"alg":"none"}')}.${encode(JSON.stringify(claims))}.signature`;
}

describe('PersonalArea', () => {
  let component: PersonalArea;
  let fixture: ComponentFixture<PersonalArea>;
  const cardService = {
    getMyCards: jasmine.createSpy().and.returnValue(of({ success: true, data: [] })),
    addCard: jasmine.createSpy().and.returnValue(of('Card added successfully.')),
    removeCard: jasmine.createSpy().and.returnValue(of('Card removed successfully.'))
  };
  const lotteryService = {
    getOpenLottery: jasmine.createSpy().and.returnValue(of({ isOpen: true, lotteryId: 1, year: 2026 })),
  };
  const presentService = {
    getMyDonatedPresents: jasmine.createSpy().and.returnValue(of({ success: true, data: [] }))
  };
  const userService = {
    getMyProfile: jasmine.createSpy().and.returnValue(of({
      success: true,
      data: [{ name: 'Ada Example', email: 'ada@example.com', phone: '+1 555 0100' }]
    })),
    updateMyProfile: jasmine.createSpy().and.returnValue(of({
      success: true,
      data: [{ name: 'Ada Example', email: 'ada@example.com', phone: '+1 555 0100' }]
    }))
  };

  beforeEach(async () => {
    cardService.getMyCards.calls.reset();
    cardService.getMyCards.and.returnValue(of({ success: true, data: [] }));
    cardService.addCard.calls.reset();
    cardService.addCard.and.returnValue(of('Card added successfully.'));
    cardService.removeCard.calls.reset();
    cardService.removeCard.and.returnValue(of('Card removed successfully.'));
    lotteryService.getOpenLottery.calls.reset();
    lotteryService.getOpenLottery.and.returnValue(of({ isOpen: true, lotteryId: 1, year: 2026 }));
    presentService.getMyDonatedPresents.and.returnValue(of({ success: true, data: [] }));
    presentService.getMyDonatedPresents.calls.reset();
    userService.getMyProfile.calls.reset();
    userService.getMyProfile.and.returnValue(of({
      success: true,
      data: [{ name: 'Ada Example', email: 'ada@example.com', phone: '+1 555 0100' }]
    }));
    userService.updateMyProfile.calls.reset();
    userService.updateMyProfile.and.returnValue(of({
      success: true,
      data: [{ name: 'Ada Example', email: 'ada@example.com', phone: '+1 555 0100' }]
    }));
    await TestBed.configureTestingModule({
      imports: [PersonalArea],
      providers: [
        provideRouter([]),
        { provide: CardService, useValue: cardService },
        { provide: LotteryService, useValue: lotteryService },
        { provide: HttpService, useValue: { url: 'http://localhost:5000/api/' } },
        { provide: PresentService, useValue: presentService },
        { provide: UserService, useValue: userService }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(PersonalArea);
    component = fixture.componentInstance;
    TestBed.inject(AuthService).setToken(createToken({
      unique_name: 'Ada Example',
      email: 'ada@example.com',
      phone_number: '+1 555 0100',
      role: 'User',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    TestBed.inject(LanguageService).setLanguage('en');
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('does not save a profile with a whitespace-only name', () => {
    fixture.detectChanges();
    component.profileForm.controls.name.setValue('   ');

    component.saveProfile();

    expect(component.profileForm.controls.name.errors?.['notBlank']).toBeTrue();
    expect(userService.updateMyProfile).not.toHaveBeenCalled();
  });

  it('shows paid and unpaid cards grouped by present without identifiers', () => {
    const laptop = {
      id: 4,
      name: 'Laptop',
      description: 'A portable computer',
      categoryName: 'Electronics',
      imageUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
      price: 250,
      isActive: true
    };
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid
        ? [
              { id: 14, presentId: 4, present: laptop, unitPrice: 220, isPaid: true },
              { id: 15, presentId: 7, present: { ...laptop, id: 7, name: 'Gift basket', categoryName: 'Home goods' }, unitPrice: 250, isPaid: true }
          ]
        : [
              { id: 12, presentId: 4, present: laptop, unitPrice: 250, isPaid: false },
              { id: 13, presentId: 4, present: laptop, unitPrice: 250, isPaid: false }
          ]
    }));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    const paidRows = Array.from<Element>(fixture.nativeElement.querySelectorAll(
      'section[aria-labelledby="paid-cards-heading"] .personal-present-card'
    ))
      .map((row) => (row.textContent as string).trim());
    const unpaidRows = Array.from<Element>(fixture.nativeElement.querySelectorAll(
      'section[aria-labelledby="unpaid-cards-heading"] .personal-present-card'
    ))
      .map((row) => (row.textContent as string).trim());

    expect(text).toContain('Ada Example');
    expect(text).toContain('ada@example.com');
    expect(text).toContain('+1 555 0100');
    expect(text.match(/Ada Example/g)?.length).toBe(1);
    expect(text.match(/ada@example\.com/g)?.length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.personal-details > div').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('p-card').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('p-tag').length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll(
      'section[aria-labelledby="paid-cards-heading"] .personal-card-quantity'
    ).length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll(
      'section[aria-labelledby="unpaid-cards-heading"] .personal-card-quantity button'
    ).length).toBe(2);
    expect(paidRows.length).toBe(2);
    expect(paidRows[0]).toContain('Laptop');
    expect(paidRows[0]).toContain('Electronics');
    expect(paidRows[0]).toContain('Number of cards: 1');
    expect(paidRows[0]).toContain('A portable computer');
    expect((fixture.nativeElement.querySelector(
      'section[aria-labelledby="paid-cards-heading"] .personal-present-image img'
    ) as HTMLImageElement).src).toContain('data:image/gif');
    expect(fixture.nativeElement.querySelector(
      'section[aria-labelledby="paid-cards-heading"] .personal-present-price'
    )?.textContent).toContain('220');
    expect(paidRows[1]).toContain('Gift basket');
    expect(unpaidRows.length).toBe(1);
    expect(unpaidRows[0]).toContain('Laptop');
    expect(unpaidRows[0]).toContain('Electronics');
    expect(unpaidRows[0]).toContain('Unpaid');
    expect(fixture.nativeElement.querySelector(
      'section[aria-labelledby="unpaid-cards-heading"] .personal-card-quantity output'
    )?.textContent).toBe('2');
    expect(fixture.nativeElement.querySelector('.profile-avatar')?.textContent).toContain('AE');
    expect(text).not.toContain('Card #');
    expect(text).not.toContain('present #');
    expect(cardService.getMyCards).toHaveBeenCalledWith(true);
    expect(cardService.getMyCards).toHaveBeenCalledWith(false);
  });

  it('keeps inline card controls and checkout reachable from the personal area', () => {
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [{ id: 12, presentId: 4, present: { id: 4, name: 'Laptop' }, unitPrice: 250, isPaid: false }]
    }));
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('a[routerLink]')) as HTMLAnchorElement[];

    expect(fixture.nativeElement.querySelector('.personal-card-quantity button')).toBeTruthy();
    expect(links.some(link => link.getAttribute('routerLink') === '/card')).toBeFalse();
    expect(links.some(link => link.getAttribute('routerLink') === '/payment')).toBeTrue();
  });

  it('adds one unpaid card and refreshes the paid and unpaid summaries', () => {
    const present = {
      id: 4,
      name: 'Laptop',
      description: 'A portable computer',
      categoryName: 'Electronics',
      imageUrl: '',
      price: 250,
      isActive: true
    };
    const unpaidCards = [{ id: 12, presentId: 4, present, unitPrice: 250, isPaid: false }];
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [...unpaidCards]
    }));
    cardService.addCard.and.callFake(() => {
      unpaidCards.push({ id: 13, presentId: 4, present, unitPrice: 250, isPaid: false });
      return of('Card added successfully.');
    });

    fixture.detectChanges();

    const addButton = fixture.nativeElement.querySelector(
      '.personal-card-quantity button:last-child'
    ) as HTMLButtonElement;
    addButton.click();
    fixture.detectChanges();

    expect(cardService.addCard).toHaveBeenCalledWith({ presentId: 4, quantity: 1 });
    expect(cardService.getMyCards).toHaveBeenCalledTimes(4);
    expect(fixture.nativeElement.querySelector('.personal-card-quantity output')?.textContent).toBe('2');
  });

  it('disables adding cards when the open-lottery lookup says purchasing is closed', () => {
    const present = { id: 4, name: 'Laptop', isActive: true };
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [{ id: 12, presentId: 4, present, unitPrice: 250, isPaid: false }],
    }));
    lotteryService.getOpenLottery.and.returnValue(of({ isOpen: false, lotteryId: null, year: null }));
    fixture.detectChanges();
    component.loadOpenLottery();
    fixture.detectChanges();

    expect(component.canPurchase()).toBeFalse();
    expect((fixture.nativeElement.querySelector(
      '.personal-card-quantity button:last-child'
    ) as HTMLButtonElement).disabled).toBeTrue();
  });

  it('removes one unpaid card by its card id and refreshes the summary', () => {
    const present = {
      id: 4,
      name: 'Laptop',
      description: 'A portable computer',
      categoryName: 'Electronics',
      imageUrl: '',
      price: 250,
      isActive: true
    };
    const unpaidCards = [
      { id: 12, presentId: 4, present, unitPrice: 250, isPaid: false },
      { id: 13, presentId: 4, present, unitPrice: 250, isPaid: false }
    ];
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [...unpaidCards]
    }));
    cardService.removeCard.and.callFake((cardId: number) => {
      const index = unpaidCards.findIndex((card) => card.id === cardId);
      unpaidCards.splice(index, 1);
      return of('Card removed successfully.');
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(
      '.personal-card-quantity button:first-child'
    ) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(cardService.removeCard).toHaveBeenCalledWith(12);
    expect(cardService.getMyCards).toHaveBeenCalledTimes(4);
    expect(fixture.nativeElement.querySelector('.personal-card-quantity output')?.textContent).toBe('1');
  });

  it('disables unpaid-card controls while a mutation is pending', () => {
    const pendingResponse = new Subject<string>();
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [{
        id: 12,
        presentId: 4,
        present: { id: 4, name: 'Laptop', isActive: true },
        unitPrice: 250,
        isPaid: false
      }]
    }));
    cardService.addCard.and.returnValue(pendingResponse);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(
      '.personal-card-quantity button:last-child'
    ) as HTMLButtonElement).click();
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll(
      '.personal-card-quantity button'
    ) as NodeListOf<HTMLButtonElement>;

    expect(component.cardMutationInProgress()).toBeTrue();
    expect(Array.from(buttons).every((button) => button.disabled)).toBeTrue();
    expect(fixture.nativeElement.querySelector('.personal-card-quantity')?.getAttribute('aria-busy'))
      .toBe('true');

    pendingResponse.next('Card added successfully.');
    pendingResponse.complete();
    fixture.detectChanges();

    expect(component.cardMutationInProgress()).toBeFalse();
  });

  it('shows mutation errors and refreshes card state to reconcile the UI', () => {
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [] : [{
        id: 12,
        presentId: 4,
        present: { id: 4, name: 'Laptop', isActive: true },
        unitPrice: 250,
        isPaid: false
      }]
    }));
    cardService.addCard.and.returnValue(throwError(() => new Error('request failed')));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(
      '.personal-card-quantity button:last-child'
    ) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('The card could not be changed. Please refresh and try again.');
    expect(cardService.getMyCards).toHaveBeenCalledTimes(4);
  });

  it('shows an empty state when the user has no cards', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('You do not have any cards yet.');
  });

  it('shows donated presents, including inactive ones, to donor-role users only', () => {
    TestBed.inject(AuthService).setToken(createToken({
      unique_name: 'Dora Donor',
      role: 'Donor',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    presentService.getMyDonatedPresents.and.returnValue(of({
      success: true,
      data: [
        { id: 1, name: 'Handmade quilt', description: 'A warm quilt', categoryName: 'Home goods', quantity: 2, isActive: true },
        { id: 2, name: 'Vintage vase', description: '', quantity: 1, isActive: false }
      ]
    }));
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector(
      'section[aria-labelledby="personal-donated-presents-heading"]'
    ) as HTMLElement;

    expect(section.textContent).toContain('Handmade quilt');
    expect(section.textContent).toContain('Home goods');
    expect(section.textContent).toContain('Quantity donated: 2');
    expect(section.textContent).toContain('Vintage vase');
    expect(section.textContent).toContain('Inactive');
    expect(presentService.getMyDonatedPresents).toHaveBeenCalledTimes(1);

    fixture.destroy();
    fixture = TestBed.createComponent(PersonalArea);
    component = fixture.componentInstance;
    TestBed.inject(AuthService).setToken(createToken({
      unique_name: 'Una Donor',
      role: 'User',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(
      'section[aria-labelledby="personal-donated-presents-heading"]'
    )).toBeNull();
    expect(presentService.getMyDonatedPresents).toHaveBeenCalledTimes(1);
  });

  it('shows a retryable error when the donor presents request fails', () => {
    TestBed.inject(AuthService).setToken(createToken({
      role: 'Donor',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    presentService.getMyDonatedPresents.and.returnValue(throwError(() => new Error('request failed')));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load your donated presents.');
  });

  it('shows an empty message for the payment state with no cards', () => {
    cardService.getMyCards.and.callFake((paid: boolean) => of({
      success: true,
      data: paid ? [{ id: 4, presentId: 2, present: { id: 2, name: 'Book' }, unitPrice: 15, isPaid: true }] : []
    }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('You do not have any unpaid cards.');
    expect(fixture.nativeElement.textContent).toContain('Paid cards');
  });

  it('shows an error when the cards request fails', () => {
    cardService.getMyCards.and.returnValue(throwError(() => new Error('request failed')));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[role="alert"] button')?.textContent).toContain('Retry');
  });

  it('translates the profile load fallback when the API returns no message', () => {
    userService.getMyProfile.and.returnValue(throwError(() => new Error('request failed')));
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Unable to load your profile. Please try again.');
    expect(alert.textContent).not.toContain('personal.profileLoadFailed');
  });

  it('loads and saves profile changes through the profile API', () => {
    userService.updateMyProfile.and.returnValue(of({
      success: true,
      data: [{ name: 'Ada Lovelace', email: 'ada.lovelace@example.com', phone: '123456789' }]
    }));
    fixture.detectChanges();
    expect(userService.getMyProfile).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('ada@example.com');

    fixture.nativeElement.querySelector('button.edit-profile').click();
    fixture.detectChanges();
    const nameInput = fixture.nativeElement.querySelector('#profile-name') as HTMLInputElement;
    const emailInput = fixture.nativeElement.querySelector('#profile-email') as HTMLInputElement;
    const phoneInput = fixture.nativeElement.querySelector('#profile-phone') as HTMLInputElement;
    nameInput.value = 'Ada Lovelace';
    nameInput.dispatchEvent(new Event('input'));
    emailInput.value = 'ada.lovelace@example.com';
    emailInput.dispatchEvent(new Event('input'));
    phoneInput.value = '123456789';
    phoneInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement)
      .dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(userService.updateMyProfile).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada.lovelace@example.com',
      phone: '123456789'
    });
    expect(component.profile().name).toBe('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('Your profile was updated.');
  });

  it('keeps invalid profile submission enabled, shows all errors, and focuses the first invalid field', () => {
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.edit-profile').click();
    component.profileForm.setValue({ name: '', email: '', phone: '' });
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector(
      '.profile-edit-form button[type="submit"]',
    ) as HTMLButtonElement;
    const nameInput = fixture.nativeElement.querySelector('#profile-name') as HTMLInputElement;
    spyOn(nameInput, 'focus').and.callThrough();

    expect(submitButton.disabled).toBeFalse();
    submitButton.click();
    fixture.detectChanges();

    expect(nameInput.focus).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.profile-edit-form .field-error').length).toBe(3);
    expect(userService.updateMyProfile).not.toHaveBeenCalled();

    component.profileSaving.set(true);
    fixture.detectChanges();
    expect(submitButton.disabled).toBeTrue();
  });

  it('shows translated profile validation after a field is touched or dirty', () => {
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.edit-profile').click();
    component.profileForm.controls.phone.setValue('123');
    component.profileForm.controls.phone.markAsUntouched();
    component.profileForm.controls.phone.markAsPristine();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain(
      'Use 9–20 characters containing digits or hyphens, including at least one digit.'
    );

    const form = fixture.nativeElement.querySelector('form.profile-edit-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.profileForm.controls.phone.touched).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain(
      'Use 9–20 characters containing digits or hyphens, including at least one digit.'
    );
    expect(userService.updateMyProfile).not.toHaveBeenCalled();
  });

  it('shows the server error and keeps profile editing open when saving fails', () => {
    userService.updateMyProfile.and.returnValue(of({
      success: false,
      message: 'Email already exists.',
      data: null
    }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.edit-profile').click();
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    (fixture.nativeElement.querySelector('#profile-name') as HTMLInputElement).value = 'Ada Example';
    (fixture.nativeElement.querySelector('#profile-name') as HTMLInputElement)
      .dispatchEvent(new Event('input'));
    (fixture.nativeElement.querySelector('#profile-email') as HTMLInputElement).value = 'ada@example.com';
    (fixture.nativeElement.querySelector('#profile-email') as HTMLInputElement)
      .dispatchEvent(new Event('input'));
    (fixture.nativeElement.querySelector('#profile-phone') as HTMLInputElement).value = '123456789';
    (fixture.nativeElement.querySelector('#profile-phone') as HTMLInputElement)
      .dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Email already exists.');
    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
  });

  it('displays Hebrew identity values from JWT claims correctly', () => {
    userService.getMyProfile.and.returnValue(of({
      success: true,
      data: [{ name: 'נועה', email: 'noa@example.com', phone: '0501234567' }]
    }));
    TestBed.inject(AuthService).setToken(createToken({
      unique_name: 'נועה',
      email: 'noa@example.com',
      phone_number: '0501234567',
      role: 'User',
      exp: Math.floor(Date.now() / 1000) + 300
    }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('נועה');
  });
});
