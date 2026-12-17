import { Directive, ElementRef, HostListener, inject } from '@angular/core';

const PLACEHOLDER_IMAGE = 'assets/present-placeholder.svg';

@Directive({
  selector: 'img[appImageFallback]',
  standalone: true,
})
export class AppImageFallbackDirective {
  private readonly image = inject(ElementRef<HTMLImageElement>);

  // התמונה החלופית מונעת תמונה שבורה, והבדיקה מונעת לולאה אם גם קובץ ברירת המחדל נכשל.
  @HostListener('error')
  handleImageError(): void {
    if (this.image.nativeElement.getAttribute('src') === PLACEHOLDER_IMAGE) {
      return;
    }

    this.image.nativeElement.setAttribute('src', PLACEHOLDER_IMAGE);
  }
}
