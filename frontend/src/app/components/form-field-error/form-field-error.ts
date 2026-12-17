import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroupDirective } from '@angular/forms';
import { TranslatePipe } from '../../i18n/translate.pipe';

type FormErrorMessages = Partial<Record<string, string>>;

const errorPriority = [
  'required',
  'notBlank',
  'minlength',
  'maxlength',
  'email',
  'uniqueName',
  'min',
  'max',
  'pattern',
  'date',
  'integer',
  'cardNumber',
  'expiration',
] as const;

const defaultMessages: Record<string, string> = {
  required: 'validation.required',
  notBlank: 'validation.notBlank',
  minlength: 'validation.tooShort',
  maxlength: 'validation.tooLong',
  email: 'validation.email',
  uniqueName: 'validation.uniqueName',
  min: 'validation.tooSmall',
  max: 'validation.tooLarge',
  pattern: 'validation.invalidFormat',
};

@Component({
  selector: 'app-form-field-error',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './form-field-error.html',
  styleUrl: './form-field-error.scss',
})
export class FormFieldError {
  // מקבל בקר שדה בלבד כדי למנוע הצגת שגיאות של הקבוצה מתחת לכל שדה.
  readonly control = input.required<FormControl<unknown>>();
  readonly messages = input<FormErrorMessages>({});
  private readonly controlStateRevision = signal(0);
  private readonly submitAttempted = signal(false);
  private readonly formGroupDirective = inject(FormGroupDirective, { optional: true });

  // מעדכן את התצוגה כשערך הבקר משתנה או כשהטופס מתאפס.
  private readonly controlEventsEffect = effect((onCleanup) => {
    const form = this.formGroupDirective;
    const subscription = this.control().events.subscribe(() => {
      this.controlStateRevision.update((revision) => revision + 1);
      // איפוס הטופס מנקה את ניסיון השליחה הקודם.
      if (form && (!form.submitted || (form.form.pristine && form.form.untouched))) {
        this.submitAttempted.set(false);
      }
    });
    onCleanup(() => subscription.unsubscribe());
  });

  // שליחת הטופס הקרוב מעדכנת ניסיון משותף לכל שדות הטופס.
  private readonly submitAttemptEffect = effect((onCleanup) => {
    const form = this.formGroupDirective;
    if (!form) {
      return;
    }

    const subscription = form.ngSubmit.subscribe(() => this.submitAttempted.set(true));
    onCleanup(() => subscription.unsubscribe());
  });

  readonly messageKey = computed(() => {
    this.controlStateRevision();
    const control = this.control();
    const showError = control.dirty || this.submitAttempted();
    // Ignore group/array controls so their aggregate errors cannot appear as errors for every field.
    if (
      !(control instanceof FormControl) ||
      !control.invalid ||
      !showError
    ) {
      return null;
    }

    const errors = control.errors;
    if (!errors) {
      return null;
    }

    const messages = this.messages();
    for (const errorName of errorPriority) {
      if (errors[errorName]) {
        return messages[errorName] ?? defaultMessages[errorName] ?? 'validation.invalid';
      }
    }

    return 'validation.invalid';
  });
}
