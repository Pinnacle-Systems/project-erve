import { describe, expect, it } from 'vitest';
import { homeActions, secondaryNavigation, screenContext } from './mobile-navigation.js';

describe('mobile navigation policy', () => {
  it('uses pinned form codes for renamed quality activities', () => {
    expect(homeActions(['QA_USER']).find(action=>action.id==='ppm')?.to).toBe('/qa?formCode=PPM');
    expect(homeActions(['QA_USER']).find(action=>action.id==='sample')?.to).toBe('/qa?formCode=SAMPLE');
  });
  it('returns a read-only Merchandiser execution to supported Job Order discovery', () => {
    expect(screenContext('/quality-executions/read-only', ['MERCHANDISER']).back).toBe(
      '/job-orders',
    );
  });
  it('retains the union of individual role actions for combined identities', () => {
    const roles = ['ADMIN', 'QA_USER', 'MERCHANDISER', 'FACTORY_USER'] as const;
    const expected = new Set(
      roles.flatMap((role) => homeActions([role]).map((action) => action.id)),
    );
    expect(new Set(homeActions(roles).map((action) => action.id))).toEqual(expected);
  });
  it('keeps Merchandiser discovery inside authorized job orders', () => {
    const actions = homeActions(['MERCHANDISER']);
    expect(actions.map((a) => a.title)).toEqual(['Job Orders', 'Production & quality']);
    expect(actions.map((a) => a.to)).toEqual(['/job-orders', '/qa']);
    expect(secondaryNavigation(['MERCHANDISER'])).toEqual({
      to: '/job-orders',
      title: 'Job Orders',
    });
  });
  it('composes multiple roles once without broadening factory access', () => {
    const actions = homeActions(['FACTORY_USER', 'QA_USER', 'ADMIN', 'MERCHANDISER']);
    expect(new Set(actions.map((a) => a.id)).size).toBe(actions.length);
    expect(actions.filter((a) => a.title === 'Job Orders')).toHaveLength(1);
    expect(homeActions(['FACTORY_USER']).every((a) => a.to.startsWith('/factory-tasks'))).toBe(
      true,
    );
    expect(secondaryNavigation(['FACTORY_USER', 'QA_USER'])?.to).toBe('/work');
    expect(secondaryNavigation(['ADMIN'])?.title).toBe('Operations');
  });
  it('opens Distributor work from Home and keeps transaction entry focused', () => {
    expect(homeActions(['DISTRIBUTOR']).map(action => action.to)).toEqual([
      '/distributor/sales', '/distributor/returns', '/distributor/inventory', '/distributor/history',
    ]);
    expect(secondaryNavigation(['DISTRIBUTOR'])).toEqual({ to: '/distributor/history', title: 'History' });
    expect(screenContext('/distributor/sales').focused).toBe(true);
    expect(screenContext('/distributor/returns').focused).toBe(true);
    expect(screenContext('/distributor/history').focused).toBe(false);
  });
  it('exposes no inactive workflow for deferred roles', () => {
    for (const role of ['ACCOUNTANT', 'SENIOR_MANAGEMENT'] as const) {
      expect(homeActions([role])).toEqual([]);
      expect(secondaryNavigation([role])).toBeNull();
    }
  });
  it('focuses operational details and returns to an explicit parent', () => {
    expect(screenContext('/factory-tasks/abc')).toMatchObject({
      focused: true,
      back: '/factory-tasks',
    });
    expect(screenContext('/job-orders/abc')).toMatchObject({ focused: true, back: '/job-orders' });
    expect(screenContext('/quality-executions/abc')).toMatchObject({ focused: true, back: '/qa' });
    expect(screenContext('/qa')).toMatchObject({ focused: false, title: 'QA Work' });
  });
});
