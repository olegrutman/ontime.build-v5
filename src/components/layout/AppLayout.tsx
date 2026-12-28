import { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';

interface AppLayoutProps {
  children: ReactNode;
  title?: string | undefined;
  subtitle?: string | undefined;
  showNewButton?: boolean | undefined;
  onNewClick?: (() => void) | undefined;
  newButtonLabel?: string | undefined;
  fullWidth?: boolean | undefined;
}

export function AppLayout({
  children,
  title,
  subtitle,
  showNewButton,
  onNewClick,
  newButtonLabel,
  fullWidth,
}: AppLayoutProps) {
  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      showNewButton={showNewButton}
      onNewClick={onNewClick}
      newButtonLabel={newButtonLabel}
      fullWidth={fullWidth}
    >
      {children}
    </AppShell>
  );
}
