import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Winner } from './winner';
import { HttpService } from '../../services/httpService/http-service';
import { WinnerService } from '../../services/winnerService/winner-service';

describe('Winner', () => {
  let fixture: ComponentFixture<Winner>;
  const winnerService = jasmine.createSpyObj<WinnerService>('WinnerService', ['getResults']);

  beforeEach(async () => {
    winnerService.getResults.and.returnValue(of({ success: true, message: null, data: [] }));
    await TestBed.configureTestingModule({
      imports: [Winner],
      providers: [
        { provide: WinnerService, useValue: winnerService },
        { provide: HttpService, useValue: { url: 'http://localhost:7142/api/' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Winner);
    fixture.detectChanges();
  });

  it('shows persisted winner results from the snapshot response', () => {
    winnerService.getResults.and.returnValue(of({
      success: true,
      message: null,
      data: [{
        lotteryId: 4,
        year: 2026,
        lotteryPresentId: 18,
        presentName: 'Quilt',
        imageUrl: '',
        winnerName: 'Ari Cohen',
        lotteryDate: '2026-11-01',
      }],
    }));

    fixture.componentInstance.loadResults();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Quilt');
    expect(fixture.nativeElement.textContent).toContain('Ari Cohen');
    expect(fixture.nativeElement.textContent).toContain('2026-11-01');
  });
});
