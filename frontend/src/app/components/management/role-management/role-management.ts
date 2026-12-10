import { Component, inject } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { roleModel } from '../../../models/role';
import { RoleInput, RoleService } from '../../../services/roleService/role-service';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { hasApiResponseMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import { notBlank, uniqueName } from '../../../validation/validators';

interface RoleFormValues {
  name: RoleInput['name'];
  description: RoleInput['description'];
  isActive: RoleInput['isActive'];
}

type RoleFormControls = {
  [Key in keyof RoleFormValues]: FormControl<RoleFormValues[Key]>;
};

@Component({
  selector: 'app-role-management',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, ManagementDialogComponent, PrimeUiModule, CheckboxModule, TagModule, Search, FormFieldError],
  templateUrl: './role-management.html',
})
export class RoleManagement {
  private readonly roleService = inject(RoleService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly roleForm: FormGroup<RoleFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      notBlank,
      uniqueName(
        () => this.roles.map((role) => role.name),
        () => this.roles.find((role) => role.id === this.editingId)?.name,
      ),
    ]],
    description: ['', [Validators.required, notBlank]],
    isActive: this.formBuilder.control(true),
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'validation.required',
      notBlank: 'validation.notBlank',
      uniqueName: 'validation.uniqueName',
    },
    description: {
      required: 'validation.required',
      notBlank: 'validation.notBlank',
    },
  };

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
  get filteredRoles(): roleModel[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return query
      ? this.roles.filter((role) =>
        [role.name, role.description].some((value) => value.toLocaleLowerCase().includes(query))
      )
      : this.roles;
  }

  ngOnInit(): void {
    this.loadRoles();
  }

  clearSearch(): void {
    this.searchTerm = '';
  }

  openAddForm(): void {
    this.editingId = null;
    this.roleForm.reset(this.emptyForm());
    this.clearMessages();
    this.formOpen = true;
  }

  openEditForm(role: roleModel): void {
    if (this.isBuiltIn(role)) {
      return;
    }
    this.editingId = role.id;
    this.roleForm.reset({
      name: role.name,
      description: role.description,
      isActive: role.isActive,
    });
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

  isBuiltIn(role: roleModel): boolean {
    return ['user', 'donor', 'admin'].includes(role.name.trim().toLowerCase());
  }

  saveRole(): void {
    this.roleForm.markAllAsTouched();
    if (this.roleForm.invalid || this.saving) {
      return;
    }
    this.saving = true;
    this.actionError = '';
    const formValue = this.roleForm.getRawValue();
    const request = this.editingId === null
      ? this.roleService.createRole(formValue)
      : this.roleService.updateRole(this.editingId, formValue);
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
        this.loadRoles();
      },
      error: () => {
        this.actionError = 'management.saveFailed';
        this.saving = false;
      },
    });
  }

  requestDelete(id: number): void {
    const role = this.roles.find((item) => item.id === id);
    if (!role || this.isBuiltIn(role)) {
      return;
    }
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

  deleteRole(id: number): void {
    const role = this.roles.find((item) => item.id === id);
    if (this.saving || this.deleteConfirmationId !== id || !role || this.isBuiltIn(role)) {
      return;
    }
    this.saving = true;
    this.actionError = '';
    this.roleService.deleteRole(id).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError = 'management.deleteFailed';
          this.saving = false;
          return;
        }
        this.actionSuccess = hasApiResponseMessage(result) ? '' : 'management.deleteSuccess';
        this.deleteConfirmationId = null;
        this.saving = false;
        this.loadRoles();
      },
      error: () => {
        this.actionError = 'management.deleteFailed';
        this.saving = false;
      },
    });
  }

  private loadRoles(): void {
    this.loading = true;
    this.loadError = '';
    this.roleService.getAllRoles().subscribe({
      next: (result) => {
        if (!result.success) {
          this.roles = [];
          this.loadError = 'management.loadFailed';
        } else {
          this.roles = result.data ?? [];
        }
        this.roleForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loading = false;
      },
      error: () => {
        this.loadError = 'management.loadFailed';
        this.loading = false;
      },
    });
  }

  private emptyForm(): RoleFormValues {
    return { name: '', description: '', isActive: true };
  }

  private clearMessages(): void {
    this.actionError = '';
    this.actionSuccess = '';
    this.deleteConfirmationId = null;
  }
}
