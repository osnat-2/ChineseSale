import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { categoryModel } from '../../../models/category';
import { donorModel } from '../../../models/donor';
import { presentModel } from '../../../models/present';
import { CategoryService } from '../../../services/categoryService/category-service';
import { DonorService } from '../../../services/donorService/donor-service';
import { PresentInput, PresentService } from '../../../services/presentService/present-service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { LocalizedCurrencyPipe } from '../../../i18n/localized-currency.pipe';
import { hasApiResponseMessage } from '../../../models/api-message';
import { PresentImageUrlPipe } from '../../../services/presentService/present-image-url.pipe';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import { integerValidator, notBlank, uniqueName } from '../../../validation/validators';

interface PresentFormValues extends Omit<PresentInput, 'donorId' | 'categoryId' | 'quantity' | 'price'> {
  donorId: number | null;
  categoryId: number | null;
  quantity: number | null;
  price: number | null;
  imageFile: File | null;
}

type PresentFormControls = {
  [Key in keyof PresentFormValues]: FormControl<PresentFormValues[Key]>;
}

@Component({
  selector: 'app-present-management',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, PresentImageUrlPipe, ManagementDialogComponent, PrimeUiModule, SelectModule, TagModule, Search, FormFieldError],
  templateUrl: './present-management.html',
  styleUrl: './present-management.scss',
})
export class PresentManagement implements OnInit, OnDestroy {
  private readonly presentService = inject(PresentService);
  private readonly categoryService = inject(CategoryService);
  private readonly donorService = inject(DonorService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly presentForm: FormGroup<PresentFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(1),
      Validators.maxLength(100),
      notBlank,
      uniqueName(
        () => this.presents.map((present) => present.name),
        () => this.presents.find((present) => present.id === this.editingPresentId)?.name,
      ),
    ]],
    description: ['', [
      Validators.required,
      Validators.maxLength(2000),
      notBlank,
    ]],
    donorId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    categoryId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    imageUrl: this.formBuilder.control(''),
    imageFile: new FormControl<File | null>(null, { validators: [Validators.required] }),
    quantity: new FormControl<number | null>(1, {
      validators: [Validators.required, Validators.min(1), Validators.max(2147483647), integerValidator],
    }),
    price: new FormControl<number | null>(10, {
      validators: [Validators.required, Validators.min(0), Validators.max(2147483647), integerValidator],
    }),
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'validation.required',
      minlength: 'validation.tooShort',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
      uniqueName: 'validation.uniqueName',
    },
    description: {
      required: 'validation.required',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
    donorId: { required: 'validation.required' },
    categoryId: { required: 'validation.required' },
    imageFile: { required: 'validation.required' },
    quantity: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
    price: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
  };

  presents: presentModel[] = [];
  donors: donorModel[] = [];
  categories: categoryModel[] = [];
  searchTerm = '';
  loadingPresents = false;
  loadingReferences = false;
  formOpen = false;
  saving = false;
  editingPresentId: number | null = null;
  deleteConfirmationId: number | null = null;
  readonly maximumPresentValue = 2147483647;
  loadError = '';
  referenceError = '';
  actionError = '';
  actionSuccess = '';
  private selectedImagePreviewUrl = '';
  private donorOptionsSource: donorModel[] | null = null;
  private donorOptionsSelectedId: number | null = null;
  private donorOptionsValue: Array<donorModel & { disabled: boolean }> = [];
  private categoryOptionsSource: categoryModel[] | null = null;
  private categoryOptionsSelectedId: number | null = null;
  private categoryOptionsValue: Array<categoryModel & { disabled: boolean }> = [];

  get donorOptions() {
    const selectedId = this.presentForm.controls.donorId.value;
    if (this.donorOptionsSource !== this.donors || this.donorOptionsSelectedId !== selectedId) {
      this.donorOptionsSource = this.donors;
      this.donorOptionsSelectedId = selectedId;
      this.donorOptionsValue = this.donors.map((donor) => ({
        ...donor,
        disabled: !donor.isActive && donor.id !== selectedId,
      }));
    }

    return this.donorOptionsValue;
  }

  get categoryOptions() {
    const selectedId = this.presentForm.controls.categoryId.value;
    if (this.categoryOptionsSource !== this.categories || this.categoryOptionsSelectedId !== selectedId) {
      this.categoryOptionsSource = this.categories;
      this.categoryOptionsSelectedId = selectedId;
      this.categoryOptionsValue = this.categories.map((category) => ({
        ...category,
        disabled: !category.isActive && category.id !== selectedId,
      }));
    }

    return this.categoryOptionsValue;
  }

  get imageIsRequired(): boolean {
    return this.editingPresentId === null || !this.isLocalImageUrl(this.presentForm.controls.imageUrl.value);
  }

  get imagePreviewUrl(): string {
    return this.selectedImagePreviewUrl || this.presentForm.controls.imageUrl.value;
  }

  get selectedImageFile(): File | null {
    return this.presentForm.controls.imageFile.value;
  }

  get filteredPresents(): presentModel[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    if (!query) return this.presents;
    return this.presents.filter((present) =>
      [present.name, present.description, present.categoryName ?? '']
        .some((value) => value.toLocaleLowerCase().includes(query))
    );
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  canAdjustPresentNumber(field: 'quantity' | 'price', adjustment: -1 | 1): boolean {
    const currentValue = this.presentForm.controls[field].value;
    const minimum = field === 'quantity' ? 1 : 0;
    if (currentValue === null) {
      return false;
    }
    const nextValue = currentValue + adjustment;
    return Number.isInteger(currentValue) &&
      currentValue >= minimum &&
      nextValue >= minimum &&
      nextValue <= this.maximumPresentValue;
  }

  adjustPresentNumber(field: 'quantity' | 'price', adjustment: -1 | 1): void {
    if (this.canAdjustPresentNumber(field, adjustment)) {
      const currentValue = this.presentForm.controls[field].value;
      if (currentValue !== null) {
        this.presentForm.controls[field].setValue(currentValue + adjustment);
      }
    }
  }

  ngOnInit(): void {
    this.loadPresents();
    this.loadFormReferences();
  }

  ngOnDestroy(): void {
    this.clearSelectedImage();
  }

  openAddForm(): void {
    this.clearSelectedImage();
    this.editingPresentId = null;
    this.presentForm.reset({
      ...this.emptyForm(),
      donorId: this.donors.find((donor) => donor.isActive)?.id ?? null,
      categoryId: this.categories.find((category) => category.isActive)?.id ?? null,
    });
    this.updateImageFileValidator();
    this.resetActionMessages();
    this.formOpen = true;
  }

  openEditForm(present: presentModel): void {
    this.clearSelectedImage();
    this.editingPresentId = present.id;
    this.presentForm.reset({
      name: present.name,
      description: present.description,
      donorId: present.donorId,
      categoryId: present.categoryId,
      imageUrl: present.imageUrl,
      quantity: present.quantity,
      price: present.price,
    });
    this.updateImageFileValidator();
    this.resetActionMessages();
    this.formOpen = true;
  }

  closeForm(): void {
    if (this.saving) {
      return;
    }
    this.formOpen = false;
    this.editingPresentId = null;
    this.clearSelectedImage();
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.clearSelectedImage();
    this.actionError = '';

    const file = input.files?.[0];
    if (!file) {
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.actionError = 'management.imageTooLarge';
      input.value = '';
      return;
    }

    if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.actionError = 'management.imageTypeInvalid';
      input.value = '';
      return;
    }

    this.presentForm.controls.imageFile.setValue(file);
    this.selectedImagePreviewUrl = URL.createObjectURL(file);
  }

  savePresent(): void {
    this.presentForm.markAllAsTouched();
    if (this.presentForm.invalid || this.saving) {
      return;
    }

    const donorId = this.presentForm.controls.donorId.value;
    const categoryId = this.presentForm.controls.categoryId.value;
    if (donorId === null || categoryId === null) {
      this.actionError = 'management.referenceRequired';
      return;
    }
    if (this.presentForm.controls.quantity.value === null || this.presentForm.controls.price.value === null) {
      return;
    }
    const quantity = this.presentForm.controls.quantity.value;
    const price = this.presentForm.controls.price.value;

    this.saving = true;
    this.actionError = '';
    this.actionSuccess = '';

    if (this.selectedImageFile) {
      this.presentService.uploadPresentImage(this.selectedImageFile).subscribe({
        next: (response) => {
          const imageUrl = response.success ? response.data?.[0]?.imageUrl : null;
          if (!imageUrl) {
            this.actionError = 'management.imageUploadFailed';
            this.saving = false;
            return;
          }
          this.writePresent(imageUrl, donorId, categoryId, quantity, price);
        },
        error: () => {
          this.actionError = 'management.imageUploadFailed';
          this.saving = false;
        },
      });
      return;
    }

    this.writePresent(this.presentForm.controls.imageUrl.value, donorId, categoryId, quantity, price);
  }

  private writePresent(imageUrl: string, donorId: number, categoryId: number, quantity: number, price: number): void {
    const { name, description } = this.presentForm.getRawValue();
    const request: PresentInput = {
      name,
      description,
      donorId,
      categoryId,
      imageUrl,
      quantity,
      price,
    };
    const write = this.editingPresentId === null
      ? this.presentService.addPresent(request)
      : this.presentService.updatePresent(this.editingPresentId, request);

    write.subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = 'management.saveFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.saveSuccess';
        this.saving = false;
        this.formOpen = false;
        this.editingPresentId = null;
        this.clearSelectedImage();
        this.loadPresents();
      },
      error: () => {
        this.actionError = 'management.saveFailed';
        this.saving = false;
      },
    });
  }

  requestDelete(presentId: number): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = presentId;
  }

  cancelDelete(): void {
    if (this.saving) {
      return;
    }
    this.deleteConfirmationId = null;
  }

  categoryName(present: presentModel): string {
    return present.categoryName?.trim() ?? '';
  }

  deletePresent(presentId: number): void {
    if (this.saving || this.deleteConfirmationId !== presentId) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.presentService.deletePresent(presentId).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = 'management.deleteFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadPresents();
      },
      error: () => {
        this.actionError = 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  loadPresents(): void {
    this.loadingPresents = true;
    this.loadError = '';
    this.presentService.getAllPresents({ onlyActive: false }).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError = this.presents.length ? 'management.refreshFailed' : 'management.loadFailed';
        } else {
          this.presents = response.data ?? [];
        }
        this.presentForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loadingPresents = false;
      },
      error: () => {
        this.loadError = this.presents.length ? 'management.refreshFailed' : 'management.loadFailed';
        this.loadingPresents = false;
      },
    });
  }

  private loadFormReferences(): void {
    this.loadingReferences = true;
    this.referenceError = '';
    let pending = 2;
    const finish = (): void => {
      pending -= 1;
      this.loadingReferences = pending > 0;
    };

    this.categoryService.getAllCategories(true).subscribe({
      next: (response) => {
        if (response.success) {
          this.categories = response.data ?? [];
        } else {
          this.referenceError = 'management.referencesFailed';
        }
        finish();
      },
      error: () => {
        this.referenceError = 'management.referencesFailed';
        finish();
      },
    });

    this.donorService.getAllDonors().subscribe({
      next: (response) => {
        if (response.success) {
          this.donors = response.data ?? [];
        } else {
          this.referenceError = 'management.referencesFailed';
        }
        finish();
      },
      error: () => {
        this.referenceError = 'management.referencesFailed';
        finish();
      },
    });
  }

  retryFormReferences(): void {
    this.loadFormReferences();
  }

  private emptyForm(): PresentFormValues {
    return {
      name: '',
      description: '',
      donorId: null,
      categoryId: null,
      imageUrl: '',
      imageFile: null,
      quantity: 1,
      price: 10,
    };
  }

  private isLocalImageUrl(imageUrl: string): boolean {
    return /^\/uploads\/presents\/[0-9a-f]{32}\.(jpg|png|webp)$/.test(imageUrl);
  }

  private clearSelectedImage(): void {
    if (this.selectedImagePreviewUrl) {
      URL.revokeObjectURL(this.selectedImagePreviewUrl);
    }
    this.selectedImagePreviewUrl = '';
    this.presentForm.controls.imageFile.setValue(null);
  }

  // An existing local image satisfies the image requirement; new or external-image presents need an upload.
  private updateImageFileValidator(): void {
    const control = this.presentForm.controls.imageFile;
    control.setValidators(this.imageIsRequired ? [Validators.required] : []);
    control.updateValueAndValidity({ emitEvent: false });
  }

  private resetActionMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
