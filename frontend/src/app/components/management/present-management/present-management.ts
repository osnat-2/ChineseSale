import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { hasApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { PresentImageUrlPipe } from '../../../services/presentService/present-image-url.pipe';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { AppImageFallbackDirective } from '../../../shared/directives/app-image-fallback.directive';
import { FormFieldError } from '../../form-field-error/form-field-error';
import {
  DESCRIPTION_MAX_LENGTH,
  INT32_MAX,
  PRESENT_IMAGE_URL_MAX_LENGTH,
  PRESENT_IMAGE_URL_PATTERN,
  PRESENT_NAME_MAX_LENGTH,
  PRESENT_NAME_MIN_LENGTH,
  PRESENT_PRICE_MAX,
  PRESENT_PRICE_MIN,
  PRESENT_QUANTITY_MAX,
  PRESENT_QUANTITY_MIN,
  POSITIVE_ID_MIN,
  integerValidator,
  notBlank,
  uniqueName,
} from '../../../validation/validators';
import { createManagementState } from '../shared/management-state';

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
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedCurrencyPipe, PresentImageUrlPipe, AppImageFallbackDirective, ManagementDialogComponent, PrimeUiModule, SelectModule, TagModule, Search, FormFieldError],
  templateUrl: './present-management.html',
  styleUrl: './present-management.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresentManagement implements OnInit, OnDestroy {
  private readonly presentService = inject(PresentService);
  private readonly categoryService = inject(CategoryService);
  private readonly donorService = inject(DonorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly state = createManagementState<presentModel>({
    matchesSearch: (present, query) =>
      [present.name, present.description, present.categoryName ?? '']
        .some((value) => value.toLocaleLowerCase().includes(query)),
  });

  readonly presents = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly filteredPresents = this.state.filteredItems;
  readonly loadingPresents = this.state.loading;
  readonly saving = this.state.saving;
  readonly formOpen = this.state.formOpen;
  readonly editingPresentId = this.state.editingId;
  readonly deleteConfirmationId = this.state.deleteConfirmationId;
  readonly loadError = this.state.loadError;
  readonly actionError = this.state.actionError;
  readonly actionSuccess = this.state.actionSuccess;
  readonly donors = signal<donorModel[]>([]);
  readonly categories = signal<categoryModel[]>([]);
  readonly loadingReferences = signal(false);
  readonly referenceError = signal('');
  private readonly selectedImagePreviewUrl = signal('');

  readonly presentForm: FormGroup<PresentFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(PRESENT_NAME_MIN_LENGTH),
      Validators.maxLength(PRESENT_NAME_MAX_LENGTH),
      notBlank,
      uniqueName(
        () => this.presents().map((present) => present.name),
        () => this.presents().find((present) => present.id === this.editingPresentId())?.name,
      ),
    ]],
    description: ['', [
      Validators.required,
      Validators.maxLength(DESCRIPTION_MAX_LENGTH),
      notBlank,
    ]],
    donorId: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(POSITIVE_ID_MIN),
        Validators.max(INT32_MAX),
        integerValidator,
      ],
    }),
    categoryId: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(POSITIVE_ID_MIN),
        Validators.max(INT32_MAX),
        integerValidator,
      ],
    }),
    imageUrl: this.formBuilder.control('', [
      Validators.maxLength(PRESENT_IMAGE_URL_MAX_LENGTH),
      Validators.pattern(PRESENT_IMAGE_URL_PATTERN),
    ]),
    imageFile: new FormControl<File | null>(null, { validators: [Validators.required] }),
    quantity: new FormControl<number | null>(1, {
      validators: [
        Validators.required,
        Validators.min(PRESENT_QUANTITY_MIN),
        Validators.max(PRESENT_QUANTITY_MAX),
        integerValidator,
      ],
    }),
    price: new FormControl<number | null>(10, {
      validators: [
        Validators.required,
        Validators.min(PRESENT_PRICE_MIN),
        Validators.max(PRESENT_PRICE_MAX),
        integerValidator,
      ],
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
    donorId: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
    categoryId: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
    imageFile: { required: 'validation.required' },
    imageUrl: { maxlength: 'validation.tooLong', pattern: 'validation.invalidFormat' },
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

  // המרות אלה גורמות לתצוגת OnPush להתעדכן גם כאשר ערך של Reactive Form משתנה.
  private readonly selectedDonorId = toSignal(this.presentForm.controls.donorId.valueChanges, {
    initialValue: this.presentForm.controls.donorId.value,
  });
  private readonly selectedCategoryId = toSignal(this.presentForm.controls.categoryId.valueChanges, {
    initialValue: this.presentForm.controls.categoryId.value,
  });
  private readonly selectedQuantity = toSignal(this.presentForm.controls.quantity.valueChanges, {
    initialValue: this.presentForm.controls.quantity.value,
  });
  private readonly selectedPrice = toSignal(this.presentForm.controls.price.valueChanges, {
    initialValue: this.presentForm.controls.price.value,
  });
  readonly donorOptions = computed(() => {
    const selectedId = this.selectedDonorId();
    return this.donors().map((donor) => ({
      ...donor,
      disabled: !donor.isActive && donor.id !== selectedId,
    }));
  });
  readonly categoryOptions = computed(() => {
    const selectedId = this.selectedCategoryId();
    return this.categories().map((category) => ({
      ...category,
      disabled: !category.isActive && category.id !== selectedId,
    }));
  });
  readonly imageIsRequired = computed(() =>
    this.editingPresentId() === null || !this.isLocalImageUrl(this.presentForm.controls.imageUrl.value)
  );
  readonly imagePreviewUrl = computed(() =>
    this.selectedImagePreviewUrl() || this.presentForm.controls.imageUrl.value
  );
  readonly maximumPresentValue = INT32_MAX;

  clearSearch(): void {
    this.searchTerm.set('');
  }

  canAdjustPresentNumber(field: 'quantity' | 'price', adjustment: -1 | 1): boolean {
    const currentValue = field === 'quantity' ? this.selectedQuantity() : this.selectedPrice();
    const minimum = field === 'quantity' ? PRESENT_QUANTITY_MIN : PRESENT_PRICE_MIN;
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
    this.state.beginForm(null);
    this.presentForm.reset({
      ...this.emptyForm(),
      donorId: this.donors().find((donor) => donor.isActive)?.id ?? null,
      categoryId: this.categories().find((category) => category.isActive)?.id ?? null,
    });
    this.updateImageFileValidator();
  }

  openEditForm(present: presentModel): void {
    this.clearSelectedImage();
    this.state.beginForm(present.id);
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
  }

  closeForm(): void {
    if (!this.state.closeForm()) {
      return;
    }
    this.clearSelectedImage();
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.clearSelectedImage();
    this.actionError.set('');

    const file = input.files?.[0];
    if (!file) {
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.actionError.set('management.imageTooLarge');
      input.value = '';
      return;
    }

    if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.actionError.set('management.imageTypeInvalid');
      input.value = '';
      return;
    }

    this.presentForm.controls.imageFile.setValue(file);
    this.selectedImagePreviewUrl.set(URL.createObjectURL(file));
  }

  savePresent(): void {
    this.presentForm.markAllAsTouched();
    if (this.presentForm.invalid || this.saving()) {
      return;
    }

    const donorId = this.presentForm.controls.donorId.value;
    const categoryId = this.presentForm.controls.categoryId.value;
    if (donorId === null || categoryId === null) {
      this.actionError.set('management.referenceRequired');
      return;
    }
    if (this.presentForm.controls.quantity.value === null || this.presentForm.controls.price.value === null) {
      return;
    }
    const quantity = this.presentForm.controls.quantity.value;
    const price = this.presentForm.controls.price.value;

    this.saving.set(true);
    this.actionError.set('');
    this.actionSuccess.set('');

    const selectedImageFile = this.presentForm.controls.imageFile.value;
    if (selectedImageFile) {
      this.presentService.uploadPresentImage(selectedImageFile).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (response) => {
          const imageUrl = response.success ? response.data?.[0]?.imageUrl : null;
          if (!imageUrl) {
            this.actionError.set('management.imageUploadFailed');
            this.saving.set(false);
            return;
          }
          this.writePresent(imageUrl, donorId, categoryId, quantity, price);
        },
        error: () => {
          this.actionError.set('management.imageUploadFailed');
          this.saving.set(false);
        },
      });
      return;
    }

    this.writePresent(this.presentForm.controls.imageUrl.value, donorId, categoryId, quantity, price);
  }

  private writePresent(imageUrl: string, donorId: number, categoryId: number, quantity: number, price: number): void {
    const imageUrlControl = this.presentForm.controls.imageUrl;
    imageUrlControl.setValue(imageUrl);
    imageUrlControl.markAsTouched();
    if (!imageUrl.trim() || imageUrlControl.invalid) {
      this.actionError.set('management.invalidImageUrl');
      this.saving.set(false);
      return;
    }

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
    const editingPresentId = this.editingPresentId();
    const write = editingPresentId === null
      ? this.presentService.addPresent(request)
      : this.presentService.updatePresent(editingPresentId, request);

    write.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError.set('management.saveFailed');
          this.saving.set(false);
          return;
        }

        this.actionSuccess.set(hasApiResponseMessage(response) ? '' : 'management.saveSuccess');
        this.saving.set(false);
        this.state.closeForm();
        this.clearSelectedImage();
        this.loadPresents();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.saveFailed');
        this.saving.set(false);
      },
    });
  }

  requestDelete(presentId: number): void {
    this.state.requestDelete(presentId);
  }

  cancelDelete(): void {
    this.state.cancelDelete();
  }

  categoryName(present: presentModel): string {
    return present.categoryName?.trim() ?? '';
  }

  deletePresent(presentId: number): void {
    if (this.saving() || this.deleteConfirmationId() !== presentId) {
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    this.presentService.deletePresent(presentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError.set('management.deleteFailed');
          this.saving.set(false);
          return;
        }

        this.actionSuccess.set(hasApiResponseMessage(response) ? '' : 'management.deleteSuccess');
        this.deleteConfirmationId.set(null);
        this.saving.set(false);
        this.loadPresents();
      },
      error: () => {
        this.actionError.set('management.deleteFailed');
        this.saving.set(false);
      },
    });
  }

  loadPresents(): void {
    this.loadingPresents.set(true);
    this.loadError.set('');
    this.presentService.getAllPresents({ onlyActive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError.set(this.presents().length ? 'management.refreshFailed' : 'management.loadFailed');
        } else {
          this.presents.set(response.data ?? []);
        }
        this.presentForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loadingPresents.set(false);
      },
      error: () => {
        this.loadError.set(this.presents().length ? 'management.refreshFailed' : 'management.loadFailed');
        this.loadingPresents.set(false);
      },
    });
  }

  private loadFormReferences(): void {
    this.loadingReferences.set(true);
    this.referenceError.set('');
    let pending = 2;
    const finish = (): void => {
      pending -= 1;
      this.loadingReferences.set(pending > 0);
    };

    this.categoryService.getAllCategories(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (response.success) {
          this.categories.set(response.data ?? []);
        } else {
          this.referenceError.set('management.referencesFailed');
        }
        finish();
      },
      error: () => {
        this.referenceError.set('management.referencesFailed');
        finish();
      },
    });

    this.donorService.getAllDonors().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (response.success) {
          this.donors.set(response.data ?? []);
        } else {
          this.referenceError.set('management.referencesFailed');
        }
        finish();
      },
      error: () => {
        this.referenceError.set('management.referencesFailed');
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
    return new RegExp(PRESENT_IMAGE_URL_PATTERN).test(imageUrl);
  }

  private clearSelectedImage(): void {
    const previewUrl = this.selectedImagePreviewUrl();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    this.selectedImagePreviewUrl.set('');
    this.presentForm.controls.imageFile.setValue(null);
  }

  // An existing local image satisfies the image requirement; new or external-image presents need an upload.
  private updateImageFileValidator(): void {
    const control = this.presentForm.controls.imageFile;
    control.setValidators(this.imageIsRequired() ? [Validators.required] : []);
    control.updateValueAndValidity({ emitEvent: false });
  }
}
