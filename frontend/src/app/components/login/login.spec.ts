import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders, provideHttpClient } from '@angular/common/http';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Login } from './login';
import { AuthService } from '../../services/authService/auth-service';
import { UserService } from '../../services/userService/user-service';

function createToken(role: string): string {
  const encode = (value: string) =>
    btoa(value).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode('{"alg":"none"}')}.${encode(
    JSON.stringify({ sub: '7', role, exp: Math.floor(Date.now() / 1000) + 300 }),
  )}.signature`;
}

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let userService: jasmine.SpyObj<UserService>;
  let authService: AuthService;
  let router: Router;
  let returnUrl: string | null;
  let queryParamMap: BehaviorSubject<{ get: (key: string) => string | null }>;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('chinese-sale-language', 'en');
    userService = jasmine.createSpyObj<UserService>('UserService', ['login']);
    returnUrl = null;
    queryParamMap = new BehaviorSubject({
      get: (key: string) => (key === 'returnUrl' ? returnUrl : null),
    });

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: UserService, useValue: userService },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap,
            snapshot: {
              queryParamMap: {
                get: (key: string) => (key === 'returnUrl' ? returnUrl : null),
              },
            },
          },
        },
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts with untouched and pristine fields', () => {
    expect(component.loginForm.untouched).toBeTrue();
    expect(component.loginForm.pristine).toBeTrue();
    expect(component.loginForm.controls.email.untouched).toBeTrue();
    expect(component.loginForm.controls.email.pristine).toBeTrue();
    expect(component.loginForm.controls.password.untouched).toBeTrue();
    expect(component.loginForm.controls.password.pristine).toBeTrue();
  });

  it('keeps invalid submission enabled, shows all errors, and focuses the first invalid field', () => {
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    const emailInput = fixture.nativeElement.querySelector('#email') as HTMLInputElement;
    spyOn(emailInput, 'focus').and.callThrough();

    expect(submitButton.disabled).toBeFalse();
    submitButton.click();
    fixture.detectChanges();

    expect(emailInput.focus).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(2);
    expect(userService.login).not.toHaveBeenCalled();

    component.isLoading.set(true);
    fixture.detectChanges();
    expect(submitButton.disabled).toBeTrue();
  });

  for (const { role, expectedUrl } of [
    { role: 'User', expectedUrl: '/catalog' },
    { role: 'Donor', expectedUrl: '/personal-area' },
    { role: 'Admin', expectedUrl: '/admin' },
  ]) {
    it(`routes ${role} users to their default destination`, () => {
      completeLoginWithRole(role);

      expect(router.navigateByUrl).toHaveBeenCalledWith(expectedUrl);
    });
  }

  it('returns to a requested authenticated route after login', () => {
    setReturnUrl('/personal-area?tab=history');
    completeLoginWithRole('User');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/personal-area?tab=history');
  });

  it('makes the registration link carry the interrupted task forward', () => {
    setReturnUrl('/payment');
    fixture.detectChanges();

    const registerLink = fixture.nativeElement.querySelector('.auth-footer a') as HTMLAnchorElement;
    expect(registerLink.getAttribute('href')).toContain('/register?returnUrl=%2Fpayment');
  });

  it('does not return a non-admin user to an admin-only route', () => {
    setReturnUrl('/admin/presents');
    completeLoginWithRole('User');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/catalog');
  });

  it('does not navigate to an external return URL', () => {
    setReturnUrl('//example.com/path');
    completeLoginWithRole('User');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/catalog');
  });

  it('clears a token with an unsupported role without navigating to a protected page', () => {
    userService.login.and.returnValue(
      of({ success: true, message: createToken('Other'), data: null }),
    );
    setValidCredentials();

    component.login();

    expect(authService.getToken()).toBe('');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('auth.unsupportedRole');
  });

  it('clears the existing token and shows a friendly message for unauthorized login', () => {
    authService.setToken(createToken('User'));
    localStorage.setItem('unrelatedSessionValue', 'preserve-me');
    userService.login.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 401,
        statusText: 'Unauthorized',
        error: { message: 'Raw backend detail' },
      })),
    );
    setValidCredentials();

    component.login();

    expect(authService.getToken()).toBe('');
    expect(localStorage.getItem('authToken')).toBeNull();
    expect(localStorage.getItem('unrelatedSessionValue')).toBe('preserve-me');
    expect(component.errorMessage()).toBe('auth.invalidCredentials');
  });

  it('clears the existing token when the login response reports failure', () => {
    authService.setToken(createToken('User'));
    userService.login.and.returnValue(
      of({ success: false, message: 'Raw backend detail', data: null }),
    );
    setValidCredentials();

    component.login();

    expect(authService.getToken()).toBe('');
    expect(localStorage.getItem('authToken')).toBeNull();
    expect(component.errorMessage()).toBe('auth.loginFailed');
  });

  it('uses the shared eight-character password minimum and shows field errors after submit', () => {
    component.loginForm.setValue({ email: 'user@example.com', password: '1234567' });

    expect(component.loginForm.invalid).toBeTrue();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Password must be at least 8 characters'
    );
    component.loginForm.setValue({ email: 'user@example.com', password: '12345678' });
    expect(component.loginForm.valid).toBeTrue();
  });

  it('shows a translated rate-limit message using Retry-After seconds', () => {
    userService.login.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 429,
        headers: new HttpHeaders({ 'Retry-After': '42' }),
      })),
    );
    setValidCredentials();

    component.login();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('auth.tooManyAttemptsWithRetry');
    expect(component.errorMessageParams()).toEqual({ seconds: 42 });
    expect(fixture.nativeElement.textContent).toContain('Try again in 42 seconds.');
  });

  it('uses the one-minute rate-limit message when Retry-After is absent', () => {
    userService.login.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 429 })),
    );
    setValidCredentials();

    component.login();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('auth.tooManyAttempts');
    expect(fixture.nativeElement.textContent).toContain(
      'Too many attempts, try again in a minute.'
    );
  });

  function completeLoginWithRole(role: string): void {
    userService.login.and.returnValue(
      of({ success: true, message: createToken(role), data: null }),
    );
    setValidCredentials();
    component.login();
  }

  function setReturnUrl(value: string | null): void {
    returnUrl = value;
    queryParamMap.next({ get: (key) => (key === 'returnUrl' ? value : null) });
  }

  function setValidCredentials(): void {
    component.loginForm.setValue({ email: 'user@example.com', password: 'secret123' });
  }
});
