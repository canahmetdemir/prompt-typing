import type { Component } from 'svelte';
import type { ScreenProps } from '../contracts/app.ts';
import type { RouteName } from './route.ts';

type Loader = () => Promise<{ default: Component<ScreenProps> }>;

/** `/` dışındaki ekranlar ayrı parçadır. */
export const lazyScreens: Record<Exclude<RouteName, 'home' | 'not-found'>, Loader> = {
  warmup: () => import('../features/warmup/index.ts'),
  task: () => import('../features/task/index.ts'),
  mark: () => import('../features/mark/index.ts'),
  attempt: () => import('../features/attempt/index.ts'),
  review: () => import('../features/review/index.ts'),
  run: () => import('../features/run/index.ts'),
  history: () => import('../features/history/index.ts'),
  settings: () => import('../features/settings/index.ts'),
  about: () => import('../features/about/index.ts'),
};
