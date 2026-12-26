import type { GoalStatus } from '../../engine/goals';
import { theme } from '../../ui/theme';

export const STATUS: Record<GoalStatus, [string, string]> = {
  done: ['Done', theme.colors.positive], ahead: ['Ahead', theme.colors.positive], on_track: ['On track', theme.colors.positive],
  at_risk: ['At risk', theme.colors.warning], paused: ['Paused', theme.colors.muted],
};
