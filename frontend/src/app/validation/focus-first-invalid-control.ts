import { AbstractControl, FormGroup } from '@angular/forms';

export function focusFirstInvalidControl<TControls extends {
  [Key in keyof TControls]: AbstractControl;
}>(form: FormGroup<TControls>, submitEvent: Event): void {
  const formElement = submitEvent.target;
  if (!(formElement instanceof HTMLFormElement)) {
    return;
  }

  // שומר על סדר השדות בטופס וממקד רק את הבקר הראשון שאינו תקין.
  for (const controlName of Object.keys(form.controls) as (keyof TControls & string)[]) {
    if (form.controls[controlName].invalid) {
      formElement.querySelector<HTMLElement>(`[formControlName="${controlName}"]`)?.focus();
      return;
    }
  }
}
