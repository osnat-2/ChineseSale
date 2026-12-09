import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class HttpService {
  readonly httpClient: HttpClient = inject(HttpClient);
  readonly url = environment.apiUrl;
  readonly router = inject(Router);
}