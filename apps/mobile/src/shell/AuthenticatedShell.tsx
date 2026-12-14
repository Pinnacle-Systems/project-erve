import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AccountMenu } from './AccountMenu.js';
import { useAuth } from '../auth/AuthContext.js';
import { BiometricEnrollmentOffer } from './BiometricEnrollmentOffer.js';
import { screenContext, secondaryNavigation } from './mobile-navigation.js';
import { MobileIcon } from '../components/mobile/MobileIcon.js';
import { FocusedTransactionLayout } from './FocusedTransactionLayout.js';
import erveLogo from '../../branding/erve-logo.png';

export function AuthenticatedShell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const screen = screenContext(pathname, user?.roles ?? []);
  const secondary = secondaryNavigation(user?.roles ?? []);
  const title = pathname === '/work' ? (secondary?.title ?? screen.title) : screen.title;
  const content = (
    <>
      <header className="mobile-app-header">
        {screen.back ? (
          <Link
            to={screen.back}
            className="mobile-icon-button"
            aria-label={`Back to ${screen.back === '/dashboard' ? 'Home' : screen.back === '/distributor/history' ? 'History' : screen.back === '/qa' ? 'QA Work' : screen.back === '/factory-tasks' ? 'assigned jobs' : 'Job Orders'}`}
          >
            <MobileIcon name="back" />
          </Link>
        ) : (
          <Link to="/dashboard" className="mobile-brand" aria-label="ERVE Home">
            <img src={erveLogo} alt="ERVE India" />
          </Link>
        )}
        <span className="mobile-screen-title">{title}</span>
        <AccountMenu />
      </header>
      <BiometricEnrollmentOffer />
      <div
        className="mobile-content min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
        key={user?.id + ':' + pathname}
      >
        <Outlet />
      </div>
      {!screen.focused && (
        <nav className="mobile-bottom-nav" aria-label="Main navigation">
          <NavLink to="/dashboard">
            <MobileIcon name="home" />
            <span>Home</span>
          </NavLink>
          {secondary && (
            <NavLink
              to={secondary.to}
              className={({ isActive }) =>
                isActive || (secondary.to !== '/distributor/history' && pathname !== '/dashboard' && pathname !== '/work') ? 'active' : ''
              }
            >
              <MobileIcon name="jobs" />
              <span>{secondary.title}</span>
            </NavLink>
          )}
        </nav>
      )}
    </>
  );
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden mobile-shell">
      {screen.focused ? (
        <FocusedTransactionLayout key={pathname}>{content}</FocusedTransactionLayout>
      ) : (
        content
      )}
    </div>
  );
}

AuthenticatedShell.displayName = 'AuthenticatedShell';
