import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Result } from '../../models/result';
import { LotteryDrawResultModel, lotteryModel, OpenLotteryModel } from '../../models/lottery';
import { HttpService } from '../httpService/http-service';

export interface LotteryInput {
  time: string;
}

@Injectable({
  providedIn: 'root',
})
export class LotteryService {
  private readonly httpClient = inject(HttpClient);
  private readonly http = inject(HttpService);
  private readonly url = `${this.http.url}lottery`;

  getLotteries(): Observable<Result<lotteryModel>> {
    return this.httpClient.get<Result<lotteryModel>>(this.url);
  }

  getOpenLottery(): Observable<OpenLotteryModel> {
    return this.httpClient.get<OpenLotteryModel>(`${this.url}/open`);
  }

  addLottery(lottery: LotteryInput): Observable<Result<lotteryModel>> {
    return this.httpClient.post<Result<lotteryModel>>(this.url, lottery);
  }

  updateLottery(id: number, lottery: LotteryInput): Observable<Result<lotteryModel>> {
    return this.httpClient.put<Result<lotteryModel>>(`${this.url}/${id}`, lottery);
  }

  drawOpenLottery(): Observable<LotteryDrawResultModel> {
    return this.httpClient.post<LotteryDrawResultModel>(`${this.url}/draw`, {});
  }
}
