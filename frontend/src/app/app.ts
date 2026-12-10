import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { Navbar } from './components/navbar/navbar';
import { ApiMessageService } from './services/apiMessageService/api-message-service';
import { TranslatePipe } from './i18n/translate.pipe';

@Component({
  selector: 'app-root',
  // OnPush keeps the root shell lightweight; the template reacts through signals and the translation pipe.
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Navbar, ToastModule, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  readonly apiMessages = inject(ApiMessageService);
  readonly currentYear = new Date().getFullYear();
}