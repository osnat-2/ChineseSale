import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { categoryModel } from '../../../models/category';
import { CategoryService } from '../../../services/categoryService/category-service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { RouterLink } from '@angular/router';
import { hasApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  notBlank,
  uniqueName,
} from '../../../validation/validators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { createManagementState } from '../shared/management-state';

interface CategoryFormValues {
  name: string;
  isActive: boolean;
}

type CategoryFormControls = {
  [Key in keyof CategoryFormValues]: FormControl<CategoryFormValues[Key]>;
};

@Component({
  selector: 'app-category-management',
  imports: [RouterLink, ReactiveFormsModule, TranslatePipe, ManagementDialogComponent, PrimeUiModule, CheckboxModule, TagModule, Search, FormFieldError],
  templateUrl: './category-management.html',
  // OnPush בודק את התצוגה בעקבות אירועים ו-signals במקום בדיקה בכל מחזור שינוי.
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryManagement implements OnInit {
  private readonly categoryService = inject(CategoryService);
  // takeUntilDestroyed מפסיק את הבקשות הפעילות כשהמסך נהרס, ומונע מהן לשנות מצב שכבר אינו מוצג.
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = createManagementState<categoryModel>({
    matchesSearch: (category, query) => category.name.toLocaleLowerCase().includes(query),
  });

  readonly categories = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly filteredCategories = this.state.filteredItems;
  readonly loading = this.state.loading;
  readonly saving = this.state.saving;
  readonly formOpen = this.state.formOpen;
  readonly editingId = this.state.editingId;
  readonly deleteConfirmationId = this.state.deleteConfirmationId;
  readonly loadError = this.state.loadError;
  readonly actionError = this.state.actionError;
  readonly actionSuccess = this.state.actionSuccess;

  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly categoryForm: FormGroup<CategoryFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(CATEGORY_NAME_MIN_LENGTH),
      Validators.maxLength(CATEGORY_NAME_MAX_LENGTH),
      notBlank,
      uniqueName(
        () => this.categories().map((category) => category.name),
        () => this.categories().find((category) => category.id === this.editingId())?.name,
      ),
    ]],
    isActive: this.formBuilder.control(true),
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'validation.required',
      minlength: 'validation.tooShort',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
      uniqueName: 'validation.uniqueName',
    },
  };
  ngOnInit(): void {
    this.loadCategories();
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  openAddForm(): void {
    this.state.beginForm(null);
    this.categoryForm.reset(this.emptyForm());
  }

  openEditForm(category: categoryModel): void {
    this.state.beginForm(category.id);
    this.categoryForm.reset({ name: category.name, isActive: category.isActive });
  }

  closeForm(): void {
    this.state.closeForm();
  }

  saveCategory(): void {
    this.categoryForm.markAllAsTouched();
    if (this.categoryForm.invalid || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    const formValue = this.categoryForm.getRawValue();
    const editingId = this.editingId();
    const request = editingId === null
      ? this.categoryService.createCategory(formValue)
      : this.categoryService.updateCategory(editingId, formValue);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError.set('management.saveFailed');
          this.saving.set(false);
          return;
        }
        this.actionSuccess.set(hasApiResponseMessage(result) ? '' : 'management.saveSuccess');
        this.saving.set(false);
        this.closeForm();
        this.loadCategories();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.saveFailed');
        this.saving.set(false);
      },
    });
  }

  requestDelete(id: number): void {
    this.state.requestDelete(id);
  }

  cancelDelete(): void {
    this.state.cancelDelete();
  }

  deleteCategory(id: number): void {
    if (this.saving() || this.deleteConfirmationId() !== id) {
      return;
    }
    this.saving.set(true);
    this.actionError.set('');
    this.categoryService.deleteCategory(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError.set('management.deleteFailed');
          this.saving.set(false);
          return;
        }
        this.actionSuccess.set(hasApiResponseMessage(result) ? '' : 'management.deleteSuccess');
        this.deleteConfirmationId.set(null);
        this.saving.set(false);
        this.loadCategories();
      },
      error: () => {
        this.actionError.set('management.deleteFailed');
        this.saving.set(false);
      },
    });
  }

  private loadCategories(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.categoryService.getAllCategories(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.categories.set([]);
          this.loadError.set('management.loadFailed');
        } else {
          this.categories.set(result.data ?? []);
        }
        this.categoryForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('management.loadFailed');
        this.loading.set(false);
      },
    });
  }

  private emptyForm(): CategoryFormValues {
    return { name: '', isActive: true };
  }
}
