import { inject, Injectable } from '@angular/core';
import { throwError } from 'rxjs';
import { cardModel } from '../../models/card';
import { cardDtoModel } from '../../models/ModelsDto/cardDto';
import { Result } from '../../models/result';
import { Observable } from 'rxjs';
import { HttpService } from '../httpService/http-service';
import { environment } from '../../../environments/environment';

export interface AdminCard {
  id: number;
  buyerId: number;
  buyerName: string;
  presentId: number;
  presentName: string;
  lotteryId: number;
  year: number;
  unitPrice: number;
  isPaid: boolean;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminCardCreateRequest {
  userId: number;
  presentId: number;
  quantity: number;
}

export interface DevelopmentPaymentRequest {
  amount: number;
  cardholderName: string;
  cardNumber: string;
  expirationMonth: number;
  expirationYear: number;
  securityCode: string;
}

@Injectable({
  providedIn: 'root',
})
export class CardService {
  http : HttpService = inject(HttpService);
  url: string = this.http.url + 'card';

  addCard(card: cardDtoModel): Observable<Result<cardModel>> {
    return this.http.httpClient.post<Result<cardModel>>(
      this.url,
      { presentId: card.presentId, quantity: card.quantity ?? 1 },
    );
  }

  getMyCards(paid?: boolean): Observable<Result<cardModel>> {
    const query = paid === undefined ? '' : `?paid=${paid}`;
    return this.http.httpClient.get<Result<cardModel>>(`${this.url}/my${query}`);
  }

  removeCard(id: number): Observable<string> {
    return this.http.httpClient.delete(`${this.url}/${id}`, { responseType: 'text' });
  }

  processDevelopmentPayment(request: DevelopmentPaymentRequest): Observable<Result<cardModel>> {
    if (!environment.developmentPaymentsEnabled) {
      return throwError(() => new Error('Development payments are disabled.'));
    }
    return this.http.httpClient.post<Result<cardModel>>(
      `${this.url}/development-payment`,
      request
    );
  }

  getAllCardsForAdmin(): Observable<Result<AdminCard>> {
    return this.http.httpClient.get<Result<AdminCard>>(`${this.url}/all`);
  }

  addCardsForAdmin(request: AdminCardCreateRequest): Observable<Result<AdminCard>> {
    return this.http.httpClient.post<Result<AdminCard>>(`${this.url}/admin`, request);
  }

  updateCardPaymentForAdmin(id: number, isPaid: boolean): Observable<Result<AdminCard>> {
    return this.http.httpClient.put<Result<AdminCard>>(`${this.url}/admin/${id}`, { isPaid });
  }

  deleteCardForAdmin(id: number): Observable<Result<AdminCard>> {
    return this.http.httpClient.delete<Result<AdminCard>>(`${this.url}/admin/${id}`);
  }
}