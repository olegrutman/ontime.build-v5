import { createContext, ReactNode } from 'react';

// Project tools retain their handlers while the sidebar owns desktop placement.
export const SidebarActionsContext = createContext<ReactNode>(null);