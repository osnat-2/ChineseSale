Project: Chinese Sale. Angular 20 (standalone, no NgModule) + .NET 10 API.

Frontend rules:

- Forms: typed Reactive Forms only (NonNullableFormBuilder). No ngModel/NgForm, no untyped FormGroup, no `!`.
- DI: inject() only. No constructor injection.
- Template state: signal(); derived: computed(). No getters that filter/sort.
- Smart components: ChangeDetectionStrategy.OnPush.
- subscribe: takeUntilDestroyed() or async pipe.
- Templates: @if/@for only.
- Colors: only CSS variables from styles.scss :root. No hex/rgb in component SCSS.
- UI library: PrimeNG only. No Bootstrap.
- API URL: from environment files only.
- No console.log, no commented-out code, no unused imports.
- User-facing text: translate pipe + translations.ts.
- Do not change backend behavior without asking.

Comments (important – the developer is a student who must understand the code):

- Add short comments in English above every non-obvious block: what it does and why.
- Explain each new pattern the first time it appears (e.g. typed form, computed, OnPush, takeUntilDestroyed, custom validator, base class).
- No comments on trivial lines. Keep each comment 1-2 lines.
- At the end of every task, summarize in Hebrew (max 8 lines): what changed, which files, and why.
