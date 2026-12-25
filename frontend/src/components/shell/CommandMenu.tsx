'use client';

import React from 'react';
import { CommandPalette } from '@xenon-kit/web';
import { ArrowClockwise, Browser, CalendarBlank, GitDiff, House, Plus, SlidersHorizontal, Table } from '@phosphor-icons/react';
import { domainOf } from '@/lib/format';
import { competitorHref } from '@/hooks/useView';
import type { Competitor } from '@/types';

interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  competitors: Competitor[];
  onNavigate: (hash: string) => void;
  onAdd: () => void;
  onCheck: (id: string) => void;
  onOpenSettings: () => void;
}

export function CommandMenu({ open, onOpenChange, competitors, onNavigate, onAdd, onCheck, onOpenSettings }: CommandMenuProps) {
  const run = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };

  const items = [
    { id: 'overview', label: 'Overview', group: 'Go to', icon: <House size={18} />, onSelect: run(() => onNavigate('overview')) },
    { id: 'changes', label: 'Changes', group: 'Go to', icon: <GitDiff size={18} />, onSelect: run(() => onNavigate('changes')) },
    { id: 'compare', label: 'Compare plans and features', group: 'Go to', icon: <Table size={18} />, onSelect: run(() => onNavigate('compare')) },
    { id: 'digest', label: 'Digest', group: 'Go to', icon: <CalendarBlank size={18} />, onSelect: run(() => onNavigate('digest')) },
    ...competitors.map((c) => ({
      id: `open-${c.id}`,
      label: domainOf(c.url),
      group: 'Competitors',
      icon: <Browser size={18} />,
      onSelect: run(() => onNavigate(competitorHref(c.id))),
    })),
    { id: 'add', label: 'Add a competitor', group: 'Actions', icon: <Plus size={18} />, onSelect: run(onAdd) },
    { id: 'settings', label: 'Alert settings', group: 'Actions', icon: <SlidersHorizontal size={18} />, onSelect: run(onOpenSettings) },
    ...competitors.map((c) => ({
      id: `check-${c.id}`,
      label: `Check ${domainOf(c.url)} now`,
      group: 'Actions',
      icon: <ArrowClockwise size={18} />,
      onSelect: run(() => onCheck(c.id)),
    })),
  ];

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      placeholder="Search pages, competitors and actions"
      emptyText="Nothing matches. Try a competitor's name."
      shortcutKey="Ctrl K"
      items={items}
    />
  );
}
