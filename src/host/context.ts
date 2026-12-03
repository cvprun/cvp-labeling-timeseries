import {createContext, useContext} from 'react';

import type {TimeSeriesEditorHost} from '@/host/host';

export const HostContext = createContext<TimeSeriesEditorHost | null>(null);

/** host 포트. `EditorHostProvider` 밖에서 부르면 던진다. */
export function useHost(): TimeSeriesEditorHost {
  const host = useContext(HostContext);
  if (!host) {
    throw new Error('시계열 편집기는 EditorHostProvider 안에서 그린다.');
  }
  return host;
}
