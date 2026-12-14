import React from 'react';
import { useI18n } from '../i18n/context';
import type { OutlineItem } from '../types/document';
import { SuiteSideRail, type SuiteSideRailItem } from './SuiteSideRail';

interface OutlineRailProps {
  items: OutlineItem[];
  activeHeadingIndex?: number;
  onSelectHeading: (index: number) => void;
}

export const OutlineRail: React.FC<OutlineRailProps> = ({
  items,
  activeHeadingIndex = -1,
  onSelectHeading,
}) => {
  const { t } = useI18n();

  const railItems: SuiteSideRailItem[] = items.map((item) => ({
    id: item.id,
    badge: `H${item.level}`,
    label: item.text,
    level: item.level,
  }));

  const activeId = items.find((item) => item.index === activeHeadingIndex)?.id ?? null;

  return (
    <SuiteSideRail
      title={t('outline.title')}
      ariaLabel={t('outline.ariaLabel')}
      items={railItems}
      activeId={activeId}
      onSelect={(_id, idx) => {
        const target = items[idx];
        if (target) {
          onSelectHeading(target.index);
        }
      }}
      emptyText={t('outline.empty')}
    />
  );
};
