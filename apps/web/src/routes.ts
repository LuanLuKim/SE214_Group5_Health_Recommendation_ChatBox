import { moduleIdSchema, type ModuleId } from '@health/contracts';

export type View =
  | ModuleId
  | 'home'
  | 'register'
  | 'login'
  | 'forgot-password'
  | 'facilities'
  | 'admin'
  | 'admin-users'
  | 'admin-statistics'
  | 'admin-audit'
  | 'expert'
  | 'expert-content'
  | 'expert-review'
  | 'expert-rules';

export function resolveView(hash: string): View {
  const route = hash.slice(1).split('?')[0];
  switch (route) {
    case 'register':
    case 'login':
    case 'forgot-password':
    case 'home':
    case 'admin':
    case 'admin/users':
      return route === 'admin/users' ? 'admin-users' : route;
    case 'overview':
    case '':
      return 'home';
    case 'health':
      return new URLSearchParams(hash.split('?')[1] ?? '').get('view') === 'statistics'
        ? 'admin-statistics'
        : 'health';
    case 'admin/statistics':
      return 'admin-statistics';
    case 'admin/audit':
      return 'admin-audit';
    case 'expert':
      return route;
    case 'expert/content':
      return 'expert-content';
    case 'expert/review':
    case 'expert/reviews':
      return 'expert-review';
    case 'expert/rules':
      return 'expert-rules';
  }
  if (
    route === 'knowledge' &&
    new URLSearchParams(hash.split('?')[1] ?? '').get('tab') === 'authoring'
  )
    return 'expert-content';
  if (
    route === 'knowledge' &&
    new URLSearchParams(hash.split('?')[1] ?? '').get('tab') === 'facilities'
  ) {
    return 'facilities';
  }
  const parsed = moduleIdSchema.safeParse(route);
  return parsed.success ? parsed.data : 'home';
}

export function isCustomerView(view: View): boolean {
  return (
    view === 'home' ||
    view === 'knowledge' ||
    view === 'facilities' ||
    view === 'health' ||
    view === 'chat' ||
    view === 'lifestyle' ||
    view === 'accounts'
  );
}

export function requiresCustomerSession(view: View): boolean {
  return view === 'health' || view === 'chat' || view === 'lifestyle' || view === 'accounts';
}

export function canAccessCustomerView(view: View, hasSession: boolean): boolean {
  return !requiresCustomerSession(view) || hasSession;
}

export function canUsePersonalWorkspace(view: View, roles: readonly string[]): boolean {
  if (view !== 'home' && (!requiresCustomerSession(view) || view === 'accounts')) return true;
  return roles.includes('USER') && roleLandingView(roles) === 'home';
}

export function requiredBackOfficeRole(view: View): 'ADMIN' | 'CONTENT_EXPERT' | null {
  if (
    view === 'admin' ||
    view === 'admin-users' ||
    view === 'admin-statistics' ||
    view === 'admin-audit'
  ) {
    return 'ADMIN';
  }
  if (
    view === 'expert' ||
    view === 'expert-content' ||
    view === 'expert-rules' ||
    view === 'expert-review'
  ) {
    return 'CONTENT_EXPERT';
  }
  return null;
}

export function requiresSession(view: View): boolean {
  return requiresCustomerSession(view) || requiredBackOfficeRole(view) !== null;
}

// Registration needs a session check, but guests must be allowed to stay.
export function checksSession(view: View): boolean {
  return view === 'register' || view === 'home' || requiresSession(view);
}

export function roleLandingView(roles: readonly string[]): 'admin' | 'expert' | 'home' {
  if (roles.includes('ADMIN')) return 'admin';
  if (roles.includes('CONTENT_EXPERT')) return 'expert';
  return 'home';
}

export function afterLogin(roles: readonly string[], hash: string): View {
  const landing = roleLandingView(roles);
  if (landing !== 'home' || !roles.includes('USER')) return landing;
  if (hash === '#login?next=chat') return 'chat';
  if (hash === '#login?next=health') return 'health';
  return landing;
}
