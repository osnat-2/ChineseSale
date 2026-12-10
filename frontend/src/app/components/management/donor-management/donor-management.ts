import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { donorModel } from '../../../models/donor';
import { presentModel } from '../../../models/present';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { LocalizedCurrencyPipe } from '../../../i18n/localized-currency.pipe';
import { CreateDonorRequest, DonorService, UpdateDonorRequest } from '../../../services/donorService/donor-service';
import { hasApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { TagModule } from 'primeng/tag';
import { PresentService } from '../../../services/presentService/present-service';
import { PresentImageUrlPipe } from '../../../services/presentService/present-image-url.pipe';
import { Search } from '../../search/search';
import {
  EMAIL_MAX_LENGTH,
  EMAIL_PATTERN,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PHONE_MAX_LENGTH,
  PHONE_MIN_LENGTH,
  PHONE_PATTERN,
  notBlank,
} from '../../../validation/validators';
import { FormFieldError } from '../../form-field-error/form-field-error';

type DonorFormControls = {
  [Key in keyof CreateDonorRequest]: FormControl<CreateDonorRequest[Key]>;
};

@Component({
  selector: 'app-donor-management',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    LocalizedCurrencyPipe,
    PresentImageUrlPipe,
    ManagementDialogComponent,
    PrimeUiModule,
    TagModule,
    Search,
    FormFieldError,
  ],
  templateUrl: './donor-management.html',
  styleUrl: './donor-management.scss',
})
export class DonorManagement implements OnInit {
  private readonly presentService = inject(PresentService);
  private readonly donorService = inject(DonorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  // The same typed controls serve create and update; the password is disabled and omitted for updates.
  readonly donorForm: FormGroup<DonorFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(PERSON_NAME_MIN_LENGTH),
      Validators.maxLength(PERSON_NAME_MAX_LENGTH),
      notBlank,
    ]],
    phone: ['', [
      Validators.required,
      Validators.minLength(PHONE_MIN_LENGTH),
      Validators.maxLength(PHONE_MAX_LENGTH),
      Validators.pattern(PHONE_PATTERN),
      notBlank,
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.pattern(EMAIL_PATTERN),
      Validators.maxLength(EMAIL_MAX_LENGTH),
      notBlank,
    ]],
    password: ['', [
      Validators.required,
      Validators.minLength(PASSWORD_MIN_LENGTH),
      Validators.maxLength(PASSWORD_MAX_LENGTH),
      notBlank,
    ]],
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'validation.required',
      minlength: 'validation.tooShort',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
    phone: {
      required: 'auth.phoneRequired',
      minlength: 'auth.phoneMin',
      maxlength: 'validation.tooLong',
      pattern: 'auth.phoneMin',
      notBlank: 'validation.notBlank',
    },
    email: {
      required: 'auth.emailRequired',
      email: 'auth.emailInvalid',
      pattern: 'auth.emailInvalid',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
    password: {
      required: 'auth.passwordRequired',
      minlength: 'auth.passwordMinLength',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
  };
  readonly presents = signal<presentModel[]>([]);
  readonly presentsByDonor = computed(() => {
    const grouped = new Map<number, presentModel[]>();
    for (const present of this.presents()) {
      const donorPresents = grouped.get(present.donorId) ?? [];
      donorPresents.push(present);
      grouped.set(present.donorId, donorPresents);
    }
    return grouped;
  });
  readonly presentsLoading = signal(true);
  presentsLoadError = '';
  donors: donorModel[] = [];
  searchTerm = '';
  loading = false;
  formOpen = false;
  saving = false;
  editingDonorId: number | null = null;
  deleteConfirmationId: number | null = null;
  loadError = '';
  actionError = '';
  actionSuccess = '';
  get filteredDonors(): donorModel[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    if (!query) return this.donors;
    return this.donors.filter((donor) =>
      [donor.name, donor.email, donor.phone]
        .some((value) => value.toLocaleLowerCase().includes(query))
    );
  }

  ngOnInit(): void {
    this.loadDonors();
    this.loadPresents();
  }

  getPresentsForDonor(donorId: number): presentModel[] {
    return this.presentsByDonor().get(donorId) ?? [];
  }

  imageFallback(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/present-placeholder.svg';
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  openAddForm(): void {
    this.editingDonorId = null;
    this.donorForm.enable({ emitEvent: false });
    this.donorForm.reset(this.emptyForm());
    this.resetActionMessages();
    this.formOpen = true;
  }

  openEditForm(donor: donorModel): void {
    this.editingDonorId = donor.id;
    this.donorForm.reset({
      name: donor.name,
      phone: donor.phone,
      email: donor.email,
      password: '',
    });
    this.donorForm.controls.password.disable({ emitEvent: false });
    this.resetActionMessages();
    this.formOpen = true;
  }

  closeForm(): void {
    if (this.saving) {
      return;
    }
    this.formOpen = false;
    this.editingDonorId = null;
  }

  saveDonor(): void {
    this.donorForm.markAllAsTouched();
    if (this.donorForm.invalid || this.saving) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.actionSuccess = '';

    const formValue = this.donorForm.getRawValue();
    const write = this.editingDonorId === null
      ? this.donorService.addDonor(formValue)
      : this.donorService.updateDonor(this.editingDonorId, this.updatePayload());

    write.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = 'management.saveFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.saveSuccess';
        this.saving = false;
        this.formOpen = false;
        this.editingDonorId = null;
        this.loadDonors();
        this.actionSuccess = '';
      },
      error: (error: unknown) => {
        this.actionError = readHttpErrorMessage(error) ?? 'management.saveFailed';
        this.saving = false;
      },
    });
  }

  requestDelete(donorId: number): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = donorId;
  }

  cancelDelete(): void {
    if (this.saving) {
      return;
    }
    this.deleteConfirmationId = null;
  }

  deleteDonor(donorId: number): void {
    if (this.saving || this.deleteConfirmationId !== donorId) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.donorService.deleteDonor(donorId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.actionError = 'management.deleteFailed';
          this.saving = false;
          return;
        }

        this.actionSuccess = hasApiResponseMessage(response) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadDonors();
      },
      error: () => {
        this.actionError = 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  loadDonors(): void {
    this.loading = true;
    this.loadError = '';
    this.donorService.getAllDonors().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (!response.success) {
          this.loadError = this.donors.length ? 'management.refreshFailed' : 'management.loadFailed';
        } else {
          this.donors = response.data ?? [];
        }
        this.loading = false;
      },
      error: () => {
        this.loadError = this.donors.length ? 'management.refreshFailed' : 'management.loadFailed';
        this.loading = false;
      },
    });
  }

  private loadPresents(): void {
    this.presentService.getAllPresents({ onlyActive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (response) => {
        if (!response.success) {
          this.presentsLoadError = 'management.donorPresentsLoadFailed';
          this.presents.set([]);
          this.presentsLoading.set(false);
          return;
        }

        this.presentsLoadError = '';
        this.presents.set(response.data ?? []);
        this.presentsLoading.set(false);
      },
      error: () => {
        this.presentsLoadError = 'management.donorPresentsLoadFailed';
        this.presents.set([]);
        this.presentsLoading.set(false);
      },
    });
  }

  private updatePayload(): UpdateDonorRequest {
    const { name, phone, email } = this.donorForm.getRawValue();
    return { name, phone, email };
  }

  private emptyForm(): CreateDonorRequest {
    return { name: '', phone: '', email: '', password: '' };
  }

  private resetActionMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
