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
import { AuthService } from '../../services/authService/auth-service';
import { PrimeUiModule } from '../../prime-ui.module';
import { HttpErrorResponse } from '@angular/common/http';
import {
  EMAIL_PATTERN,
  LOGIN_PASSWORD_MAX_LENGTH,
  notBlank,
} from '../../validation/validators';
import { focusFirstInvalidControl } from '../../validation/focus-first-invalid-control';
import { FormFieldError } from '../form-field-error/form-field-error';
import { readHttpErrorMessage } from '../../models/api-message';

interface LoginFormValues {
  email: string;
  password: string;
}

// Map each value type to a matching FormControl so the form stays statically typed.
type LoginFormControls = {
  [Key in keyof LoginFormValues]: FormControl<LoginFormValues[Key]>;
};

@Component({
  selector: 'app-login',
  imports: [RouterLink, ReactiveFormsModule, TranslatePipe, PrimeUiModule, FormFieldError],
  templateUrl: './login.html',
  styleUrl: '../auth.scss',
})
export class Login {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly authService = inject(AuthService);

  readonly loginForm: FormGroup<LoginFormControls> = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email, Validators.pattern(EMAIL_PATTERN), notBlank]],
    password: ['', [Validators.required, Validators.maxLength(LOGIN_PASSWORD_MAX_LENGTH), notBlank]],
  });
  readonly emailErrorMessages = {
    required: 'auth.emailRequired',
    email: 'auth.emailInvalid',
    pattern: 'auth.emailInvalid',
    notBlank: 'validation.notBlank',
  };
  readonly passwordErrorMessages = {
    required: 'auth.passwordRequired',
    maxlength: 'validation.tooLong',
    notBlank: 'validation.notBlank',
  };
  readonly errorMessage = signal('');
  readonly errorMessageParams = signal<Record<string, string | number>>({});
  readonly isLoading = signal(false);
  readonly returnUrl = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('returnUrl'))),
    { initialValue: this.route.snapshot.queryParamMap.get('returnUrl') }
  );

  login(submitEvent?: Event): void {
    if (this.isLoading()) {
      return;
    }

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      if (submitEvent) {
        focusFirstInvalidControl(this.loginForm, submitEvent);
      }
      this.errorMessage.set('auth.invalidForm');
      return;
    }

    this.errorMessage.set('');
    this.errorMessageParams.set({});
    this.isLoading.set(true);
    // Disable the group in TypeScript while the request is pending instead of binding disabled in the template.
    this.loginForm.disable({ emitEvent: false });

    const { email, password } = this.loginForm.getRawValue();
    this.userService.login({ email, password }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.isLoading.set(false);
        this.loginForm.enable({ emitEvent: false });
        if (response.success !== true || typeof response.message !== 'string') {
          this.authService.clearToken();
          this.errorMessage.set('auth.loginFailed');
          return;
        }
        this.authService.setToken(response.message);
        if (!this.authService.isAuthenticated()) {
          this.authService.clearToken();
          this.errorMessage.set('auth.invalidToken');
          return;
        }
        const defaultUrl = this.getDefaultUrl();
        if (!defaultUrl) {
          return;
        }
        const returnUrl = this.getSafeReturnUrl(this.returnUrl());
        void this.router.navigateByUrl(returnUrl ?? defaultUrl);
      },
      error: (error: unknown) => {
        this.isLoading.set(false);
        this.loginForm.enable({ emitEvent: false });
        this.authService.clearToken();
        if (error instanceof HttpErrorResponse && error.status === 429) {
          const retryAfter = this.getRetryAfterSeconds(error);
          this.errorMessage.set(retryAfter === null
            ? 'auth.tooManyAttempts'
            : 'auth.tooManyAttemptsWithRetry');
          this.errorMessageParams.set(retryAfter === null ? {} : { seconds: retryAfter });
          return;
        }

        this.errorMessage.set(error instanceof HttpErrorResponse && error.status === 401
          ? 'auth.invalidCredentials'
          : error instanceof HttpErrorResponse && error.status === 400
            ? readHttpErrorMessage(error) ?? 'auth.loginTryAgain'
            : 'auth.loginTryAgain');
      },
    });
  }

  private getDefaultUrl(): string | null {
    if (this.authService.isAdmin()) {
      return '/admin';
    }
    if (this.authService.hasRole('Donor')) {
      return '/personal-area';
    }
    if (this.authService.hasRole('User')) {
      return '/catalog';
    }

    this.authService.clearToken();
    this.errorMessage.set('auth.unsupportedRole');
    return null;
  }

  private getSafeReturnUrl(returnUrl: string | null): string | null {
    if (!returnUrl || !returnUrl.startsWith('/') || returnUrl.startsWith('//') || returnUrl.includes('\\')) {
      return null;
    }

    try {
      const urlTree = this.router.parseUrl(returnUrl);
      const segments = urlTree.root.children['primary']?.segments.map((segment) => segment.path) ?? [];
      const firstSegment = segments[0]?.toLowerCase();
      const requiresAdmin =
        firstSegment === 'admin' ||
        firstSegment === 'present' ||
        firstSegment === 'donor' ||
        firstSegment === 'winner';

      if (
        firstSegment === 'login' ||
        firstSegment === 'register' ||
        (requiresAdmin && !this.authService.isAdmin())
      ) {
        return null;
      }

      return returnUrl;
    } catch {
      return null;
    }
  }

  private getRetryAfterSeconds(error: HttpErrorResponse): number | null {
    const header = error.headers.get('Retry-After');
    if (header === null) {
      return null;
    }

    const seconds = Number(header);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }
}