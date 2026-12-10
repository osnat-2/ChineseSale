import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { HttpService } from '../../services/httpService/http-service';
import { WinnerService } from '../../services/winnerService/winner-service';
import { Winners } from './winners';

describe('Winners', () => {
  let fixture: ComponentFixture<Winners>;
  const winnerService = jasmine.createSpyObj<WinnerService>('WinnerService', ['getResults']);

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    winnerService.getResults.calls.reset();
    winnerService.getResults.and.returnValue(of({ success: true, message: null, data: [] }));

    await TestBed.configureTestingModule({
      imports: [Winners],
      providers: [
        { provide: WinnerService, useValue: winnerService },
        { provide: HttpService, useValue: { url: 'http://localhost:7142/api/' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Winners);
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('shows a friendly empty state when no results exist', () => {
    expect(winnerService.getResults).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('No winners have been announced yet.');
  });

  it('groups winners by their frozen lottery-present snapshot', () => {
    winnerService.getResults.and.returnValue(of({
      success: true,
      message: null,
      data: [
        {
          lotteryId: 4,
          year: 2026,
          lotteryPresentId: 18,
          presentName: 'Handmade quilt',
          imageUrl: '',
          winnerName: 'Ari Cohen',
          lotteryDate: '2026-11-01',
        },
        {
          lotteryId: 4,
          year: 2026,
          lotteryPresentId: 18,
          presentName: 'Handmade quilt',
          imageUrl: '',
          winnerName: 'Maya Levi',
          lotteryDate: '2026-11-01',
        },
      ],
    }));

    fixture.componentInstance.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.winner-card').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.winner-card')?.textContent).toContain('Ari Cohen');
    expect(fixture.nativeElement.querySelector('.winner-card')?.textContent).toContain('Maya Levi');
    expect(fixture.nativeElement.querySelector('.winner-card img')?.getAttribute('src'))
      .toBe('assets/present-placeholder.svg');
  });

  it('renders the HTTP error state after an OnPush response fails', () => {
    winnerService.getResults.and.returnValue(throwError(() => new Error('offline')));

    fixture.componentInstance.ngOnInit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Unable to load winner results.');
  });
});
