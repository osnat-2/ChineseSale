import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { UserService } from '../../services/userService/user-service';

import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;
  let userService: jasmine.SpyObj<UserService>;
  let router: Router;
  let returnUrl: string | null;
  let queryParamMap: BehaviorSubject<{ get: (key: string) => string | null }>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    returnUrl = null;
    queryParamMap = new BehaviorSubject({
      get: (key: string) => (key === 'returnUrl' ? returnUrl : null),
    });
    userService = jasmine.createSpyObj<UserService>('UserService', ['register']);
    await TestBed.configureTestingModule({
      imports: [Register],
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

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps invalid submission enabled, shows all errors, and focuses the first invalid field', () => {
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    const nameInput = fixture.nativeElement.querySelector('#name') as HTMLInputElement;
    spyOn(nameInput, 'focus').and.callThrough();

    expect(submitButton.disabled).toBeFalse();
    submitButton.click();
    fixture.detectChanges();

    expect(nameInput.focus).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(4);
    expect(userService.register).not.toHaveBeenCalled();

    component.isSubmitting.set(true);
    fixture.detectChanges();
    expect(submitButton.disabled).toBeTrue();
  });

  it('preserves the interrupted route when registration succeeds', fakeAsync(() => {
    setReturnUrl('/payment');
    userService.register.and.returnValue(of({ success: true, message: null, data: null }));
    component.registerForm.setValue({
      name: 'A Customer',
      email: 'customer@example.com',
      phone: '0501234567',
      password: 'secret123',
    });

    component.register();
    tick(2000);

    expect(router.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/payment' },
    });
  }));

  it('uses the server phone rule and requires an eight-character password', () => {
    component.registerForm.setValue({
      name: 'A Customer',
      email: 'customer@example.com',
      phone: '12345678',
      password: '1234567',
    });
    expect(component.registerForm.invalid).toBeTrue();

    component.registerForm.setValue({
      name: 'A Customer',
      email: 'customer@example.com',
      phone: '123-45678',
      password: '12345678',
    });
    expect(component.registerForm.valid).toBeTrue();
  });

  it('enforces the DTO string limits and rejects whitespace-only required values', () => {
    component.registerForm.setValue({
      name: 'N'.repeat(101),
      email: `a${'x'.repeat(100)}@example.com`,
      phone: '123456789',
      password: 'x'.repeat(101),
    });

    expect(component.registerForm.controls.name.hasError('maxlength')).toBeTrue();
    expect(component.registerForm.controls.email.hasError('maxlength')).toBeTrue();
    expect(component.registerForm.controls.password.hasError('maxlength')).toBeTrue();

    component.registerForm.setValue({
      name: '  ',
      email: 'customer@example.com',
      phone: '123456789',
      password: '        ',
    });

    expect(component.registerForm.controls.name.hasError('notBlank')).toBeTrue();
    expect(component.registerForm.controls.password.hasError('notBlank')).toBeTrue();
  });

  it('marks invalid fields touched and shows their translated validation message', () => {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.registerForm.controls.name.touched).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Name is required');
  });

  it('shows the specific server message when the email already exists', () => {
    userService.register.and.returnValue(
      throwError(() => new HttpErrorResponse({
        status: 400,
        error: {
          success: false,
          message: 'An account with this email already exists.',
          data: null,
        },
      })),
    );
    component.registerForm.setValue({
      name: 'A Customer',
      email: 'customer@example.com',
      phone: '123-45678',
      password: '12345678',
    });

    component.register();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('auth.emailAlreadyExists');
    expect(fixture.nativeElement.textContent).toContain(
      'An account with this email already exists.'
    );
  });

  function setReturnUrl(value: string | null): void {
    returnUrl = value;
    queryParamMap.next({ get: (key) => (key === 'returnUrl' ? value : null) });
  }
});
