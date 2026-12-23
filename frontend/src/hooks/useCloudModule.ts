import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WorkspaceModuleResponse } from '../api/workspace';
import {
  changeModule,
  getModuleStatus,
  loadModule,
  peekModule,
  subscribeModules,
} from '../utils/cloudModules';

export function useCloudModule<T>(moduleKey: string, defaultValue: T) {
  const { data: serverResp, isLoading } = useQuery<WorkspaceModuleResponse<T>>({
    queryKey: ['workspace', moduleKey],
    queryFn: () => loadModule<T>(moduleKey),
    staleTime: 60_000,
  });
  const status = useSyncExternalStore(subscribeModules, getModuleStatus);

  const data: T =
    (serverResp ? serverResp.data : peekModule<T>(moduleKey)) ?? defaultValue;
  const dataRef = useRef<T>(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const setData = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const prev = dataRef.current;
      const next =
        typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater;
      dataRef.current = next;
      changeModule(moduleKey, prev, next);
    },
    [moduleKey]
  );

  return {
    data,
    setData,
    isLoading,
    /** True until the server has every change. */
    syncing: status.unsaved.has(moduleKey),
    updatedAt: serverResp?.updatedAt ?? null,
  };
}
