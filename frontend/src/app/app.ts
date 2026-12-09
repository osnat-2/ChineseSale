import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { Navbar } from './components/navbar/navbar';
import { ApiMessageService } from './services/apiMessageService/api-message-service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, ToastModule],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  readonly apiMessages = inject(ApiMessageService);
  readonly currentYear = new Date().getFullYear();

  ngOnInit(): void {
    // clearToken();
  }
}