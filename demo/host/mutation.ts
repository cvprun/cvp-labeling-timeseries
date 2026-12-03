import {useMemo} from 'react';

import type {HostMutation} from '@cvprun/labeling-timeseries';

/**
 * 메모리에서 바로 끝나는 변경을 host 포트의 `HostMutation` 꼴로 감싼다. 기다릴 것이 없어 `isPending` 은 늘
 * 거짓이다. `fn` 이 던지면 `mutateAsync` 가 거절된다.
 */
export function useMemoryMutation<V, R>(fn: (vars: V) => R): HostMutation<V, R> {
  return useMemo(
    () => ({
      mutate(vars: V) {
        try {
          fn(vars);
        } catch (err) {
          console.error(err);
        }
      },
      mutateAsync: async (vars: V) => fn(vars),
      isPending: false,
    }),
    [fn]
  );
}
