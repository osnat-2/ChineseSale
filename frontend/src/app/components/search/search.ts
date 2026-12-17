import { Component, DestroyRef, effect, inject, input, model, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { InputTextModule } from 'primeng/inputtext';

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [ReactiveFormsModule, InputTextModule],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search {
  readonly placeholder = input('');
  readonly value = model('');
  readonly inputId = input('search-input');
  readonly searchChange = output<string>();
  readonly searchControl = new FormControl('', { nonNullable: true });
  private readonly destroyRef = inject(DestroyRef);

  // Keep the reactive control synchronized when a parent changes the model value.
  private readonly syncControlFromValue = effect(() => {
    const value = this.value();
    if (this.searchControl.value !== value) {
      this.searchControl.setValue(value, { emitEvent: false });
    }
  });

  private readonly emitDebouncedChanges = this.searchControl.valueChanges
    .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
    .subscribe((value) => {
      this.value.set(value);
      this.searchChange.emit(value);
    });
}
