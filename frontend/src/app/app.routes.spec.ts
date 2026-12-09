import { routes } from './app.routes';

describe('routes', () => {
  it('redirects the legacy admin routes to their management pages', () => {
    expect(routes.find((route) => route.path === 'present')?.redirectTo).toBe('admin/presents');
    expect(routes.find((route) => route.path === 'donor')?.redirectTo).toBe('admin/donors');
  });

  it('loads the public about page and a lazy not-found page', () => {
    expect(routes.find((route) => route.path === 'about')?.loadComponent).toBeDefined();
    expect(routes[routes.length - 1].path).toBe('**');
    expect(routes[routes.length - 1].loadComponent).toBeDefined();
  });
});
