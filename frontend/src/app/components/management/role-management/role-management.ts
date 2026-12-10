import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { hasApiResponseMessage, readHttpErrorMessage } from '../../../models/api-message';
import { ManagementDialogComponent } from '../management-dialog/management-dialog';
import { PrimeUiModule } from '../../../prime-ui.module';
import { CheckboxModule } from 'primeng/checkbox';
import { TagModule } from 'primeng/tag';
import { Search } from '../../search/search';
import { FormFieldError } from '../../form-field-error/form-field-error';
import { notBlank, uniqueName } from '../../../validation/validators';
import { createManagementState } from '../shared/management-state';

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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleManagement {
  private readonly roleService = inject(RoleService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = createManagementState<roleModel>({
    matchesSearch: (role, query) =>
      [role.name, role.description].some((value) => value.toLocaleLowerCase().includes(query)),
  });

  readonly roles = this.state.items;
  readonly searchTerm = this.state.searchTerm;
  readonly filteredRoles = this.state.filteredItems;
  readonly loading = this.state.loading;
  readonly saving = this.state.saving;
  readonly formOpen = this.state.formOpen;
  readonly editingId = this.state.editingId;
  readonly deleteConfirmationId = this.state.deleteConfirmationId;
  readonly loadError = this.state.loadError;
  readonly actionError = this.state.actionError;
  readonly actionSuccess = this.state.actionSuccess;

  readonly roleForm: FormGroup<RoleFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      notBlank,
      uniqueName(
        () => this.roles().map((role) => role.name),
        () => this.roles().find((role) => role.id === this.editingId())?.name,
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

  ngOnInit(): void {
    this.loadRoles();
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  openAddForm(): void {
    this.state.beginForm(null);
    this.roleForm.reset(this.emptyForm());
  }

  openEditForm(role: roleModel): void {
    if (this.isBuiltIn(role)) {
      return;
    }
    this.state.beginForm(role.id);
    this.roleForm.reset({
      name: role.name,
      description: role.description,
      isActive: role.isActive,
    });
  }

  closeForm(): void {
    this.state.closeForm();
  }

  isBuiltIn(role: roleModel): boolean {
    return ['user', 'donor', 'admin'].includes(role.name.trim().toLowerCase());
  }

  saveRole(): void {
    this.roleForm.markAllAsTouched();
    if (this.roleForm.invalid || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.actionError.set('');
    const formValue = this.roleForm.getRawValue();
    const editingId = this.editingId();
    const request = editingId === null
      ? this.roleService.createRole(formValue)
      : this.roleService.updateRole(editingId, formValue);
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
        this.loadRoles();
      },
      error: (error: unknown) => {
        this.actionError.set(readHttpErrorMessage(error) ?? 'management.saveFailed');
        this.saving.set(false);
      },
    });
  }

  requestDelete(id: number): void {
    const role = this.roles().find((item) => item.id === id);
    if (!role || this.isBuiltIn(role)) {
      return;
    }
    this.state.requestDelete(id);
  }

  cancelDelete(): void {
    this.state.cancelDelete();
  }

  deleteRole(id: number): void {
    const role = this.roles().find((item) => item.id === id);
    if (this.saving() || this.deleteConfirmationId() !== id || !role || this.isBuiltIn(role)) {
      return;
    }
    this.saving.set(true);
    this.actionError.set('');
    this.roleService.deleteRole(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.actionError.set('management.deleteFailed');
          this.saving.set(false);
          return;
        }
        this.actionSuccess.set(hasApiResponseMessage(result) ? '' : 'management.deleteSuccess');
        this.deleteConfirmationId.set(null);
        this.saving.set(false);
        this.loadRoles();
      },
      error: () => {
        this.actionError.set('management.deleteFailed');
        this.saving.set(false);
      },
    });
  }

  private loadRoles(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.roleService.getAllRoles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (!result.success) {
          this.roles.set([]);
          this.loadError.set('management.loadFailed');
        } else {
          this.roles.set(result.data ?? []);
        }
        this.roleForm.controls.name.updateValueAndValidity({ emitEvent: false });
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('management.loadFailed');
        this.loading.set(false);
      },
    });
  }

  private emptyForm(): RoleFormValues {
    return { name: '', description: '', isActive: true };
  }
}
