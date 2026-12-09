import { moduleIdSchema, type ModuleId } from '@health/contracts';

export type View = ModuleId | 'home' | 'overview' | 'register' | 'login' | 'facilities';

export function resolveView(hash: string): View {
  const route = hash.slice(1).split('?')[0];
  if (route === 'register' || route === 'accounts') return 'register';
  if (route === 'login') return 'login';
  if (route === 'overview') return 'overview';
  if (route === 'home') return 'home';
  if (
    route === 'knowledge' &&
    new URLSearchParams(hash.split('?')[1] ?? '').get('tab') === 'facilities'
  ) {
    return 'facilities';
  }
  const parsed = moduleIdSchema.safeParse(route);
  return parsed.success ? parsed.data : 'home';
}
