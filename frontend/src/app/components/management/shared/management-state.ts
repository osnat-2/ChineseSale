import { computed, signal } from '@angular/core';

export interface ManagementStateOptions<T> {
  matchesSearch: (item: T, normalizedQuery: string) => boolean;
  matchesAdditionalFilters?: (item: T) => boolean;
}

// העזר מרכז אותות תצוגה משותפים ומשאיר פעולות טופס ושרת ברכיב; מסנן נוסף יכול לקרוא signals של המסך.
export function createManagementState<T>(options: ManagementStateOptions<T>) {
  const items = signal<T[]>([]);
  const searchTerm = signal('');
  const loading = signal(false);
  const saving = signal(false);
  const formOpen = signal(false);
  const editingId = signal<number | null>(null);
  const deleteConfirmationId = signal<number | null>(null);
  const loadError = signal('');
  const actionError = signal('');
  const actionSuccess = signal('');

  const filteredItems = computed(() => {
    const query = searchTerm().trim().toLocaleLowerCase();
    return items().filter((item) =>
      (!query || options.matchesSearch(item, query)) &&
      (!options.matchesAdditionalFilters || options.matchesAdditionalFilters(item))
    );
  });

  const clearMessages = (): void => {
    actionError.set('');
    actionSuccess.set('');
    deleteConfirmationId.set(null);
  };

  const beginForm = (id: number | null): void => {
    editingId.set(id);
    clearMessages();
    formOpen.set(true);
  };

  const closeForm = (): boolean => {
    if (saving()) {
      return false;
    }
    formOpen.set(false);
    editingId.set(null);
    return true;
  };

  const requestDelete = (id: number): void => {
    actionError.set('');
    actionSuccess.set('');
    deleteConfirmationId.set(id);
  };

  const cancelDelete = (): boolean => {
    if (saving()) {
      return false;
    }
    deleteConfirmationId.set(null);
    return true;
  };

  return {
    items,
    searchTerm,
    filteredItems,
    loading,
    saving,
    formOpen,
    editingId,
    deleteConfirmationId,
    loadError,
    actionError,
    actionSuccess,
    clearMessages,
    beginForm,
    closeForm,
    requestDelete,
    cancelDelete,
  };
}
