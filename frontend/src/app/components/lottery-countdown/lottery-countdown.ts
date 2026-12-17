import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';

function parseLocalDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1) {
    return null;
  }

  // בנייה מקומית מונעת הסטת יום שנגרמת מפענוח ISO כתאריך UTC.
  const date = new Date(year, month - 1, day);
  if (year < 100) {
    date.setFullYear(year);
  }
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

@Component({
  selector: 'app-lottery-countdown',
  imports: [TranslatePipe],
  templateUrl: './lottery-countdown.html',
  styleUrl: './lottery-countdown.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
// אותות המצב מזינים רכיב OnPush, והערכים הנגזרים מחושבים ללא צבירת שניות.
export class LotteryCountdown implements OnInit {
  readonly targetDate = input.required<string>();
  readonly now = signal(Date.now());
  readonly parsedTarget = computed(() => parseLocalDateOnly(this.targetDate()));
  readonly remainingSeconds = computed(() => {
    const target = this.parsedTarget();
    return target ? Math.max(0, Math.ceil((target.getTime() - this.now()) / 1000)) : 0;
  });
  readonly hasArrived = computed(() => {
    const target = this.parsedTarget();
    return !target || target.getTime() <= this.now();
  });
  readonly isToday = computed(() => {
    const target = this.parsedTarget();
    if (!target) {
      return false;
    }

    const current = new Date(this.now());
    return target.getFullYear() === current.getFullYear() &&
      target.getMonth() === current.getMonth() &&
      target.getDate() === current.getDate();
  });
  readonly days = computed(() => Math.floor(this.remainingSeconds() / 86_400));
  readonly hours = computed(() => Math.floor((this.remainingSeconds() % 86_400) / 3_600));
  readonly minutes = computed(() => Math.floor((this.remainingSeconds() % 3_600) / 60));
  readonly seconds = computed(() => this.remainingSeconds() % 60);
  // הקול הקורא מקבל זמן מעוגל לדקה, כדי שתווית הנגישות לא תשתנה בכל פעימה.
  readonly ariaRemaining = computed(() => {
    const totalMinutes = Math.ceil(this.remainingSeconds() / 60);
    return {
      days: Math.floor(totalMinutes / 1_440),
      hours: Math.floor((totalMinutes % 1_440) / 60),
      minutes: totalMinutes % 60,
    };
  });
  readonly units = computed(() => [
    { key: 'days', value: this.days() },
    { key: 'hours', value: this.hours() },
    { key: 'minutes', value: this.minutes() },
    { key: 'seconds', value: this.seconds() },
  ]);

  private readonly destroyRef = inject(DestroyRef);

  // כל פעימה קוראת מחדש את השעון המקומי, והמשאב מתנקה כשהרכיב נהרס.
  ngOnInit(): void {
    const timerId = window.setInterval(() => this.now.set(Date.now()), 1_000);
    this.destroyRef.onDestroy(() => window.clearInterval(timerId));
  }

  pad(value: number): string {
    return String(value).padStart(2, '0');
  }
}
