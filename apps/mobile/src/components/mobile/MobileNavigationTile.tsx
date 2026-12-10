import { Link } from 'react-router-dom';
import type { MobileAction } from '../../shell/mobile-navigation.js';
import { MobileIcon } from './MobileIcon.js';

export function MobileNavigationTile({ action }: { action: MobileAction }) {
  return (
    <Link to={action.to} className="mobile-tile">
      <span className="mobile-tile-icon">
        <MobileIcon name={action.icon} />
      </span>
      <span className="mobile-tile-chevron">
        <MobileIcon name="next" />
      </span>
      <span className="mobile-tile-copy">
        <strong>{action.title}</strong>
        <small>{action.detail}</small>
      </span>
    </Link>
  );
}
