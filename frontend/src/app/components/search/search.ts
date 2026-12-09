import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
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
export class Search implements OnChanges {
  @Input() placeholder = '';
  @Input() value = '';
  @Input() inputId = 'search-input';
  @Output() searchChange = new EventEmitter<string>();

  readonly searchControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((value) => this.searchChange.emit(value));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value'] && this.searchControl.value !== this.value) {
      this.searchControl.setValue(this.value, { emitEvent: false });
    }
  }
}
