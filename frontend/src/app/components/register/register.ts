import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { UserService } from '../../services/userService/user-service';
import { userDtoModel } from '../../models/ModelsDto/userDto';
import { hasApiResponseMessage, readApiResponseMessage, readHttpErrorMessage } from '../../models/api-message';
import { PrimeUiModule } from '../../prime-ui.module';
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
} from '../../validation/validators';
import { focusFirstInvalidControl } from '../../validation/focus-first-invalid-control';
import { FormFieldError } from '../form-field-error/form-field-error';

interface RegisterFormValues {
  name: string;
  email: string;
  phone: string;
  password: string;
}

type RegisterFormControls = {
  [Key in keyof RegisterFormValues]: FormControl<RegisterFormValues[Key]>;
};

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, PrimeUiModule, FormFieldError],
  templateUrl: './register.html',
  styleUrl: '../auth.scss',
})
export class Register {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly registerForm: FormGroup<RegisterFormControls> = this.formBuilder.group({
    name: ['', [
      Validators.required,
      Validators.minLength(PERSON_NAME_MIN_LENGTH),
      Validators.maxLength(PERSON_NAME_MAX_LENGTH),
      notBlank,
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.pattern(EMAIL_PATTERN),
      Validators.maxLength(EMAIL_MAX_LENGTH),
      notBlank,
    ]],
    phone: ['', [
      Validators.required,
      Validators.minLength(PHONE_MIN_LENGTH),
      Validators.maxLength(PHONE_MAX_LENGTH),
      Validators.pattern(PHONE_PATTERN),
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
      required: 'auth.nameRequired',
      minlength: 'auth.nameMin',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
    email: {
      required: 'auth.emailRequired',
      email: 'auth.emailInvalid',
      pattern: 'auth.emailInvalid',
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
    password: {
      required: 'auth.passwordRequired',
      minlength: 'auth.passwordMinLength',
      maxlength: 'validation.tooLong',
      notBlank: 'validation.notBlank',
    },
  };
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly isSubmitting = signal(false);
  readonly passwordMinLength = PASSWORD_MIN_LENGTH;
  readonly phoneMinLength = PHONE_MIN_LENGTH;
  readonly phoneMaxLength = PHONE_MAX_LENGTH;
  readonly phonePattern = PHONE_PATTERN;

  readonly returnUrl = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('returnUrl'))),
    { initialValue: this.route.snapshot.queryParamMap.get('returnUrl') }
  );

  register(submitEvent?: Event): void {
    if (this.isSubmitting()) {
      return;
    }

    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      if (submitEvent) {
        focusFirstInvalidControl(this.registerForm, submitEvent);
      }
      this.errorMessage.set('auth.invalidForm');
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.isSubmitting.set(true);
    // Disable the form group in TypeScript while registration is pending.
    this.registerForm.disable({ emitEvent: false });

    const user: userDtoModel = this.registerForm.getRawValue();
    this.userService.register(user).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.isSubmitting.set(false);
        this.registerForm.enable({ emitEvent: false });
        if (response.success !== true) {
          this.errorMessage.set(
            this.getRegisterErrorMessage(readApiResponseMessage(response)?.message ?? null) ?? 'auth.registerFailed'
          );
          return;
        }
        this.successMessage.set(hasApiResponseMessage(response) ? '' : 'auth.registerSuccess');
        setTimeout(() => {
          void this.router.navigate(['/login'], {
            queryParams: this.returnUrl() ? { returnUrl: this.returnUrl() } : undefined,
          });
        }, 2000);
      },
      error: (error: unknown) => {
        this.isSubmitting.set(false);
        this.registerForm.enable({ emitEvent: false });
        this.errorMessage.set(
          this.getRegisterErrorMessage(readHttpErrorMessage(error)) ?? 'auth.registerTryAgain'
        );
      },
    });
  }
togglePasswordVisibility(): void {
    const passwordInput = this.registerForm.get('password');
    if (passwordInput) {

    }
  }

  private getRegisterErrorMessage(message: string | null): string | null {
    if (!message) {
      return null;
    }

    return /email.*already exists|already exists.*email/i.test(message)
      ? 'auth.emailAlreadyExists'
      : message;
  }
  clearForm(): void {
    this.registerForm.reset();
    this.errorMessage.set('');
    this.successMessage.set('');
  }
  ngOnInit(): void {
    this.clearForm();
  }
}