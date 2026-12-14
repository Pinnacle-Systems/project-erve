import type { AuthUser } from '@erve/types';
import { homeActions, secondaryNavigation } from '../shell/mobile-navigation.js';
import { MobileNavigationTile } from '../components/mobile/MobileNavigationTile.js';
import { MobileState } from '../components/mobile/MobileState.js';

export function DashboardPage({
  user,
  workspace = false,
}: {
  user: AuthUser;
  workspace?: boolean;
}) {
  const actions = homeActions(user.roles);
  const title = workspace ? (secondaryNavigation(user.roles)?.title ?? 'My Work') : 'Home';
  return (
    <main className="mobile-home bg-background text-foreground">
      <div className="mobile-workspace-line">
        <h1>{title}</h1>
        <span>{user.name}</span>
      </div>
      {actions.length ? (
        <>
          <div className="mobile-attention">
            <span aria-hidden="true" className="mobile-attention-dot" />
            <p className="text-muted-foreground">Choose your next task</p>
          </div>
          <section aria-label="Available work" className="mobile-home-tiles">
            {actions.map((action) => (
              <MobileNavigationTile key={action.id} action={action} />
            ))}
          </section>
        </>
      ) : (
        <MobileState title="No mobile operational work assigned" kind="locked">
          Your current workflows are available in the web application. Use the account menu for your
          profile and appearance.
        </MobileState>
      )}
    </main>
  );
}
