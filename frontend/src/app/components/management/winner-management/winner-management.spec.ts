import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { presentModel } from '../../../models/present';
import { LotteryDrawResultModel, lotteryModel, OpenLotteryModel } from '../../../models/lottery';
import { winnerResultModel } from '../../../models/winner';
import { LotteryService } from '../../../services/lotteryService/lottery-service';
import { PresentService } from '../../../services/presentService/present-service';
import { WinnerService } from '../../../services/winnerService/winner-service';
import { WinnerManagement } from './winner-management';

describe('WinnerManagement', () => {
  let component: WinnerManagement;
  let fixture: ComponentFixture<WinnerManagement>;
  let presentService: jasmine.SpyObj<PresentService>;
  let lotteryService: jasmine.SpyObj<LotteryService>;
  let winnerService: jasmine.SpyObj<WinnerService>;

  const makePresent = (id: number, quantity = 1): presentModel => ({
    id,
    name: `Gift ${id}`,
    quantity,
    isActive: true,
    donorId: 1,
    categoryId: 1,
    categoryName: 'Books',
    price: 10,
    description: '',
    imageUrl: '',
  });

  const makeLottery = (id: number, time = '2026-11-01', isMadeOut = false): lotteryModel => ({
    id,
    time,
    status: isMadeOut ? 2 : 0,
    drawnAt: isMadeOut ? '2026-11-01T12:00:00Z' : null,
    isMadeOut,
    isActive: true,
  });

  const makeOpenLottery = (lotteryId: number | null): OpenLotteryModel => ({
    isOpen: lotteryId !== null,
    lotteryId,
    year: lotteryId === null ? null : 2026,
  });

  const makeWinnerResults = (
    lotteryId: number,
    lotteryPresentId: number,
    lotteryDate: string,
    winnerNames: string[]
  ): winnerResultModel[] => winnerNames.map((winnerName) => ({
    lotteryId,
    year: 2026,
    lotteryPresentId,
    presentName: 'Handmade quilt',
    imageUrl: '',
    winnerName,
    lotteryDate,
  }));

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    presentService = jasmine.createSpyObj<PresentService>('PresentService', ['getAllPresents']);
    lotteryService = jasmine.createSpyObj<LotteryService>(
      'LotteryService',
      ['getLotteries', 'getOpenLottery', 'addLottery', 'updateLottery', 'drawOpenLottery']
    );
    winnerService = jasmine.createSpyObj<WinnerService>('WinnerService', ['getResults']);
    presentService.getAllPresents.and.returnValue(of({ success: true, message: null, data: [] }));
    lotteryService.getLotteries.and.returnValue(of({ success: true, message: null, data: [] }));
    lotteryService.getOpenLottery.and.returnValue(of(makeOpenLottery(null)));
    winnerService.getResults.and.returnValue(of({ success: true, message: null, data: [] }));

    await TestBed.configureTestingModule({
      imports: [WinnerManagement],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: PresentService, useValue: presentService },
        { provide: LotteryService, useValue: lotteryService },
        { provide: WinnerService, useValue: winnerService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(WinnerManagement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('loads lotteries and snapshot-based winner results', () => {
    expect(presentService.getAllPresents).toHaveBeenCalled();
    expect(lotteryService.getLotteries).toHaveBeenCalled();
    expect(lotteryService.getOpenLottery).toHaveBeenCalled();
    expect(winnerService.getResults).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('There is no open lottery.');
  });

  it('renders the open-lottery HTTP error state under OnPush', () => {
    lotteryService.getOpenLottery.and.returnValue(throwError(() => new Error('offline')));

    component.loadOpenLottery();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Lottery availability could not be checked.');
  });

  it('opens lottery create and edit forms only when the corresponding action is allowed', () => {
    component.openAddLottery();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="dialog"][aria-modal="true"]')).toBeTruthy();

    component.closeLotteryForm();
    component.lotteries.set([makeLottery(4)]);
    component.lotterySelectorForm.controls.lotteryId.setValue(4);
    component.openLottery.set(makeOpenLottery(4));
    component.openEditLottery();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#lottery-form-title')?.textContent).toContain('Update lottery date');
    component.editingLotteryId.set(null);
    component.openLottery.set(makeOpenLottery(null));
    component.openEditLottery();
    expect(component.editingLotteryId()).toBeNull();
  });

  it('creates an annual lottery and refreshes the open-lottery status', () => {
    const created = makeLottery(9);
    lotteryService.addLottery.and.returnValue(of({ success: true, message: null, data: [created] }));
    lotteryService.getLotteries.and.returnValue(of({ success: true, message: null, data: [created] }));
    lotteryService.getOpenLottery.and.returnValue(of(makeOpenLottery(9)));

    component.openAddLottery();
    component.lotteryDateForm.controls.time.setValue('2026-11-01');
    component.saveLottery();
    fixture.detectChanges();

    expect(lotteryService.addLottery).toHaveBeenCalledWith({ time: '2026-11-01' });
    expect(component.selectedLotteryId()).toBe(9);
    expect(component.isSelectedOpenLottery()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Annual lottery created.');
  });

  it('renders winners from the selected lottery-present snapshot without current present metadata', () => {
    component.presents.set([makePresent(10)]);
    component.lotteries.set([makeLottery(3), makeLottery(4, '2025-11-01')]);
    component.lotterySelectorForm.controls.lotteryId.setValue(3);
    component.latestWinners.set(makeWinnerResults(3, 80, '2026-11-01', ['Ari Cohen']));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.present-list')?.textContent).toContain('Books');
    expect(fixture.nativeElement.querySelector('.winner-result tbody tr')?.textContent).toContain('Handmade quilt');
    expect(fixture.nativeElement.querySelector('.winner-result tbody tr')?.textContent).toContain('Ari Cohen');
    expect(fixture.nativeElement.querySelector('.winner-category')).toBeNull();
  });

  it('draws the selected open lottery once, then reloads snapshot results', () => {
    const lottery = makeLottery(3);
    component.lotteries.set([lottery]);
    component.lotterySelectorForm.controls.lotteryId.setValue(lottery.id);
    component.openLottery.set(makeOpenLottery(3));
    const drawResult: LotteryDrawResultModel = {
      lotteryId: 3,
      year: 2026,
      presents: [],
    };
    lotteryService.drawOpenLottery.and.returnValue(of(drawResult));
    lotteryService.getLotteries.and.returnValue(of({
      success: true,
      message: null,
      data: [makeLottery(3, '2026-11-01', true)],
    }));
    lotteryService.getOpenLottery.and.returnValue(of(makeOpenLottery(null)));
    winnerService.getResults.and.returnValue(of({
      success: true,
      message: null,
      data: makeWinnerResults(3, 80, '2026-11-01', ['Ari Cohen', 'Maya Levi']),
    }));

    component.openProcessConfirmation();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"][aria-modal="true"]')).toBeTruthy();

    component.processLottery();
    fixture.detectChanges();

    expect(lotteryService.drawOpenLottery).toHaveBeenCalledTimes(1);
    expect(winnerService.getResults).toHaveBeenCalledTimes(2);
    expect(component.latestWinners()).toHaveSize(2);
    expect(fixture.nativeElement.querySelector('.winner-result')?.textContent).toContain('Ari Cohen');
    expect(component.lotteries()[0].isMadeOut).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('All active presents were processed and the results were saved.');
    expect(fixture.nativeElement.querySelector('app-management-dialog [role="alertdialog"]')).toBeNull();
  });

  it('does not draw when no lottery is open', () => {
    component.lotteries.set([makeLottery(3)]);
    component.lotterySelectorForm.controls.lotteryId.setValue(3);
    component.openLottery.set(makeOpenLottery(null));
    component.processLottery();

    expect(lotteryService.drawOpenLottery).not.toHaveBeenCalled();
  });

  it('shows a server conflict when creating a second open lottery is rejected', () => {
    lotteryService.addLottery.and.returnValue(throwError(() => ({
      error: { message: 'Another open lottery already exists.' },
    })));
    component.openAddLottery();
    component.lotteryDateForm.controls.time.setValue('2026-11-01');
    component.saveLottery();
    fixture.detectChanges();

    expect(component.actionError()).toBe('Another open lottery already exists.');
    expect(fixture.nativeElement.textContent).toContain('Another open lottery already exists.');
  });

  it('rejects impossible dates through the typed lottery date form', () => {
    component.openAddLottery();
    component.lotteryDateForm.controls.time.setValue('2026-02-30');

    component.saveLottery();

    expect(lotteryService.addLottery).not.toHaveBeenCalled();
    expect(component.lotteryDateForm.controls.time.touched).toBeTrue();
    expect(component.actionError()).toBe('lottery.dateRequired');

    component.lotteryDateForm.controls.time.setValue('0001-01-01');
    component.saveLottery();
    expect(lotteryService.addLottery).not.toHaveBeenCalled();
  });
});
