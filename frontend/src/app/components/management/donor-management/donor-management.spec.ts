import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { donorModel } from '../../../models/donor';
import { presentModel } from '../../../models/present';
import { DonorService } from '../../../services/donorService/donor-service';
import { PresentService } from '../../../services/presentService/present-service';
import { HttpService } from '../../../services/httpService/http-service';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { DonorManagement } from './donor-management';

describe('DonorManagement', () => {
  let component: DonorManagement;
  let fixture: ComponentFixture<DonorManagement>;
  let donorService: jasmine.SpyObj<DonorService>;
  let presentService: jasmine.SpyObj<PresentService>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    donorService = jasmine.createSpyObj<DonorService>(
      'DonorService',
      ['getAllDonors', 'addDonor', 'updateDonor', 'deleteDonor']
    );
    donorService.getAllDonors.and.returnValue(of({ success: true, message: null, data: [] }));
    presentService = jasmine.createSpyObj<PresentService>('PresentService', ['getAllPresents']);
    presentService.getAllPresents.and.returnValue(of({ success: true, message: null, data: [] }));

    await TestBed.configureTestingModule({
      imports: [DonorManagement],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: DonorService, useValue: donorService },
        { provide: PresentService, useValue: presentService },
        { provide: HttpService, useValue: { url: 'http://localhost:7142/api/' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DonorManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('links back to the management menu', () => {
    const link = fixture.nativeElement.querySelector('.management-back-link') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/admin');
    expect(link.textContent).toContain('Back to management menu');
  });

  it('shows the add action when the donor list is empty', () => {
    const button = fixture.nativeElement.querySelector('.management-header .primary-action') as HTMLButtonElement;

    expect(button).toBeTruthy();
    expect(button.textContent?.trim().length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.empty-state')).toBeTruthy();
  });

  it('shows update and delete actions for every donor', () => {
    component.donors = [makeDonor()];
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.management-card') as HTMLElement;
    expect(card.querySelectorAll('.card-actions button').length).toBe(2);
  });

  it('loads all presents once and groups them by donor', () => {
    const firstPresent = makePresent(12, 7);
    const secondPresent = makePresent(13, 9);

    expect(presentService.getAllPresents).toHaveBeenCalledOnceWith({ onlyActive: false });
    component.presents.set([firstPresent, secondPresent]);
    expect(component.getPresentsForDonor(7)).toEqual([firstPresent]);
    expect(component.getPresentsForDonor(9)).toEqual([secondPresent]);
  });

  it('shows an expandable gift list with a count and an empty state', () => {
    component.donors = [makeDonor()];
    component.presents.set([makePresent(12, 7)]);
    fixture.detectChanges();

    const details = fixture.nativeElement.querySelector('.donor-gifts') as HTMLDetailsElement;
    const summary = details.querySelector('summary') as HTMLElement;
    expect(summary.textContent).toContain('Gifts of this donor');
    expect(details.querySelector('.donor-gifts-count')?.textContent?.trim()).toBe('1');
    summary.click();
    expect(details.open).toBeTrue();
    expect(details.querySelectorAll('.donor-gift').length).toBe(1);
    const gift = details.querySelector('.donor-gift') as HTMLElement;
    expect(gift.querySelector('img')?.getAttribute('src')).toBe('assets/present-placeholder.svg');
    expect(gift.textContent).toContain('Present 12');
    expect(gift.textContent).toContain('Price');
    expect(gift.textContent).toContain('25');
    expect(gift.textContent).toContain('Number of winners');
    expect(gift.textContent).toContain('3');

    component.presents.set([]);
    fixture.detectChanges();
    expect(details.textContent).toContain('This donor has not donated any presents.');
  });

  it('surfaces a present loading failure', () => {
    fixture.destroy();
    presentService.getAllPresents.and.returnValue(of({ success: false, message: null, data: null }));
    fixture = TestBed.createComponent(DonorManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.presentsLoadError).toBe('management.donorPresentsLoadFailed');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load donor presents.');
  });

  it('filters donor cards by name, email, and phone and clears the search', () => {
    component.donors = [makeDonor(), {
      ...makeDonor(),
      id: 8,
      name: 'Second Donor',
      phone: '987654321',
      email: 'second@example.com',
    }];
    component.searchTerm = 'second@example.com';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Second Donor');

    component.clearSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(2);
  });

  it('opens add and update forms in a modal', () => {
    component.openAddForm();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();

    component.openEditForm(makeDonor());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#donor-form-title')?.textContent).toContain('Edit donor');
  });

  it('closes the form through the shared dialog dismiss event', () => {
    component.openAddForm();
    fixture.detectChanges();

    const dialog = fixture.debugElement.query(By.directive(ManagementDialogComponent))
      .componentInstance as ManagementDialogComponent;
    dialog.requestDismiss();
    fixture.detectChanges();

    expect(component.formOpen).toBe(false);
    expect(fixture.nativeElement.querySelector('[aria-labelledby="donor-form-title"]')).toBeNull();
  });

  it('creates a donor through the existing add endpoint and refreshes the list', () => {
    const input = {
      name: 'Donor Name',
      phone: '123456789',
      email: 'donor@example.com',
      password: 'passphrase',
    };
    component.openAddForm();
    component.donorForm.setValue(input);
    donorService.addDonor.and.returnValue(of({ success: true, message: null, data: null }));

    component.saveDonor();

    expect(donorService.addDonor).toHaveBeenCalledWith(input);
    expect(donorService.getAllDonors).toHaveBeenCalledTimes(2);
  });

  it('shows the server validation message in the donor form', () => {
    component.openAddForm();
    component.donorForm.setValue({
      name: 'Donor Name',
      phone: '123456789',
      email: 'donor@example.com',
      password: 'passphrase',
    });
    donorService.addDonor.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400,
      error: {
        title: 'Validation failed.',
        errors: { Phone: ['The Phone field is invalid.'] },
      },
    })));

    component.saveDonor();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.management-form [role="alert"]')?.textContent)
      .toContain('Phone: The Phone field is invalid.');
  });

  it('blocks invalid DTO values before posting', () => {
    component.openAddForm();
    component.donorForm.setValue({
      name: 'D',
      phone: '123',
      email: 'not-an-email',
      password: 'short',
    });

    component.saveDonor();

    expect(donorService.addDonor).not.toHaveBeenCalled();
  });

  it('requires confirmation before deleting a donor', () => {
    donorService.deleteDonor.and.returnValue(of({ success: true, message: null, data: null }));

    component.deleteDonor(7);
    expect(donorService.deleteDonor).not.toHaveBeenCalled();

    component.requestDelete(7);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#delete-donor-title')?.textContent).toContain('Delete donor');
    component.deleteDonor(7);
    expect(donorService.deleteDonor).toHaveBeenCalledWith(7);
  });
});

function makeDonor(): donorModel {
  const donor = new donorModel();
  donor.id = 7;
  donor.name = 'Donor Name';
  donor.phone = '123456789';
  donor.email = 'donor@example.com';
  donor.isActive = true;
  return donor;
}

function makePresent(id: number, donorId: number): presentModel {
  return {
    id,
    name: `Present ${id}`,
    donorId,
    categoryId: 1,
    quantity: 3,
    price: 25,
    description: 'Test present',
    imageUrl: '',
    isActive: false,
  };
}
