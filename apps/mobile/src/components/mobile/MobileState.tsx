import type { ReactNode } from 'react';

export function MobileState({
  title,
  children,
  kind = 'empty',
}: {
  title: string;
  children: ReactNode;
  kind?: 'empty' | 'loading' | 'error' | 'locked';
}) {
  return (
    <section
      className="mobile-state"
      role={kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined}
    >
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 text-sm text-muted-foreground">{children}</div>
    </section>
  );
}
