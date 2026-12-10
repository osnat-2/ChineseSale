import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-admin',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './admin.html',
  styleUrl: './admin.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Admin {
  readonly sections = [
    { title: 'admin.presentTitle', path: '/admin/presents', description: 'admin.presentDescription' },
    { title: 'admin.categoryTitle', path: '/admin/categories', description: 'admin.categoryDescription' },
    { title: 'admin.roleTitle', path: '/admin/roles', description: 'admin.roleDescription' },
    { title: 'admin.userTitle', path: '/admin/users', description: 'admin.userDescription' },
    { title: 'admin.lotteryTitle', path: '/admin/winners', description: 'admin.lotteryDescription' },
    { title: 'admin.purchaseTitle', path: '/admin/purchases', description: 'admin.purchaseDescription' }
  ];
}
