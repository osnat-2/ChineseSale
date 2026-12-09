import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { donorModel } from '../../../models/donor';
import { presentModel } from '../../../models/present';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { LocalizedCurrencyPipe } from '../../../i18n/localized-currency.pipe';
import { CreateDonorRequest, DonorService, UpdateDonorRequest } from '../../../services/donorService/donor-service';
import { hasApiResponseMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { TagModule } from 'primeng/tag';
import { PresentService } from '../../../services/presentService/present-service';
import { PresentImageUrlPipe } from '../../../services/presentService/present-image-url.pipe';
import { Search } from '../../search/search';
import { PASSWORD_MIN_LENGTH, PHONE_MAX_LENGTH, PHONE_MIN_LENGTH, PHONE_PATTERN } from '../../../validation/validators';

@Component({
  selector: 'app-donor-management',
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    LocalizedCurrencyPipe,
    PresentImageUrlPipe,
    ManagementDialogComponent,
    PrimeUiModule,
    TagModule,
    Search,
  ],
  templateUrl: './donor-management.html',
  styleUrl: './donor-management.scss',
})
export class DonorManagement implements OnInit {
  readonly passwordMinLength = PASSWORD_MIN_LENGTH;
  readonly phoneMinLength = PHONE_MIN_LENGTH;
  readonly phoneMaxLength = PHONE_MAX_LENGTH;
  readonly phonePattern = PHONE_PATTERN;

  private readonly presentService = inject(PresentService);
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
  formValue: CreateDonorRequest = this.emptyForm();

  constructor(private readonly donorService: DonorService) {}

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
    this.formValue = this.emptyForm();
    this.resetActionMessages();
    this.formOpen = true;
  }

  openEditForm(donor: donorModel): void {
    this.editingDonorId = donor.id;
    this.formValue = {
      name: donor.name,
      phone: donor.phone,
      email: donor.email,
      password: '',
    };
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

  saveDonor(form: Pick<NgForm, 'invalid'>): void {
    if (form.invalid || this.saving) {
      return;
    }

    this.saving = true;
    this.actionError = '';
    this.actionSuccess = '';

    const write = this.editingDonorId === null
      ? this.donorService.addDonor(this.formValue)
      : this.donorService.updateDonor(this.editingDonorId, this.updatePayload());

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
        this.editingDonorId = null;
        this.loadDonors();
        this.actionSuccess = '';
      },
      error: () => {
        this.actionError = 'management.saveFailed';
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
    this.donorService.deleteDonor(donorId).subscribe({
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
    this.donorService.getAllDonors().subscribe({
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
    this.presentService.getAllPresents({ onlyActive: false }).subscribe({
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
    const { name, phone, email } = this.formValue;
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
