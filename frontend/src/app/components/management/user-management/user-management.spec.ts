import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { managedUserModel } from '../../../models/managed-user';
import { presentModel } from '../../../models/present';
import { roleModel } from '../../../models/role';
import { RoleService } from '../../../services/roleService/role-service';
import { UserManagementService } from '../../../services/userManagementService/user-management-service';
import { PresentService } from '../../../services/presentService/present-service';
import { HttpService } from '../../../services/httpService/http-service';
import { provideNoopAnimationsForTest } from '../../../testing/animation-providers';
import { UserManagement } from './user-management';

describe('UserManagement', () => {
  let fixture: ComponentFixture<UserManagement>;
  let component: UserManagement;
  let userService: jasmine.SpyObj<UserManagementService>;
  let roleService: jasmine.SpyObj<RoleService>;
  let presentService: jasmine.SpyObj<PresentService>;
  let router: Router;
  let selectedRoleFromUrl: string | null;
  let queryParamMap: BehaviorSubject<{ get: (key: string) => string | null }>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    selectedRoleFromUrl = null;
    queryParamMap = new BehaviorSubject({
      get: (key: string) => (key === 'role' ? selectedRoleFromUrl : null),
    });
    userService = jasmine.createSpyObj<UserManagementService>(
      'UserManagementService',
      ['getAllUsers', 'createUser', 'updateUser', 'deleteUser']
    );
    roleService = jasmine.createSpyObj<RoleService>('RoleService', ['getAllRoles']);
    userService.getAllUsers.and.returnValue(of({ success: true, message: null, data: [] }));
    roleService.getAllRoles.and.returnValue(of({
      success: true,
      message: null,
      data: [makeRole(), makeRole(3, 'Donor'), makeRole(4, 'Admin')],
    }));
    presentService = jasmine.createSpyObj<PresentService>('PresentService', ['getAllPresents']);
    presentService.getAllPresents.and.returnValue(of({ success: true, message: null, data: [] }));
    await TestBed.configureTestingModule({
      imports: [UserManagement],
      providers: [
        provideNoopAnimationsForTest(),
        provideRouter([]),
        { provide: UserManagementService, useValue: userService },
        { provide: RoleService, useValue: roleService },
        { provide: PresentService, useValue: presentService },
        { provide: HttpService, useValue: { url: 'http://localhost:7142/api/' } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap,
            snapshot: {
              queryParamMap: {
                get: (key: string) => (key === 'role' ? selectedRoleFromUrl : null),
              },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserManagement);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('links back to the management menu', () => {
    const link = fixture.nativeElement.querySelector('.management-back-link') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/admin');
    expect(link.textContent).toContain('Back to management menu');
  });

  it('shows Add User for an empty list', () => {
    expect(fixture.nativeElement.querySelector('.management-header .primary-action')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.empty-state')).toBeTruthy();
  });

  it('renders the users HTTP error state under OnPush', () => {
    userService.getAllUsers.and.returnValue(throwError(() => new Error('offline')));

    component.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load records.');
  });

  it('filters users by name, contact details, or role and clears the search', () => {
    component.users.set([
      makeUser(),
      { ...makeUser(), id: 6, name: 'Another Member', email: 'other@example.com', roleName: 'Donor' },
    ]);
    component.searchTerm.set('DONOR');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Another Member');

    component.clearSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(2);
  });

  it('combines the role filter with search and reflects the selection in the URL', () => {
    component.users.set([
      makeUser(),
      { ...makeUser(), id: 6, name: 'Donor Member', email: 'donor@example.com', roleId: 3, roleName: 'Donor' },
      { ...makeUser(), id: 7, name: 'Second Donor', email: 'second-donor@example.com', roleId: 3, roleName: 'Donor' },
    ]);
    component.searchTerm.set('donor');
    component.setRoleFilter('Donor');
    fixture.detectChanges();

    expect(component.filteredUsers().map((user) => user.id)).toEqual([6, 7]);
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { role: 'donor' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }));
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Donor');
    expect(component.roleFilterOptions().map((option) => option.value)).toEqual([
      '',
      'user',
      'donor',
      'admin',
    ]);

    component.setRoleFilter('');
    component.searchTerm.set('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(3);
  });

  it('initializes the selected role from the URL query parameter', () => {
    component.users.set([
      makeUser(),
      { ...makeUser(), id: 6, name: 'Donor Member', roleId: 3, roleName: 'Donor' },
    ]);
    selectedRoleFromUrl = 'donor';
    queryParamMap.next({ get: (key) => (key === 'role' ? selectedRoleFromUrl : null) });
    fixture.detectChanges();

    expect(component.roleFilter()).toBe('donor');
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Donor Member');
  });

  it('shows expandable gifts only for donor users under OnPush', () => {
    component.users.set([
      makeUser(),
      { ...makeUser(), id: 6, name: 'Donor Member', roleId: 3, roleName: 'Donor' },
    ]);
    component.presents.set([makePresent(12, 6)]);
    fixture.detectChanges();

    expect(presentService.getAllPresents).toHaveBeenCalledOnceWith({ onlyActive: false });
    const donorCard = (Array.from(fixture.nativeElement.querySelectorAll('.management-card')) as HTMLElement[])
      .find((card) => card.textContent?.includes('Donor Member')) as HTMLElement;
    const gifts = donorCard.querySelector('.donor-gifts') as HTMLDetailsElement;
    expect(gifts.querySelector('.donor-gifts-count')?.textContent?.trim()).toBe('1');
    expect(gifts.querySelector('summary')?.textContent).toContain('Gifts of this donor');
    (gifts.querySelector('summary') as HTMLElement).click();
    fixture.detectChanges();
    expect(gifts.open).toBeTrue();
    const gift = gifts.querySelector('.donor-gift') as HTMLElement;
    expect(gift.querySelector('img')?.getAttribute('src')).toBe('assets/present-placeholder.svg');
    expect(gift.textContent).toContain('Present 12');
    expect(gift.textContent).toContain('Price');
    expect(gift.textContent).toContain('25');
    expect(gift.textContent).toContain('Number of winners');
    expect(gift.textContent).toContain('3');
    expect(fixture.nativeElement.querySelectorAll('.management-card .donor-gifts').length).toBe(1);

    component.presents.set([]);
    fixture.detectChanges();
    expect(gifts.textContent).toContain('This donor has not donated any presents.');
  });

  it('shows the donor gifts API error in the expanded row under OnPush', () => {
    fixture.destroy();
    presentService.getAllPresents.and.returnValue(of({
      success: false,
      message: null,
      data: null,
    }));
    fixture = TestBed.createComponent(UserManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.users.set([
      { ...makeUser(), id: 6, name: 'Donor Member', roleId: 3, roleName: 'Donor' },
    ]);
    fixture.detectChanges();

    const giftList = fixture.nativeElement.querySelector('.donor-gifts') as HTMLElement;
    expect(giftList.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load donor presents.');
  });

  it('opens create and update forms in a modal', () => {
    component.openAddForm();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();

    component.openEditForm(makeUser());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#user-form-title')?.textContent).toContain('Edit user');
    expect(fixture.nativeElement.querySelector('p-checkbox[formControlName="isActive"]')).toBeTruthy();
  });

  it('creates users with the selected role and refreshes the list', () => {
    component.userForm.setValue({
      name: 'New User',
      phone: '123456789',
      email: 'new@example.com',
      password: 'password',
      roleId: 2,
      isActive: true,
    });
    userService.createUser.and.returnValue(of({ success: true, message: null, data: [] }));
    component.saveUser();

    expect(userService.createUser).toHaveBeenCalledWith({
      name: 'New User',
      phone: '123456789',
      email: 'new@example.com',
      password: 'password',
      roleId: 2,
    });
    expect(userService.getAllUsers).toHaveBeenCalledTimes(2);
  });

  it('creates a donor through user management when the Donor role is selected', () => {
    component.openAddForm();
    component.userForm.setValue({
      name: 'New Donor',
      phone: '123456789',
      email: 'new-donor@example.com',
      password: 'password',
      roleId: 3,
      isActive: true,
    });
    userService.createUser.and.returnValue(of({ success: true, message: null, data: [] }));

    component.saveUser();

    expect(userService.createUser).toHaveBeenCalledWith({
      name: 'New Donor',
      phone: '123456789',
      email: 'new-donor@example.com',
      password: 'password',
      roleId: 3,
    });
    expect(userService.getAllUsers).toHaveBeenCalledTimes(2);
  });

  it('does not create a user when the typed form is invalid', () => {
    component.openAddForm();

    component.saveUser();

    expect(userService.createUser).not.toHaveBeenCalled();
    expect(component.userForm.controls.name.touched).toBeTrue();
  });

  it('rejects blank names and duplicate emails while allowing the current email in edit mode', () => {
    const existing = makeUser();
    component.users.set([existing]);
    component.openAddForm();
    component.userForm.controls.name.setValue('   ');
    component.userForm.controls.email.setValue('MEMBER@example.com');

    expect(component.userForm.controls.name.errors?.['notBlank']).toBeTrue();
    expect(component.userForm.controls.email.errors?.['uniqueName']).toBeTrue();

    component.openEditForm(existing);
    component.userForm.controls.email.setValue(' MEMBER@EXAMPLE.COM ');
    expect(component.userForm.controls.email.errors?.['uniqueName']).toBeUndefined();
  });

  it('requires explicit confirmation before deleting a user', () => {
    userService.deleteUser.and.returnValue(of({ success: true, message: null, data: null }));
    component.deleteUser(5);
    expect(userService.deleteUser).not.toHaveBeenCalled();
    component.requestDelete(5);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#delete-user-title')?.textContent).toContain('Delete user');
    component.deleteUser(5);
    expect(userService.deleteUser).toHaveBeenCalledWith(5);
  });
});

function makeRole(id = 2, name = 'User'): roleModel {
  return { id, name, description: `${name} role`, isActive: true, isDeleted: false };
}

function makeUser(): managedUserModel {
  return {
    id: 5,
    name: 'Member',
    phone: '123456789',
    email: 'member@example.com',
    roleId: 2,
    roleName: 'User',
    isActive: true,
  };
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
