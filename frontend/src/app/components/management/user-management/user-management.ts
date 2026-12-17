import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { managedUserModel } from '../../../models/managed-user';
import { presentModel } from '../../../models/present';
import { roleModel } from '../../../models/role';
import { RoleService } from '../../../services/roleService/role-service';
import { PrimeUiModule } from '../../../prime-ui.module';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import {
  ManagedUserCreate,
  ManagedUserUpdate,
  UserManagementService,
} from '../../../services/userManagementService/user-management-service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { hasApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { Search } from '../../search/search';
import { PresentService } from '../../../services/presentService/present-service';
import { DonorGiftsComponent } from '../shared/donor-gifts/donor-gifts';
import {
  EMAIL_MAX_LENGTH,
  EMAIL_PATTERN,
  INT32_MAX,
  PASSWORD_MAX_LENGTH,
  notBlank,
  PASSWORD_MIN_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PHONE_MAX_LENGTH,
  PHONE_MIN_LENGTH,
  PHONE_PATTERN,
  POSITIVE_ID_MIN,
  integerValidator,
  uniqueName,
} from '../../../validation/validators';
import { FormFieldError } from '../../form-field-error/form-field-error';
import { createManagementState } from '../shared/management-state';

interface ManagedUserFormValues extends Omit<ManagedUserCreate, 'roleId'> {
  roleId: number | null;
  isActive: boolean;
}

type ManagedUserFormControls = {
  [Key in keyof ManagedUserFormValues]: FormControl<ManagedUserFormValues[Key]>;
};

