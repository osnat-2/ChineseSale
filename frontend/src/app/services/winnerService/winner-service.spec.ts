import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';

import { WinnerService } from './winner-service';
import { HttpService } from '../httpService/http-service';

describe('WinnerService', () => {
  let service: WinnerService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HttpService, useValue: { url: 'http://localhost:7142/api/' } },
      ],
    });
    service = TestBed.inject(WinnerService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('loads persisted winner results from the public endpoint', () => {
    service.getResults().subscribe();

    const request = http.expectOne('http://localhost:7142/api/winner/results');
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, message: null, data: [] });
  });
});
