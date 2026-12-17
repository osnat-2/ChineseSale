import { signal } from '@angular/core';
import { createManagementState } from './management-state';

describe('createManagementState', () => {
  it('recomputes visible items when search text or an extra filter signal changes', () => {
    const roleFilter = signal('all');
    const state = createManagementState<{ name: string; role: string }>({
      matchesSearch: (item, query) => item.name.toLocaleLowerCase().includes(query),
      matchesAdditionalFilters: (item) => roleFilter() === 'all' || item.role === roleFilter(),
    });
    state.items.set([
      { name: 'Ada', role: 'donor' },
      { name: 'Lin', role: 'user' },
    ]);

    roleFilter.set('donor');
    expect(state.filteredItems()).toEqual([{ name: 'Ada', role: 'donor' }]);

    state.searchTerm.set('LIN');
    expect(state.filteredItems()).toEqual([]);
  });

  it('blocks form and delete dismissal while a request is saving', () => {
    const state = createManagementState<{ name: string }>({
      matchesSearch: (item, query) => item.name.toLocaleLowerCase().includes(query),
    });
    state.beginForm(4);
    state.requestDelete(4);
    state.saving.set(true);

    expect(state.closeForm()).toBeFalse();
    expect(state.cancelDelete()).toBeFalse();
    expect(state.formOpen()).toBeTrue();
    expect(state.deleteConfirmationId()).toBe(4);
  });
});
