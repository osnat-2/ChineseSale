import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { CardService } from './card-service';

describe('CardService', () => {
  let service: CardService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CardService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTestingController.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('posts the selected present and quantity and reads the created-card response', () => {
    service.addCard({ presentId: 7, quantity: 3 }).subscribe((response) => {
      expect(response.success).toBeTrue();
      expect(response.data?.[0].unitPrice).toBe(25);
      expect(response.data?.[0].lotteryId).toBe(5);
    });

    const request = httpTestingController.expectOne(service.url);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ presentId: 7, quantity: 3 });
    request.flush({
      success: true,
      message: null,
      data: [{
        id: 12,
        presentId: 7,
        lotteryId: 5,
        year: 2026,
        userId: 3,
        unitPrice: 25,
        isPaid: false,
        paidAt: null,
      }],
    });
  });

  it('defaults existing single-card calls to quantity one', () => {
    service.addCard({ presentId: 7 }).subscribe();

    const request = httpTestingController.expectOne(service.url);
    expect(request.request.body).toEqual({ presentId: 7, quantity: 1 });
    request.flush({ success: true, message: null, data: [] });
  });

  it('reads the card removal message as text', () => {
    service.removeCard(12).subscribe((message) => {
      expect(message).toBe('Card removed successfully.');
    });

    const request = httpTestingController.expectOne(`${service.url}/12`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.responseType).toBe('text');
    request.flush('Card removed successfully.');
  });

  it('posts payment details and the expected total to the development-only endpoint', () => {
    const paymentRequest = {
      amount: 27,
      cardholderName: 'Test Customer',
      cardNumber: '4111111111111111',
      expirationMonth: 8,
      expirationYear: 2030,
      securityCode: '123',
    };
    service.processDevelopmentPayment(paymentRequest).subscribe();

    const request = httpTestingController.expectOne(`${service.url}/development-payment`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(paymentRequest);
    request.flush({ success: true, message: null, data: [] });
  });

  it('uses the Admin card listing and mutation endpoints', () => {
    service.getAllCardsForAdmin().subscribe();
    const list = httpTestingController.expectOne(`${service.url}/all`);
    expect(list.request.method).toBe('GET');
    list.flush({ success: true, message: null, data: [] });

    const createPayload = { userId: 8, presentId: 4, quantity: 3 };
    service.addCardsForAdmin(createPayload).subscribe();
    const create = httpTestingController.expectOne(`${service.url}/admin`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createPayload);
    create.flush({ success: true, message: null, data: null });

    service.updateCardPaymentForAdmin(12, true).subscribe();
    const update = httpTestingController.expectOne(`${service.url}/admin/12`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ isPaid: true });
    update.flush({ success: true, message: null, data: null });

    service.deleteCardForAdmin(12).subscribe();
    const remove = httpTestingController.expectOne(`${service.url}/admin/12`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, message: null, data: null });
  });
});
