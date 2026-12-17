import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppImageFallbackDirective } from './app-image-fallback.directive';

@Component({
  standalone: true,
  imports: [AppImageFallbackDirective],
  template: '<img src="missing-image.png" appImageFallback>',
})
class ImageFallbackHost {}

describe('AppImageFallbackDirective', () => {
  let fixture: ComponentFixture<ImageFallbackHost>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImageFallbackHost],
    }).compileComponents();
    fixture = TestBed.createComponent(ImageFallbackHost);
    fixture.detectChanges();
  });

  it('uses the placeholder when an image fails and does not reassign it on another error', () => {
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;

    image.dispatchEvent(new Event('error'));
    expect(image.getAttribute('src')).toBe('assets/present-placeholder.svg');

    image.dispatchEvent(new Event('error'));
    expect(image.getAttribute('src')).toBe('assets/present-placeholder.svg');
  });
});
