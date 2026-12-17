import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/authService/auth-service';
import { LotteryService } from '../../services/lotteryService/lottery-service';
import { OpenLotteryModel } from '../../models/lottery';
import { LotteryCountdown } from '../lottery-countdown/lottery-countdown';

@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslatePipe, LotteryCountdown],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly lotteryService = inject(LotteryService);
  private readonly destroyRef = inject(DestroyRef);
  readonly isAuthenticated = this.auth.isAuthenticated;
  readonly openLottery = signal<OpenLotteryModel | null>(null);
  readonly openLotteryError = signal(false);

  // בקשת המצב נעשית פעם אחת בכניסה לדף ומבוטלת אם המשתמש עוזב לפני התשובה.
  ngOnInit(): void {
    this.lotteryService.getOpenLottery().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lottery) => this.openLottery.set(lottery),
      error: () => this.openLotteryError.set(true),
    });
  }

  isAdmin(): boolean {
    return this.auth.isAdmin();
  }
}