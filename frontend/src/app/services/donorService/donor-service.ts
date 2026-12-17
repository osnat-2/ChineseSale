import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { donorModel } from '../../models/donor';
import { Result } from '../../models/result';
import { HttpService } from '../httpService/http-service';

@Injectable({
  providedIn: 'root',
})
export class DonorService {
  private readonly httpClient = inject(HttpClient);
  private readonly donorUrl = `${inject(HttpService).url}donor`;

  getAllDonors(): Observable<Result<donorModel>> {
    return this.httpClient.get<Result<donorModel>>(this.donorUrl);
  }
}