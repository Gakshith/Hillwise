import type { PlannedRoute } from '@/lib/types';

let current: PlannedRoute | null = null;

export function setActiveRoute(route: PlannedRoute): void {
  current = route;
}

export function getActiveRoute(): PlannedRoute | null {
  return current;
}

export function clearActiveRoute(): void {
  current = null;
}
