import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const PASSWORD_MIN_LENGTH = 8;

export const PHONE_MIN_LENGTH = 9;
export const PHONE_MAX_LENGTH = 20;
export const PHONE_PATTERN = '^(?=.*[0-9])[0-9-]+$';

export const notBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim().length === 0
    ? { notBlank: true }
    : null;

export function uniqueName(
  getExisting: () => readonly string[],
  getCurrentName?: () => string | null | undefined,
): ValidatorFn {
  return (control) => {
    const value = normalizeUniqueValue(control.value);
    if (!value) {
      return null;
    }

    const currentName = getCurrentName?.();
    const normalizedCurrentName = currentName ? normalizeUniqueValue(currentName) : '';
    let skippedCurrentName = false;
    const exists = getExisting().some((name) => {
      const normalizedName = normalizeUniqueValue(name);
      if (!skippedCurrentName && normalizedCurrentName && normalizedName === normalizedCurrentName) {
        skippedCurrentName = true;
        return false;
      }

      return normalizedName === value;
    });

    return exists ? { uniqueName: true } : null;
  };
}

// משווים אחרי הסרת רווחים והמרה לאותיות קטנות כדי לזהות כפילויות בעקביות.
function normalizeUniqueValue(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, '').toLowerCase() : '';
}

// Enforce whole-number input in addition to the field's minimum and maximum validators.
export function integerValidator(control: AbstractControl<number | null>): ValidationErrors | null {
  return control.value === null || Number.isInteger(control.value) ? null : { integer: true };
}
