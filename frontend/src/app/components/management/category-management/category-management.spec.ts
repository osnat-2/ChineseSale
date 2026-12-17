import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CategoryService } from '../../../services/categoryService/category-service';
import { provideNoopAnimationsForTest } from '../../../testing/animation-providers';
import { CategoryManagement } from './category-management';

describe('CategoryManagement', () => {
  let fixture: ComponentFixture<CategoryManagement>;
  let component: CategoryManagement;
  let categoryService: jasmine.SpyObj<CategoryService>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    categoryService = jasmine.createSpyObj<CategoryService>(
      'CategoryService',
      ['getAllCategories', 'createCategory', 'updateCategory', 'deleteCategory']
    );
    categoryService.getAllCategories.and.returnValue(of({ success: true, message: null, data: [] }));
    await TestBed.configureTestingModule({
      imports: [CategoryManagement],
      providers: [
        provideNoopAnimationsForTest(),
        provideRouter([]),
        { provide: CategoryService, useValue: categoryService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CategoryManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('links back to the management menu', () => {
    const link = fixture.nativeElement.querySelector('.management-back-link') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/admin');
    expect(link.textContent).toContain('Back to management menu');
  });

  it('shows Add Category for an empty list', () => {
    expect(fixture.nativeElement.querySelector('.management-header .primary-action')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.empty-state')).toBeTruthy();
  });

  it('renders the category HTTP error state under OnPush', () => {
    categoryService.getAllCategories.and.returnValue(throwError(() => new Error('offline')));

    component.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load records.');
  });

  it('filters categories by name and clears the search', () => {
    component.categories.set([
      { id: 1, name: 'Books', isActive: true },
      { id: 2, name: 'Home goods', isActive: true },
    ]);
    component.searchTerm.set('HOME');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Home goods');

    component.clearSearch();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.management-card').length).toBe(2);
  });

  it('opens create and update forms in a modal', () => {
    component.openAddForm();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();

    component.openEditForm({ id: 3, name: 'Books', isActive: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#category-form-title')?.textContent).toContain('Edit category');
  });

  it('closes the category form through the shared dialog', async () => {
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

  it('does not dismiss the category form while saving', () => {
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

  it('creates a category and refreshes the server list', () => {
    component.openAddForm();
    component.categoryForm.setValue({ name: 'Books', isActive: true });
    categoryService.createCategory.and.returnValue(of({ success: true, message: null, data: [] }));
    component.saveCategory();

    expect(categoryService.createCategory).toHaveBeenCalledWith({ name: 'Books', isActive: true });
    expect(categoryService.getAllCategories).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a server success message in the page status', () => {
    component.openAddForm();
    component.categoryForm.setValue({ name: 'Books', isActive: true });
    categoryService.createCategory.and.returnValue(of({
      success: true,
      message: 'Category created.',
      data: [],
    }));
    component.saveCategory();

    expect(component.actionSuccess()).toBe('');
  });

  it('does not create a category when the typed form is invalid', () => {
    component.openAddForm();

    component.saveCategory();

    expect(categoryService.createCategory).not.toHaveBeenCalled();
    expect(component.categoryForm.controls.name.touched).toBeTrue();
  });

  it('rejects blank and duplicate names but allows the current name in edit mode', () => {
    const existing = { id: 3, name: 'Books', isActive: true };
    component.categories.set([existing]);
    component.openAddForm();
    component.categoryForm.controls.name.setValue(' b o o k s ');

    expect(component.categoryForm.controls.name.errors?.['uniqueName']).toBeTrue();

    component.categoryForm.controls.name.setValue('   ');
    expect(component.categoryForm.controls.name.errors?.['notBlank']).toBeTrue();

    component.openEditForm(existing);
    expect(component.categoryForm.controls.name.errors?.['uniqueName']).toBeUndefined();
  });

  it('requires confirmation before deletion', () => {
    categoryService.deleteCategory.and.returnValue(of({ success: true, message: null, data: null }));
    component.deleteCategory(3);
    expect(categoryService.deleteCategory).not.toHaveBeenCalled();
    component.requestDelete(3);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"][aria-modal="true"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#delete-category-title')?.textContent).toContain('Delete category');
    component.deleteCategory(3);
    expect(categoryService.deleteCategory).toHaveBeenCalledWith(3);
  });
});
