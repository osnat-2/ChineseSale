import { Component, inject, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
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
import { PASSWORD_MIN_LENGTH, PHONE_MAX_LENGTH, PHONE_MIN_LENGTH, PHONE_PATTERN } from '../../../validation/validators';

interface ManagedUserForm extends Omit<ManagedUserCreate, 'roleId'> {
  roleId: number | null;
  isActive: boolean;
}

@Component({
  selector: 'app-user-management',
  imports: [FormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, CheckboxModule, SelectModule, TagModule, Search],
  templateUrl: './user-management.html',
  styleUrl: './user-management.scss',
})
export class UserManagement implements OnInit {
  private readonly userService = inject(UserManagementService);
  private readonly roleService = inject(RoleService);

  readonly passwordMinLength = PASSWORD_MIN_LENGTH;
  readonly phoneMinLength = PHONE_MIN_LENGTH;
  readonly phoneMaxLength = PHONE_MAX_LENGTH;
  readonly phonePattern = PHONE_PATTERN;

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
  formValue = this.emptyForm();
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
    this.formValue = {
      ...this.emptyForm(),
      roleId: this.roles.find((role) => role.isActive)?.id ?? null,
    };
    this.clearMessages();
    this.formOpen = true;
  }

  openEditForm(user: managedUserModel): void {
    this.editingId = user.id;
    this.formValue = {
      name: user.name,
      phone: user.phone,
      email: user.email,
      password: '',
      roleId: user.roleId,
      isActive: user.isActive,
    };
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

  saveUser(form: Pick<NgForm, 'invalid'>): void {
    if (form.invalid || this.saving || this.formValue.roleId === null) {
      return;
    }

    const roleId = this.formValue.roleId;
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
    const { name, phone, email, password } = this.formValue;
    return { name, phone, email, password, roleId };
  }

  private updatePayload(roleId: number): ManagedUserUpdate {
    const { name, phone, email, isActive } = this.formValue;
    return { name, phone, email, roleId, isActive };
  }

  private emptyForm(): ManagedUserForm {
    return { name: '', phone: '', email: '', password: '', roleId: null, isActive: true };
  }

  private clearMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
