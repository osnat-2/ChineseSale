import { EnvironmentProviders } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

// Keep PrimeNG's synthetic animation listeners valid without running visual animations in tests.
export function provideNoopAnimationsForTest(): EnvironmentProviders {
  return provideAnimationsAsync('noop');
}
