import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from './services/authService/auth-service';
import { PresentService } from './services/presentService/present-service';
import { RoleService } from './services/roleService/role-service';
import { UserManagementService } from './services/userManagementService/user-management-service';
import { UserManagement } from './components/management/user-management/user-management';
import { routes } from './app.routes';

describe('routes', () => {
  beforeEach(() => {
    // מאתחלים את הגדרות הניתוב האמיתיות עם משתמש מנהל לבדיקת היעד המוגן.
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: { isAdmin: () => true } },
        { provide: UserManagementService, useValue: { getAllUsers: () => of({ success: true, data: [] }) } },
        { provide: RoleService, useValue: { getAllRoles: () => of({ success: true, data: [] }) } },
        { provide: PresentService, useValue: { getAllPresents: () => of({ success: true, data: [] }) } },
      ],
    });
  });

  it('redirects the legacy admin routes to their management pages', () => {
    expect(routes.find((route) => route.path === 'present')?.redirectTo).toBe('admin/presents');
    expect(routes.find((route) => route.path === 'donor')?.redirectTo).toBeDefined();
    expect(routes.find((route) => route.path === 'admin/donors')?.redirectTo).toBeDefined();
  });

  it('keeps redirect routes free of incompatible route configuration', () => {
    const collectRoutes = (routeConfig: Routes): Routes =>
      routeConfig.flatMap((route) => [route, ...(route.children ? collectRoutes(route.children) : [])]);
    const redirectRoutes = collectRoutes(routes).filter((route) => route.redirectTo !== undefined);
    for (const route of redirectRoutes) {
      const description = `Redirect route '${route.path}'`;
      expect(route.canActivate).withContext(description).toBeUndefined();
      expect(route.canActivateChild).withContext(description).toBeUndefined();
      expect(route.canDeactivate).withContext(description).toBeUndefined();
      expect(route.canMatch).withContext(description).toBeUndefined();
      expect(route.component).withContext(description).toBeUndefined();
      expect(route.loadComponent).withContext(description).toBeUndefined();
      expect(route.children).withContext(description).toBeUndefined();
      expect(route.loadChildren).withContext(description).toBeUndefined();
      expect(route.resolve).withContext(description).toBeUndefined();
    }
  });

  it('redirects /admin/donors to the donor-filtered users route', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/donors', UserManagement);
    expect(TestBed.inject(Router).url).toBe('/admin/users?role=donor');
  });

  it('redirects /donor to the donor-filtered users route', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/donor', UserManagement);
    expect(TestBed.inject(Router).url).toBe('/admin/users?role=donor');
  });

  it('loads the public about page and a lazy not-found page', () => {
    expect(routes.find((route) => route.path === 'about')?.loadComponent).toBeDefined();
    expect(routes[routes.length - 1].path).toBe('**');
    expect(routes[routes.length - 1].loadComponent).toBeDefined();
  });
});
