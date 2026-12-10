import { AbstractControl, ValidationErrors } from '@angular/forms';

export const PASSWORD_MIN_LENGTH = 8;

export const PHONE_MIN_LENGTH = 9;
export const PHONE_MAX_LENGTH = 20;
export const PHONE_PATTERN = '^(?=.*[0-9])[0-9-]+$';

// Enforce whole-number input in addition to the field's minimum and maximum validators.
export function integerValidator(control: AbstractControl<number | null>): ValidationErrors | null {
  return control.value === null || Number.isInteger(control.value) ? null : { integer: true };
}
