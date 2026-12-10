import { Component, inject } from '@angular/core';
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
import { PASSWORD_MIN_LENGTH, PHONE_MAX_LENGTH, PHONE_MIN_LENGTH, PHONE_PATTERN } from '../../validation/validators';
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
  userService: UserService = inject(UserService);
  router: Router = inject(Router);
  route: ActivatedRoute = inject(ActivatedRoute);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly registerForm: FormGroup<RegisterFormControls> = this.formBuilder.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [
      Validators.required,
      Validators.minLength(PHONE_MIN_LENGTH),
      Validators.maxLength(PHONE_MAX_LENGTH),
      Validators.pattern(PHONE_PATTERN),
    ]],
    password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN_LENGTH)]],
  });
  readonly fieldErrorMessages = {
    name: {
      required: 'auth.nameRequired',
      minlength: 'auth.nameMin',
    },
    email: {
      required: 'auth.emailRequired',
      email: 'auth.emailInvalid',
    },
    phone: {
      required: 'auth.phoneRequired',
      minlength: 'auth.phoneMin',
      maxlength: 'auth.phoneMin',
      pattern: 'auth.phoneMin',
    },
    password: {
      required: 'auth.passwordRequired',
      minlength: 'auth.passwordMinLength',
    },
  };
  errorMessage: string = '';
  successMessage: string = '';
  isSubmitting: boolean = false;
  readonly passwordMinLength = PASSWORD_MIN_LENGTH;
  readonly phoneMinLength = PHONE_MIN_LENGTH;
  readonly phoneMaxLength = PHONE_MAX_LENGTH;
  readonly phonePattern = PHONE_PATTERN;

  register(submitEvent?: Event): void {
    if (this.isSubmitting) {
      return;
    }

    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      if (submitEvent) {
        focusFirstInvalidControl(this.registerForm, submitEvent);
      }
      this.errorMessage = 'auth.invalidForm';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    this.isSubmitting = true;
    // Disable the form group in TypeScript while registration is pending.
    this.registerForm.disable({ emitEvent: false });

    const user: userDtoModel = this.registerForm.getRawValue();
    this.userService.register(user).subscribe({
      next: (response) => {
        this.isSubmitting = false;
        this.registerForm.enable({ emitEvent: false });
        if (response.success !== true) {
          this.errorMessage =
            this.getRegisterErrorMessage(readApiResponseMessage(response)?.message ?? null) ?? 'auth.registerFailed';
          return;
        }
        this.successMessage = hasApiResponseMessage(response) ? '' : 'auth.registerSuccess';
        setTimeout(() => {
          void this.router.navigate(['/login'], {
            queryParams: this.returnUrl ? { returnUrl: this.returnUrl } : undefined,
          });
        }, 2000);
      },
      error: (error: unknown) => {
        this.isSubmitting = false;
        this.registerForm.enable({ emitEvent: false });
        this.errorMessage =
          this.getRegisterErrorMessage(readHttpErrorMessage(error)) ?? 'auth.registerTryAgain';
      },
    });
  }
togglePasswordVisibility(): void {
    const passwordInput = this.registerForm.get('password');
    if (passwordInput) {

    }
  }

  get returnUrl(): string | null {
    return this.route.snapshot.queryParamMap.get('returnUrl');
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
    this.errorMessage = '';
    this.successMessage = '';
  }
  ngOnInit(): void {
    this.clearForm();
  }
}