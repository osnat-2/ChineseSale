import { Component, inject, OnInit } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { UserService } from '../../services/userService/user-service';
import { userDtoModel } from '../../models/ModelsDto/userDto';
import { hasApiResponseMessage, readApiResponseMessage, readHttpErrorMessage } from '../../models/api-message';
import { PrimeUiModule } from '../../prime-ui.module';
import { PASSWORD_MIN_LENGTH, PHONE_MAX_LENGTH, PHONE_MIN_LENGTH, PHONE_PATTERN } from '../../validation/validators';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, PrimeUiModule],
  templateUrl: './register.html',
  styleUrl: './register.scss',
})
export class Register {
  userService: UserService = inject(UserService);
  router: Router = inject(Router);
  route: ActivatedRoute = inject(ActivatedRoute);
  fb: FormBuilder = inject(FormBuilder);

  registerForm!: FormGroup;
  errorMessage: string = '';
  successMessage: string = '';
  isSubmitting: boolean = false;
  readonly passwordMinLength = PASSWORD_MIN_LENGTH;
  readonly phoneMinLength = PHONE_MIN_LENGTH;
  readonly phoneMaxLength = PHONE_MAX_LENGTH;
  readonly phonePattern = PHONE_PATTERN;

  ngOnInit(): void {
    this.initializeForm();
  }

  initializeForm(): void {
    this.registerForm = this.fb.group({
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
  }

  register(): void {
    if (this.registerForm.invalid) {
      this.errorMessage = 'auth.invalidForm';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    this.isSubmitting = true;

    const user: userDtoModel = this.registerForm.value;
    this.userService.register(user).subscribe({
      next: (response) => {
        this.isSubmitting = false;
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
}