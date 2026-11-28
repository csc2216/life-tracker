import { expect, it } from 'vitest';
import { exerciseIcon } from './exerciseIcons';

it('custom icon > default > fallback; untyped has its own', () => {
  expect(exerciseIcon('跑步', {})).toBe('🏃');
  expect(exerciseIcon('跑步', { exerciseIcons: { 跑步: '🔥' } })).toBe('🔥');
  expect(exerciseIcon('攀岩', {})).toBe('💪');
  expect(exerciseIcon(undefined, {})).toBe('❔');
});
