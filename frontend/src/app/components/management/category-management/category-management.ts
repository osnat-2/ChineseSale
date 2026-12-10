import { Component, inject, OnInit } from '@angular/core';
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
import { hasApiResponseMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import { notBlank, uniqueName } from '../../../validation/validators';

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
})
export class CategoryManagement implements OnInit {
  private readonly formBuilder = inject(NonNullableFormBuilder);
  readonly categoryForm: FormGroup<CategoryFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(1),
      Validators.maxLength(100),
      notBlank,
      uniqueName(
        () => this.categories.map((category) => category.name),
        () => this.categories.find((category) => category.id === this.editingId)?.name,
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

  categories: categoryModel[] = [];
  searchTerm = '';
  loading = false;
  saving = false;
  formOpen = false;
  editingId: number | null = null;
  deleteConfirmationId: number | null = null;
  loadError = '';
  actionError = '';
  actionSuccess = '';
  private readonly categoryService = inject(CategoryService);

  get filteredCategories(): categoryModel[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return query
      ? this.categories.filter((category) => category.name.toLocaleLowerCase().includes(query))
      : this.categories;
  }

  ngOnInit(): void {
    this.loadCategories();
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  openAddForm(): void {
    this.editingId = null;
    this.categoryForm.reset(this.emptyForm());
    this.clearMessages();
    this.formOpen = true;
  }

  openEditForm(category: categoryModel): void {
    this.editingId = category.id;
    this.categoryForm.reset({ name: category.name, isActive: category.isActive });
    this.clearMessages();
    this.formOpen = true;
  }

  closeForm(): void {
    if (this.saving) {
      return;
    }
    this.formOpen = false;
    this.editingId = null;
  }

  saveCategory(): void {
    this.categoryForm.markAllAsTouched();
    if (this.categoryForm.invalid || this.saving) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    const formValue = this.categoryForm.getRawValue();
    const request = this.editingId === null
      ? this.categoryService.createCategory(formValue)
      : this.categoryService.updateCategory(this.editingId, formValue);

    request.subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError = 'management.saveFailed';
          this.saving = false;
          return;
        }
        this.actionSuccess = hasApiResponseMessage(result) ? '' : 'management.saveSuccess';
        this.saving = false;
        this.closeForm();
        this.loadCategories();
      },
      error: () => {
        this.actionError = 'management.saveFailed';
        this.saving = false;
      },
    });
  }

  requestDelete(id: number): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = id;
  }

  cancelDelete(): void {
    if (this.saving) {
      return;
    }
    this.deleteConfirmationId = null;
  }

  deleteCategory(id: number): void {
    if (this.saving || this.deleteConfirmationId !== id) {
      return;
    }
    this.saving = true;
    this.actionError = '';
    this.categoryService.deleteCategory(id).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError = 'management.deleteFailed';
          this.saving = false;
          return;
        }
        this.actionSuccess = hasApiResponseMessage(result) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadCategories();
      },
      error: () => {
        this.actionError = 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  private loadCategories(): void {
    this.loading = true;
    this.loadError = '';
    this.categoryService.getAllCategories(true).subscribe({
      next: (result) => {
        if (!result.success) {
          this.categories = [];
          this.loadError = 'management.loadFailed';
        } else {
          this.categories = result.data ?? [];
        }
        this.categoryForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loading = false;
      },
      error: () => {
        this.loadError = 'management.loadFailed';
        this.loading = false;
      },
    });
  }

  private clearMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }

  private emptyForm(): CategoryFormValues {
    return { name: '', isActive: true };
  }
}