@Component({
  selector: 'app-user-management',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, CheckboxModule, SelectModule, TagModule, Search, FormFieldError, DonorGiftsComponent],
  templateUrl: './user-management.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserManagement implements OnInit {
  private readonly userService = inject(UserManagementService);
  private readonly roleService = inject(RoleService);
  private readonly presentService = inject(PresentService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly roleFilter = signal('');

  // The optional state predicate composes role selection with the shared search filter.
  private readonly state = createManagementState<managedUserModel>({
    matchesSearch: (user, query) =>
      [user.name, user.email, user.phone, user.roleName]
        .some((value) => value.toLocaleLowerCase().includes(query)),
    matchesAdditionalFilters: (user) => {
      const selectedRole = this.roleFilter();
      return !selectedRole || user.roleName.trim().toLocaleLowerCase() === selectedRole;
    },
  });

  readonly users = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly filteredUsers = this.state.filteredItems;
  readonly loading = this.state.loading;
  readonly saving = this.state.saving;
  readonly formOpen = this.state.formOpen;
  readonly editingId = this.state.editingId;
  readonly deleteConfirmationId = this.state.deleteConfirmationId;
  readonly loadError = this.state.loadError;
  readonly actionError = this.state.actionError;
  readonly actionSuccess = this.state.actionSuccess;
  readonly roles = signal<roleModel[]>([]);
  readonly roleFilterControl = this.formBuilder.control('');
  readonly roleOptions = computed(() =>
    this.roles().map((role) => ({ ...role, disabled: !role.isActive }))
  );
  readonly roleFilterOptions = computed(() => [
    { value: '', name: '' },
    ...this.roles().map((role) => ({
      value: role.name.trim().toLocaleLowerCase(),
      name: role.name,
    })),
  ]);
  readonly presents = signal<presentModel[]>([]);
  // Group the one catalog response once so each donor card can look up its own gifts.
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
  readonly presentsLoadError = signal('');

  readonly userForm: FormGroup<ManagedUserFormControls> = this.formBuilder.group({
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
      uniqueName(
        () => this.users().map((user) => user.email),
        () => this.users().find((user) => user.id === this.editingId())?.email,
      ),
    ]],
    password: ['', [
      Validators.required,
      Validators.minLength(PASSWORD_MIN_LENGTH),
      Validators.maxLength(PASSWORD_MAX_LENGTH),
      notBlank,
    ]],
    roleId: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(POSITIVE_ID_MIN),
        Validators.max(INT32_MAX),
        integerValidator,
      ],
    }),
    isActive: this.formBuilder.control<boolean>(true),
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
      pattern: 'validation.invalidFormat',
      notBlank: 'validation.notBlank',
    },
    email: {
      required: 'auth.emailRequired',
      email: 'auth.emailInvalid',
      pattern: 'auth.emailInvalid',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
      uniqueName: 'validation.uniqueName',
    },
    password: {
      required: 'auth.passwordRequired',
      minlength: 'auth.passwordMinLength',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
    roleId: {
      required: 'validation.required',
      min: 'validation.tooSmall',
      max: 'validation.tooLarge',
      integer: 'validation.integer',
    },
  };

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const selectedRole = params.get('role')?.trim().toLocaleLowerCase() ?? '';
      this.roleFilter.set(selectedRole);
      this.roleFilterControl.setValue(selectedRole, { emitEvent: false });
    });
    this.roleFilterControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((role) => this.setRoleFilter(role));
    this.loadUsers();
    this.loadRoles();
    this.loadPresents();
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  setRoleFilter(role: string | null): void {
    const selectedRole = role?.trim().toLocaleLowerCase() ?? '';
    this.roleFilter.set(selectedRole);
    this.roleFilterControl.setValue(selectedRole, { emitEvent: false });
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { role: selectedRole || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  getPresentsForDonor(donorId: number): presentModel[] {
    return this.presentsByDonor().get(donorId) ?? [];
  }

  openAddForm(): void {
    this.state.beginForm(null);
    this.userForm.enable({ emitEvent: false });
    this.userForm.reset(this.emptyForm(this.roles().find((role) => role.isActive)?.id ?? null));
  }

  openEditForm(user: managedUserModel): void {
    this.state.beginForm(user.id);
    this.userForm.reset({
      name: user.name,
      phone: user.phone,
      email: user.email,
      password: '',
      roleId: user.roleId,
      isActive: user.isActive,
    });
    this.userForm.controls.password.disable({ emitEvent: false });
  }

  closeForm(): void {
    if (!this.state.closeForm()) {
      return;
    }
    this.userForm.enable({ emitEvent: false });
  }

  saveUser(): void {
    this.userForm.markAllAsTouched();
    if (this.userForm.invalid || this.saving() || this.userForm.controls.roleId.value === null) {
      return;
    }

    const roleId = this.userForm.controls.roleId.value;
    this.saving.set(true);
    this.actionError.set('');
    const editingId = this.editingId();
    const request = editingId === null
      ? this.userService.createUser(this.createPayload(roleId))
      : this.userService.updateUser(editingId, this.updatePayload(roleId));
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
        this.loadUsers();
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

  deleteUser(id: number): void {
    if (this.saving() || this.deleteConfirmationId() !== id) {
      return;
    }
    this.saving.set(true);
    this.actionError.set('');
    this.userService.deleteUser(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError.set('management.deleteFailed');
          this.saving.set(false);
          return;
        }
        this.actionSuccess.set(hasApiResponseMessage(result) ? '' : 'management.deleteSuccess');
        this.deleteConfirmationId.set(null);
        this.saving.set(false);
        this.loadUsers();
      },
      error: () => {
        this.actionError.set('management.deleteFailed');
        this.saving.set(false);
      },
    });
  }

  private loadUsers(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.userService.getAllUsers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.users.set([]);
          this.loadError.set('management.loadFailed');
        } else {
          this.users.set(result.data ?? []);
        }
        this.userForm.controls.email.updateValueAndValidity({ emitEvent: false });
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('management.loadFailed');
        this.loading.set(false);
      },
    });
  }

  private loadRoles(): void {
    this.roleService.getAllRoles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError.set('management.rolesLoadFailed');
        } else {
          this.roles.set(result.data ?? []);
        }
      },
      error: () => {
        this.actionError.set('management.rolesLoadFailed');
      },
    });
  }

  // Include inactive gifts so each donor sees all gifts still linked to their account.
  private loadPresents(): void {
    this.presentsLoading.set(true);
    this.presentsLoadError.set('');
    this.presentService.getAllPresents({ onlyActive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (!result.success) {
            this.presents.set([]);
            this.presentsLoadError.set('management.donorPresentsLoadFailed');
          } else {
            this.presents.set(result.data ?? []);
          }
          this.presentsLoading.set(false);
        },
        error: () => {
          this.presents.set([]);
          this.presentsLoadError.set('management.donorPresentsLoadFailed');
          this.presentsLoading.set(false);
        },
      });
  }

  private createPayload(roleId: number): ManagedUserCreate {
    const { name, phone, email, password } = this.userForm.getRawValue();
    return { name, phone, email, password, roleId };
  }

  private updatePayload(roleId: number): ManagedUserUpdate {
    const { name, phone, email, isActive } = this.userForm.getRawValue();
    return { name, phone, email, roleId, isActive };
  }

  private emptyForm(roleId: number | null = null): ManagedUserFormValues {
    return { name: '', phone: '', email: '', password: '', roleId, isActive: true };
  }
}
