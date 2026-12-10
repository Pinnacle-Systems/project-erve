import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function MobileTransactionCard({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="mobile-transaction-card">
      {children}
    </Link>
  );
}
