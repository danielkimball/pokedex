import type { MouseEvent } from 'react';
import type { OwnedMon } from '../../state/collection';
import type { ViewerState } from './CardViewer';

/** What the viewer needs to grow the tapped card and swipe through its neighbours. */
export function cardState(e: MouseEvent, mons: OwnedMon[]): ViewerState {
  const { left, top, width } = e.currentTarget.querySelector('.binder__card')!.getBoundingClientRect();
  return { ids: mons.map(m => m.id), from: { left, top, width } };
}
