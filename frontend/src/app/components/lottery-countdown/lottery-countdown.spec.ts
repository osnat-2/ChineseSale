import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LotteryCountdown } from './lottery-countdown';

describe('LotteryCountdown', () => {
  let fixture: ComponentFixture<LotteryCountdown> | undefined;

  beforeAll(() => {
    jasmine.clock().install();
  });

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    await TestBed.configureTestingModule({
      imports: [LotteryCountdown],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    window.localStorage.removeItem('chinese-sale-language');
  });

  afterAll(() => {
    jasmine.clock().uninstall();
  });

  function render(targetDate: string): ComponentFixture<LotteryCountdown> {
    fixture = TestBed.createComponent(LotteryCountdown);
    fixture.componentRef.setInput('targetDate', targetDate);
    fixture.detectChanges();
    return fixture;
  }

  it('parses a date-only value as local midnight and displays the expected countdown', () => {
    jasmine.clock().mockDate(new Date(2026, 4, 31, 21, 56, 56));
    const componentFixture = render('2026-06-02');
    const component = componentFixture.componentInstance;

    expect(component.parsedTarget()?.getTime()).toBe(new Date(2026, 5, 2).getTime());
    const values = componentFixture.nativeElement.querySelectorAll('.countdown-number');
    expect(Array.from(values, (value: HTMLElement) => value.textContent)).toEqual(['01', '02', '03', '04']);
  });

  it('shows a decorative animated hourglass while the countdown is active', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 1, 12));
    const componentFixture = render('2026-06-02');
    const icon = componentFixture.nativeElement.querySelector('.hourglass-icon') as SVGElement;

    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.classList.contains('hourglass-animated')).toBeTrue();
  });

  it('preserves valid DateOnly years below 100', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 1));
    const componentFixture = render('0026-06-02');

    expect(componentFixture.componentInstance.parsedTarget()?.getFullYear()).toBe(26);
  });

  it('updates every second and switches to the today state at local midnight', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 1, 23, 59, 58));
    const componentFixture = render('2026-06-02');

    expect(componentFixture.nativeElement.querySelector('.countdown-number')?.textContent).toBe('00');
    expect(componentFixture.nativeElement.querySelectorAll('.countdown-number')[3].textContent).toBe('02');

    jasmine.clock().tick(1_000);
    componentFixture.detectChanges();
    expect(componentFixture.nativeElement.querySelectorAll('.countdown-number')[3].textContent).toBe('01');

    jasmine.clock().tick(1_000);
    componentFixture.detectChanges();
    expect(componentFixture.nativeElement.querySelector('.countdown-grid')).toBeNull();
    expect(componentFixture.nativeElement.querySelector('.countdown-state')?.textContent).toContain('today');
  });

  it('shows the past state instead of negative values', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 3, 12));
    const componentFixture = render('2026-06-02');
    const icon = componentFixture.nativeElement.querySelector('.hourglass-icon') as SVGElement;

    expect(componentFixture.nativeElement.querySelector('.countdown-grid')).toBeNull();
    expect(componentFixture.nativeElement.querySelector('.countdown-state')?.textContent).toContain('taken place');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.classList.contains('hourglass-animated')).toBeFalse();
  });

  it('updates the accessible remaining-time label no more than once a minute', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 1, 23, 58, 30));
    const componentFixture = render('2026-06-02');
    const timer = componentFixture.nativeElement.querySelector('[role="timer"]') as HTMLElement;
    const initialLabel = timer.getAttribute('aria-label');

    jasmine.clock().tick(1_000);
    componentFixture.detectChanges();
    expect(timer.getAttribute('aria-label')).toBe(initialLabel);

    jasmine.clock().tick(30_000);
    componentFixture.detectChanges();
    expect(timer.getAttribute('aria-label')).not.toBe(initialLabel);
  });

  it('clears its interval when destroyed', () => {
    jasmine.clock().mockDate(new Date(2026, 5, 1, 12));
    const componentFixture = render('2026-06-02');
    const component = componentFixture.componentInstance;
    const clearIntervalSpy = spyOn(window, 'clearInterval').and.callThrough();
    const initialNow = component.now();

    componentFixture.destroy();
    jasmine.clock().tick(3_000);

    expect(clearIntervalSpy).toHaveBeenCalled();
    expect(component.now()).toBe(initialNow);
  });
});
