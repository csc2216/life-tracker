import type { Settings } from '../db/types';

export const DEFAULT_EXERCISE_ICONS: Record<string, string> = {
  跑步: '🏃',
  重訓: '🏋️',
  游泳: '🏊',
  騎車: '🚴',
  走路: '🚶',
  瑜伽: '🧘',
};
/** a type the user added without picking an icon */
export const FALLBACK_EXERCISE_ICON = '💪';
/** an exercise logged without choosing a type */
export const UNTYPED_EXERCISE_ICON = '❔';

/** Choices offered in Settings (any emoji can also be typed in). */
export const EXERCISE_ICON_CHOICES = [
  '🏃', '🏋️', '🏊', '🚴', '🚶', '🧘', '💪', '🤸', '⛹️', '🏀', '⚽', '🏸',
  '🎾', '🏓', '🏐', '⚾', '🥊', '🧗', '🥾', '⛷️', '🏂', '🛹', '💃', '🤾',
  '🚣', '🏄', '⛳', '🥋', '🤺', '🧎', '🔥', '❤️',
];

export function exerciseIcon(type: string | undefined, settings: Pick<Settings, 'exerciseIcons'>): string {
  if (!type) return UNTYPED_EXERCISE_ICON;
  return settings.exerciseIcons?.[type] ?? DEFAULT_EXERCISE_ICONS[type] ?? FALLBACK_EXERCISE_ICON;
}
