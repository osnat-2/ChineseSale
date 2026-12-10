import { Component, inject, OnInit } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { managedUserModel } from '../../../models/managed-user';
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
import { hasApiResponseMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { Search } from '../../search/search';
import {
  notBlank,
  PASSWORD_MIN_LENGTH,
  PHONE_MAX_LENGTH,
  PHONE_MIN_LENGTH,
  PHONE_PATTERN,
  uniqueName,
} from '../../../validation/validators';
import { FormFieldError } from '../../form-field-error/form-field-error';

interface ManagedUserFormValues extends Omit<ManagedUserCreate, 'roleId'> {
  roleId: number | null;
  isActive: boolean;
}

type ManagedUserFormControls = {
  [Key in keyof ManagedUserFormValues]: FormControl<ManagedUserFormValues[Key]>;
};

@Component({
  selector: 'app-user-management',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, CheckboxModule, SelectModule, TagModule, Search, FormFieldError],
  templateUrl: './user-management.html',
})
export class UserManagement implements OnInit {
  private readonly userService = inject(UserManagementService);
  private readonly roleService = inject(RoleService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly userForm: FormGroup<ManagedUserFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(100),
      notBlank,
    ]],
    phone: ['', [
      Validators.required,
      Validators.minLength(PHONE_MIN_LENGTH),
      Validators.maxLength(PHONE_MAX_LENGTH),
      Validators.pattern(PHONE_PATTERN),
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.maxLength(100),
      uniqueName(
        () => this.users.map((user) => user.email),
        () => this.users.find((user) => user.id === this.editingId)?.email,
      ),
    ]],
    password: ['', [
      Validators.required,
      Validators.minLength(PASSWORD_MIN_LENGTH),
      Validators.maxLength(72),
    ]],
    roleId: new FormControl<number | null>(null, { validators: [Validators.required] }),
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
    },
    email: {
      required: 'auth.emailRequired',
      email: 'auth.emailInvalid',
      maxlength: 'validation.tooLong',
      uniqueName: 'validation.uniqueName',
    },
    password: {
      required: 'auth.passwordRequired',
      minlength: 'auth.passwordMinLength',
      maxlength: 'validation.tooLong',
    },
    roleId: {
      required: 'validation.required',
    },
  };

  users: managedUserModel[] = [];
  roles: roleModel[] = [];
  searchTerm = '';
  loading = false;
  saving = false;
  formOpen = false;
  editingId: number | null = null;
  deleteConfirmationId: number | null = null;
  loadError = '';
  actionError = '';
  actionSuccess = '';
  private roleOptionsSource: roleModel[] | null = null;
  private roleOptionsValue: Array<roleModel & { disabled: boolean }> = [];

  get roleOptions() {
    if (this.roleOptionsSource !== this.roles) {
      this.roleOptionsSource = this.roles;
      this.roleOptionsValue = this.roles.map((role) => ({ ...role, disabled: !role.isActive }));
    }

    return this.roleOptionsValue;
  }

  get filteredUsers(): managedUserModel[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return query
      ? this.users.filter((user) =>
        [user.name, user.email, user.phone, user.roleName]
          .some((value) => value.toLocaleLowerCase().includes(query))
      )
      : this.users;
  }

  ngOnInit(): void {
    this.loadUsers();
    this.loadRoles();
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  openAddForm(): void {
    this.editingId = null;
    this.userForm.enable({ emitEvent: false });
    this.userForm.reset(this.emptyForm(this.roles.find((role) => role.isActive)?.id ?? null));
    this.clearMessages();
    this.formOpen = true;
  }

  openEditForm(user: managedUserModel): void {
    this.editingId = user.id;
    this.userForm.reset({
      name: user.name,
      phone: user.phone,
      email: user.email,
      password: '',
      roleId: user.roleId,
      isActive: user.isActive,
    });
    this.userForm.controls.password.disable({ emitEvent: false });
    this.clearMessages();
    this.formOpen = true;
  }

  closeForm(): void {
    if (this.saving) {
      return;
    }
    this.formOpen = false;
    this.editingId = null;
    this.userForm.enable({ emitEvent: false });
  }

  saveUser(): void {
    this.userForm.markAllAsTouched();
    if (this.userForm.invalid || this.saving || this.userForm.controls.roleId.value === null) {
      return;
    }

    const roleId = this.userForm.controls.roleId.value;
    this.saving = true;
    this.actionError = '';
    const request = this.editingId === null
      ? this.userService.createUser(this.createPayload(roleId))
      : this.userService.updateUser(this.editingId, this.updatePayload(roleId));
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
        this.loadUsers();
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

  deleteUser(id: number): void {
    if (this.saving || this.deleteConfirmationId !== id) {
      return;
    }
    this.saving = true;
    this.actionError = '';
    this.userService.deleteUser(id).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError = 'management.deleteFailed';
          this.saving = false;
          return;
        }
        this.actionSuccess = hasApiResponseMessage(result) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadUsers();
      },
      error: () => {
        this.actionError = 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  private loadUsers(): void {
    this.loading = true;
    this.loadError = '';
    this.userService.getAllUsers().subscribe({
      next: (result) => {
        if (!result.success) {
          this.users = [];
          this.loadError = 'management.loadFailed';
        } else {
          this.users = result.data ?? [];
        }
        this.userForm.controls.email.updateValueAndValidity({ emitEvent: false });
        this.loading = false;
      },
      error: () => {
        this.loadError = 'management.loadFailed';
        this.loading = false;
      },
    });
  }

  private loadRoles(): void {
    this.roleService.getAllRoles().subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError = 'management.rolesLoadFailed';
        } else {
          this.roles = result.data ?? [];
        }
      },
      error: () => {
        this.actionError = 'management.rolesLoadFailed';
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

  private clearMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
