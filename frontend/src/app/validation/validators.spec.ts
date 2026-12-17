import { FormControl } from '@angular/forms';
import { notBlank, uniqueName } from './validators';

describe('shared form validators', () => {
  it('rejects whitespace-only values and accepts text surrounded by whitespace', () => {
    const blank = new FormControl(' \t\n', { nonNullable: true, validators: [notBlank] });
    const text = new FormControl(' Gift ', { nonNullable: true, validators: [notBlank] });

    expect(blank.errors).toEqual({ notBlank: true });
    expect(text.errors).toBeNull();
  });

  it('matches existing names without regard to case or whitespace', () => {
    const control = new FormControl('g i f t basket', {
      nonNullable: true,
      validators: [uniqueName(() => ['Gift Basket'])],
    });

    expect(control.errors).toEqual({ uniqueName: true });
  });

  it('ignores only the current record while still detecting another duplicate', () => {
    const names = ['Gift Basket', 'giftbasket'];
    const control = new FormControl(' GIFT BASKET ', {
      nonNullable: true,
      validators: [uniqueName(() => names, () => 'Gift Basket')],
    });

    expect(control.errors).toEqual({ uniqueName: true });
  });

  it('allows the current record name during an edit', () => {
    const control = new FormControl(' GIFT BASKET ', {
      nonNullable: true,
      validators: [uniqueName(() => ['Gift Basket'], () => 'Gift Basket')],
    });

    expect(control.errors).toBeNull();
  });
});
