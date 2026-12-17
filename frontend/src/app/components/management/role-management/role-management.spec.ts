import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { RoleService } from '../../../services/roleService/role-service';
import { roleModel } from '../../../models/role';
import { provideNoopAnimationsForTest } from '../../../testing/animation-providers';
import { RoleManagement } from './role-management';

describe('RoleManagement', () => {
  let fixture: ComponentFixture<RoleManagement>;
  let component: RoleManagement;
  let roleService: jasmine.SpyObj<RoleService>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    roleService = jasmine.createSpyObj<RoleService>(
      'RoleService',
      ['getAllRoles', 'createRole', 'updateRole', 'deleteRole']
    );
    roleService.getAllRoles.and.returnValue(of({ success: true, message: null, data: [] }));
    await TestBed.configureTestingModule({
      imports: [RoleManagement],
      providers: [
        provideNoopAnimationsForTest(),
        provideRouter([]),
        { provide: RoleService, useValue: roleService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RoleManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('links back to the management menu', () => {
    const link = fixture.nativeElement.querySelector('.management-back-link') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/admin');
    expect(link.textContent).toContain('Back to management menu');
  });

  it('shows Add Role for an empty list', () => {
    expect(fixture.nativeElement.querySelector('.management-header .primary-action')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.empty-state')).toBeTruthy();
  });

  it('renders the roles HTTP error state under OnPush', () => {
    roleService.getAllRoles.and.returnValue(throwError(() => new Error('offline')));

    component.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load records.');
  });

  it('filters roles by name or description and clears the search', () => {
    component.roles.set([
      { id: 1, name: 'Admin', description: 'Management access', isActive: true, isDeleted: false },
      { id: 2, name: 'Donor', description: 'Present contributor', isActive: true, isDeleted: false },
    ]);
    component.searchTerm.set('contributor');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Donor');

    component.clearSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(2);
  });

  it('opens the add form in a modal', () => {
    component.openAddForm();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();
  });

  it('opens the update form for custom roles in a modal', () => {
    const role = makeRole(9, 'Auditor');
    component.roles.set([role]);
    component.openEditForm(role);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#role-form-title')?.textContent).toContain('Edit role');
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();
  });

  it('closes the role form through the shared dialog', async () => {
    component.openAddForm();
    fixture.detectChanges();
    await fixture.whenRenderingDone();
    const closeButton = fixture.nativeElement.querySelector(
      'app-management-dialog .management-modal-close'
    ) as HTMLButtonElement;

    closeButton.click();
    await fixture.whenRenderingDone();
    fixture.detectChanges();

    expect(component.formOpen()).toBeFalse();
  });

  it('does not dismiss the role form while saving', () => {
    component.openAddForm();
    component.saving.set(true);
    fixture.detectChanges();
    const closeButton = fixture.nativeElement.querySelector(
      'app-management-dialog .management-modal-close'
    ) as HTMLButtonElement;

    expect(closeButton.disabled).toBeTrue();
    closeButton.click();
    fixture.detectChanges();

    expect(component.formOpen()).toBeTrue();
  });

  it('does not expose edit or delete controls for built-in roles', () => {
    component.roles.set([makeRole(1, 'Admin')]);
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('.management-card') as HTMLElement;
    expect(card.querySelector('.card-actions')).toBeNull();
    component.openEditForm(component.roles()[0]);
    expect(component.formOpen()).toBeFalse();
    component.requestDelete(component.roles()[0].id);
    component.deleteRole(component.roles()[0].id);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"]')).toBeNull();
    expect(roleService.deleteRole).not.toHaveBeenCalled();
  });

  it('requires confirmation in the shared dialog before deleting a custom role', () => {
    const role = makeRole(9, 'Auditor');
    component.roles.set([role]);
    roleService.deleteRole.and.returnValue(of({ success: true, message: null, data: null }));

    component.deleteRole(role.id);
    expect(roleService.deleteRole).not.toHaveBeenCalled();

    component.requestDelete(role.id);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#delete-role-title')?.textContent).toContain('Delete role');

    component.deleteRole(role.id);
    expect(roleService.deleteRole).toHaveBeenCalledWith(role.id);
  });

  it('creates custom roles and refreshes authoritative role data', () => {
    roleService.createRole.and.returnValue(of({ success: true, message: null, data: [] }));
    component.openAddForm();
    component.roleForm.setValue({ name: 'Auditor', description: 'Audit access', isActive: true });
    component.saveRole();
    expect(roleService.createRole).toHaveBeenCalledWith({
      name: 'Auditor',
      description: 'Audit access',
      isActive: true,
    });
    expect(roleService.getAllRoles).toHaveBeenCalledTimes(2);
  });

  it('does not create a role when the typed form is invalid', () => {
    component.openAddForm();

    component.saveRole();

    expect(roleService.createRole).not.toHaveBeenCalled();
    expect(component.roleForm.controls.name.touched).toBeTrue();
  });

  it('rejects blank fields and duplicate names but allows the current name in edit mode', () => {
    const existing = makeRole(9, 'Auditor');
    component.roles.set([existing]);
    component.openAddForm();
    component.roleForm.controls.name.setValue(' a u d i t o r ');
    component.roleForm.controls.description.setValue('   ');

    expect(component.roleForm.controls.name.errors?.['uniqueName']).toBeTrue();
    expect(component.roleForm.controls.description.errors?.['notBlank']).toBeTrue();

    component.openEditForm(existing);
    expect(component.roleForm.controls.name.errors?.['uniqueName']).toBeUndefined();
  });
});

function makeRole(id: number, name: string): roleModel {
  return { id, name, description: `${name} role`, isActive: true, isDeleted: false };
}
