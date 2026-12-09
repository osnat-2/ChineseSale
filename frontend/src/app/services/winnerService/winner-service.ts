import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpService } from '../httpService/http-service';
import { Result } from '../../models/result';
import { winnerResultModel } from '../../models/winner';

@Injectable({
  providedIn: 'root',
})
export class WinnerService {
    private readonly httpClient = inject(HttpClient);
    private readonly http = inject(HttpService);
    private readonly url = `${this.http.url}winner`;

    getResults(): Observable<Result<winnerResultModel>> {
      return this.httpClient.get<Result<winnerResultModel>>(`${this.url}/results`);
    }
}