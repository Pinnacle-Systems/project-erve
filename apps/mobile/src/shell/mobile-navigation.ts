import type { Role } from '@erve/types';

export interface MobileAction {
  id: string;
  title: string;
  detail: string;
  to: string;
  icon: string;
}

export function homeActions(roles: readonly Role[]): MobileAction[] {
  const actions: MobileAction[] = [];
  if (roles.includes('DISTRIBUTOR') && roles.every(role => role === 'DISTRIBUTOR')) {
    actions.push(
      { id: 'sales', title: 'Report Sales', detail: 'Record actual sales', to: '/distributor/sales', icon: 'quantity' },
      { id: 'returns', title: 'Request Return', detail: 'Submit a return request', to: '/distributor/returns', icon: 'retry' },
      { id: 'inventory', title: 'Store Inventory', detail: 'Browse stock by Style', to: '/distributor/inventory', icon: 'production' },
      { id: 'history', title: 'Transaction History', detail: 'Sales and return status', to: '/distributor/history', icon: 'jobs' },
    );
  }
  if (roles.includes('FACTORY_USER')) {
    actions.push(
      {
        id: 'assigned',
        title: 'Assigned jobs',
        detail: 'Your factory work',
        to: '/factory-tasks',
        icon: 'jobs',
      },
      {
        id: 'production',
        title: 'Production',
        detail: 'Stages and progress',
        to: '/factory-tasks?section=production',
        icon: 'production',
      },
      {
        id: 'prepared',
        title: 'Prepared quantities',
        detail: 'Choose a job to review',
        to: '/factory-tasks?section=prepared',
        icon: 'quantity',
      },
      {
        id: 'factory-quality',
        title: 'Quality status',
        detail: 'Gates and outcomes',
        to: '/factory-tasks?section=quality',
        icon: 'quality',
      },
    );
  }
  if (roles.includes('ADMIN') || roles.includes('MERCHANDISER')) {
    actions.push({
      id: 'jobs',
      title: 'Job Orders',
      detail: 'Active production work',
      to: '/job-orders',
      icon: 'jobs',
    });
  }
  if (roles.includes('ADMIN') || roles.includes('QA_USER')) {
    if (roles.includes('ADMIN')) {
      actions.push(
        {
          id: 'qa',
          title: 'QA work',
          detail: 'Activities and outcomes',
          to: '/qa',
          icon: 'quality',
        },
        {
          id: 'exceptions',
          title: 'Production exceptions',
          detail: 'Delayed active Job Orders',
          to: '/job-orders?delayed=true',
          icon: 'production',
        },
      );
    }
    if (roles.includes('QA_USER')) {
      const activities = [
        ['sample', 'PP Sample', 'SAMPLE'],
        ['ppm', 'PPM', 'PPM'],
        ['inline', 'Inline QA', 'INLINE'],
        ['final', 'Final QA', 'FINAL'],
      ] as const;
      for (const [id, title, formCode] of activities) {
        actions.push({
          id,
          title,
          detail: 'Find quality activities',
          to: `/qa?formCode=${encodeURIComponent(formCode)}`,
          icon: 'quality',
        });
      }
    }
    actions.push({
      id: 'reinspection',
      title: 'Reinspection',
      detail: 'Correction handoff',
      to: '/factory-rework',
      icon: 'retry',
    });
  }
  if (roles.includes('MERCHANDISER')) {
    actions.push({
      id: 'visibility',
      title: 'Production & quality',
      detail: 'Review Job Order details',
      to: '/qa',
      icon: 'quality',
    });
  }
  return actions;
}

export function secondaryNavigation(roles: readonly Role[]): { to: string; title: string } | null {
  if (roles.includes('DISTRIBUTOR') && roles.every(role => role === 'DISTRIBUTOR'))
    return { to: '/distributor/history', title: 'History' };
  if (roles.includes('ADMIN')) return { to: '/work', title: 'Operations' };
  if (roles.includes('FACTORY_USER') || roles.includes('QA_USER'))
    return { to: '/work', title: 'My Work' };
  if (roles.includes('MERCHANDISER')) return { to: '/job-orders', title: 'Job Orders' };
  return null;
}

export function screenContext(path: string, roles: readonly Role[] = []) {
  if (path === '/distributor/sales' || path === '/distributor/returns') {
    return { focused: true, title: path.endsWith('/sales') ? 'Report Sales' : 'Request Return', back: '/dashboard' };
  }
  const details = [
    ['/distributor/history/', 'Transaction details', '/distributor/history'],
    ['/quality-work/', 'Quality activity', '/qa'],
    ['/factory-tasks/', 'Production task', '/factory-tasks'],
    ['/job-orders/', 'Job Order', '/job-orders'],
    ['/quality-executions/', 'Quality execution', '/qa'],
    ['/qa/', 'QA inspection', '/qa'],
  ] as const;
  const detail = details.find(([prefix]) => path.startsWith(prefix));
  if (detail)
    return {
      focused: true,
      title: detail[1],
      back:
        detail[2] === '/qa' &&
        roles.includes('MERCHANDISER') &&
        !roles.some((role) => role === 'ADMIN' || role === 'QA_USER')
          ? '/job-orders'
          : detail[2],
    };
  const titles: Record<string, string> = {
    '/dashboard': 'Home',
    '/distributor/history': 'History',
    '/distributor/inventory': 'Store Inventory',
    '/work': 'My Work',
    '/factory-tasks': 'Assigned jobs',
    '/job-orders': 'Job Orders',
    '/qa': 'QA Work',
    '/factory-rework': 'Reinspection',
  };
  return {
    focused: false,
    title: titles[path] ?? 'ERVE',
    back: path === '/dashboard' ? null : '/dashboard',
  };
}
