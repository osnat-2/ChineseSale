import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimationsForTest } from '../../../testing/animation-providers';
import { ManagementDialogComponent, ManagementDialogRole } from './management-dialog';

@Component({
  imports: [ManagementDialogComponent],
  template: `
    <app-management-dialog
      [titleKey]="titleKey"
      [titleId]="titleId"
      [descriptionId]="descriptionId"
      [role]="role"
      [busy]="busy"
      (dismiss)="dismissed = true">
      <p id="dialog-description">Projected content</p>
    </app-management-dialog>
  `,
})
class TestHost {
  titleKey = 'management.donorTitle';
  titleId = 'dialog-title';
  descriptionId: string | null = 'dialog-description';
  role: ManagementDialogRole = 'dialog';
  busy = false;
  dismissed = false;
}

describe('ManagementDialogComponent', () => {
  let fixture: ComponentFixture<TestHost>;
  let host: TestHost;

  beforeEach(async () => {
    window.localStorage.setItem('chinese-sale-language', 'en');
    await TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [provideNoopAnimationsForTest()],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenRenderingDone();
  });

  afterEach(() => window.localStorage.removeItem('chinese-sale-language'));

  it('renders the requested dialog semantics and projected content', () => {
    const dialog = fixture.nativeElement.querySelector('.management-modal') as HTMLElement;

    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('dialog-title');
    expect(dialog.getAttribute('aria-describedby')).toBe('dialog-description');
    expect(dialog.querySelector('#dialog-title')?.textContent).toContain('Donor management');
    expect(dialog.querySelector('#dialog-description')?.textContent).toContain('Projected content');
  });

  it('emits dismiss from the close button and Escape when idle', async () => {
    const button = fixture.nativeElement.querySelector('.management-modal-close') as HTMLButtonElement;
    const dialogComponent = fixture.debugElement.query(By.directive(ManagementDialogComponent))
      .componentInstance as ManagementDialogComponent;
    button.click();
    fixture.detectChanges();
    expect(dialogComponent.dialogVisible()).toBeFalse();
    await fixture.whenRenderingDone();
    expect(host.dismissed).toBe(true);

    host.dismissed = false;
    dialogComponent.dialogVisible.set(true);
    fixture.detectChanges();
    await fixture.whenRenderingDone();
    const dialog = fixture.nativeElement.querySelector('.management-modal') as HTMLElement;
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.dismissed).toBe(true);
  });

  it('does not emit dismiss while busy', () => {
    host.busy = true;
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('.management-modal-close') as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    const dialog = fixture.nativeElement.querySelector('.management-modal') as HTMLElement;
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.dismissed).toBe(false);
  });

  it('supports alertdialog semantics', () => {
    host.role = 'alertdialog';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.management-modal')?.getAttribute('role')).toBe('alertdialog');
  });
});
