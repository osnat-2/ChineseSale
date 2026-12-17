import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// Keep these client limits aligned with the corresponding backend DTO annotations and PasswordRules.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;
export const LOGIN_PASSWORD_MAX_LENGTH = 100;

export const PERSON_NAME_MIN_LENGTH = 2;
export const PERSON_NAME_MAX_LENGTH = 100;
export const PRESENT_NAME_MIN_LENGTH = 1;
export const PRESENT_NAME_MAX_LENGTH = 100;
export const CATEGORY_NAME_MIN_LENGTH = 1;
export const CATEGORY_NAME_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 2000;
export const EMAIL_MAX_LENGTH = 100;
export const EMAIL_PATTERN = '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$';
export const PHONE_MIN_LENGTH = 9;
export const PHONE_MAX_LENGTH = 20;
export const PHONE_PATTERN = '^(?=.*[0-9])[0-9-]+$';

export const POSITIVE_ID_MIN = 1;
export const INT32_MAX = 2147483647;
export const CARD_QUANTITY_MIN = 1;
export const CARD_QUANTITY_MAX = 100;
export const PRESENT_QUANTITY_MIN = 1;
export const PRESENT_QUANTITY_MAX = INT32_MAX;
export const PRESENT_PRICE_MIN = 0;
export const PRESENT_PRICE_MAX = INT32_MAX;
export const PRESENT_IMAGE_URL_MAX_LENGTH = 2048;
export const PRESENT_IMAGE_URL_PATTERN = '^/uploads/presents/[0-9a-f]{32}\\.(jpg|png|webp)$';

export const CARDHOLDER_NAME_MIN_LENGTH = 2;
export const CARDHOLDER_NAME_MAX_LENGTH = 100;
export const CARD_NUMBER_MIN_DIGITS = 13;
export const CARD_NUMBER_MAX_DIGITS = 19;
export const CARD_NUMBER_PATTERN = '^[0-9]{13,19}$';
export const EXPIRATION_MONTH_MIN = 1;
export const EXPIRATION_MONTH_MAX = 12;
export const EXPIRATION_YEAR_MIN = 1;
export const EXPIRATION_YEAR_MAX = 9999;
export const DATE_ONLY_YEAR_MIN = 1;
export const DATE_ONLY_YEAR_MAX = 9999;
export const DATE_ONLY_DEFAULT = '0001-01-01';
export const SECURITY_CODE_PATTERN = '^[0-9]{3,4}$';
export const SECURITY_CODE_MAX_LENGTH = 4;
export const DEVELOPMENT_PAYMENT_AMOUNT_MIN = 0;
export const DEVELOPMENT_PAYMENT_AMOUNT_MAX = '79228162514264337593543950335';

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
