import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

describe('App', () => {
  beforeEach(async () => {
    localStorage.setItem('chinese-sale-language', 'en');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), MessageService],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the shared navigation shell', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const brand = compiled.querySelector('.brand') as HTMLAnchorElement;
    expect(brand.textContent).toContain('Chinese');
    expect(brand.getAttribute('href')).toBe('/home');
    expect(compiled.querySelector('a[href="/about"]')?.textContent).toContain('About & Rules');
  });

  it('should render the shared footer', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const footer = compiled.querySelector('.site-footer') as HTMLElement;
    expect(footer.textContent).toContain(`${new Date().getFullYear()} Chinese Sale.`);
    expect(footer.textContent).toContain('All rights reserved.');
    expect(compiled.querySelector('.footer-copyright')?.textContent).toBe('©');
  });
});
