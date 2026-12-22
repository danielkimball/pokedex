/** What the lens says when tapped. Each screen can set its own line while it is open. */

import { useEffect } from 'react';

let line: (() => string) | null = null;
export const lensLine = () => line?.() ?? null;

export function useLensLine(say: () => string): void {
  useEffect(() => {
    line = say;
    return () => { if (line === say) line = null; };
  }, [say]);
}
