'use client';

import React from 'react';
import { MagnifyingGlass, Moon, SlidersHorizontal, Sun } from '@phosphor-icons/react';
import { VIEWS, type Route, type View } from '@/hooks/useView';
import { useTheme } from '@/hooks/useTheme';

const LABELS: Record<View, string> = { overview: 'Overview', changes: 'Changes', compare: 'Compare', digest: 'Digest' };

interface TopBarProps {
  view: Route['view'];
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  alertsMenu: React.ReactNode;
}

export function TopBar({ view, onOpenSearch, onOpenSettings, alertsMenu }: TopBarProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="topbar tone">
      <div className="topbar-inner">
        <a href="#overview" className="wordmark">
          Competitor Intelligence
        </a>
        <nav aria-label="Main">
          {VIEWS.map((item) => (
            <a key={item} href={`#${item}`} aria-current={item === view ? 'page' : undefined}>
              {LABELS[item]}
            </a>
          ))}
        </nav>
        <div className="topbar-tools">
          <button type="button" className="icon-btn" onClick={onOpenSearch} aria-label="Search and commands" title="Search and commands (Ctrl K)">
            <MagnifyingGlass size={20} />
          </button>
          {alertsMenu}
          <button type="button" className="icon-btn" onClick={onOpenSettings} aria-label="Alert settings" title="Alert settings (Ctrl I)">
            <SlidersHorizontal size={20} />
          </button>
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label="Switch between light and dark" title="Switch between light and dark">
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
