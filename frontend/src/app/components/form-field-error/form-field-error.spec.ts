import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LanguageService } from '../../i18n/language.service';
import { FormFieldError } from './form-field-error';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, FormFieldError],
  template: `
    <form [formGroup]="form">
      <app-form-field-error
        id="first-error"
        [control]="form.controls.first"
        [messages]="messages" />
      <app-form-field-error
        id="second-error"
        [control]="form.controls.second"
        [messages]="messages" />
    </form>
  `,
})
class TwoFieldFormHost {
  readonly form = new FormGroup({
    first: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    second: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  readonly messages = { required: 'validation.required' };
}

describe('FormFieldError', () => {
  let fixture: ComponentFixture<FormFieldError>;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    await TestBed.configureTestingModule({
      imports: [FormFieldError],
      providers: [LanguageService],
    }).compileComponents();

    fixture = TestBed.createComponent(FormFieldError);
    fixture.componentRef.setInput(
      'control',
      new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    );
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('hides validation messages until a control is touched or dirty', () => {
    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
  });

  it('does not show an error when an invalid control is only touched', () => {
    const control = fixture.componentInstance.control();
    control.markAsTouched();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
  });

  it('shows the mapped translated message after the control is dirty', () => {
    const control = new FormControl('invalid', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d+$/)],
    });
    control.markAsDirty();
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('messages', { pattern: 'validation.invalidFormat' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')?.textContent)
      .toContain('Enter a valid format.');
  });

  it('shows the default non-blank validation message', () => {
    const control = new FormControl('   ', {
      nonNullable: true,
      validators: [() => ({ notBlank: true })],
    });
    control.markAsDirty();
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')?.textContent)
      .toContain('Enter a value that is not blank.');
  });

  it('shows the Hebrew duplicate-value message', () => {
    TestBed.inject(LanguageService).setLanguage('he');
    const control = new FormControl('Gift', {
      nonNullable: true,
      validators: [() => ({ uniqueName: true })],
    });
    control.markAsDirty();
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')?.textContent)
      .toContain('הערך הזה כבר נמצא בשימוש.');
  });

  it('shows a mapped custom date validation message', () => {
    const control = new FormControl('2026-02-30', {
      nonNullable: true,
      validators: [() => ({ date: true })],
    });
    control.markAsDirty();
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('messages', { date: 'lottery.dateRequired' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')?.textContent)
      .toContain('Enter a valid lottery date.');
  });

  it('does not show errors when fields were only touched without typing', () => {
    const hostFixture = TestBed.createComponent(TwoFieldFormHost);
    hostFixture.detectChanges();

    hostFixture.componentInstance.form.controls.first.markAsTouched();
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('#first-error .field-error')).toBeNull();
    expect(hostFixture.nativeElement.querySelector('#second-error .field-error')).toBeNull();
  });

  it('shows invalid fields after the containing form is submitted', () => {
    const hostFixture = TestBed.createComponent(TwoFieldFormHost);
    hostFixture.detectChanges();
    const form = hostFixture.nativeElement.querySelector('form') as HTMLFormElement;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('#first-error .field-error')).not.toBeNull();
    expect(hostFixture.nativeElement.querySelector('#second-error .field-error')).not.toBeNull();
  });

  it('does not render a group-level error as a field error', () => {
    const group = new FormGroup({}, { validators: [() => ({ required: true })] });
    group.markAsTouched();
    fixture.componentRef.setInput('control', group);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
  });
});
