import { NgModule } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';

@NgModule({
  imports: [ButtonDirective, InputText, Textarea],
  exports: [ButtonDirective, InputText, Textarea],
})
export class PrimeUiModule {}
