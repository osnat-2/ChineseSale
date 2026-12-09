import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Search } from './search';

describe('Search', () => {
  let fixture: ComponentFixture<Search>;
  let component: Search;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Search],
    }).compileComponents();

    fixture = TestBed.createComponent(Search);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('emits input after the debounce interval', fakeAsync(() => {
    const searchChange = jasmine.createSpy('searchChange');
    component.searchChange.subscribe(searchChange);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    input.value = 'gift';
    input.dispatchEvent(new Event('input'));
    tick(299);
    expect(searchChange).not.toHaveBeenCalled();

    tick(1);
    expect(searchChange).toHaveBeenCalledOnceWith('gift');
  }));

  it('updates the control when its value input changes', () => {
    fixture.componentRef.setInput('value', 'existing');
    fixture.detectChanges();

    expect(component.searchControl.value).toBe('existing');
  });
});
