import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';

import { DonorService } from './donor-service';
import { environment } from '../../../environments/environment';

describe('DonorService', () => {
  let service: DonorService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DonorService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('loads donors for management screens that reference donors', () => {
    service.getAllDonors().subscribe();
    const list = http.expectOne(`${environment.apiUrl}donor`);
    expect(list.request.method).toBe('GET');
    list.flush({ success: true, data: [] });
  });
});
