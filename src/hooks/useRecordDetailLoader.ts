import { useCallback, useRef, useState } from "react";

export interface UseRecordDetailLoaderResult<T, Id extends string | number> {
  isOpen: boolean;
  selectedId: Id | null;
  data: T | null;
  isLoading: boolean;
  error: string | null;
  openById: (id: Id) => void;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
  close: () => void;
  retry: () => void;
}

/**
 * Loads record details by ID into a CustomPanel while managing loading,
 * empty, error, and stale-request cancellation states cleanly.
 */
export function useRecordDetailLoader<T, Id extends string | number = string>(
  fetcher: (id: Id) => Promise<T | null>
): UseRecordDetailLoaderResult<T, Id> {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const requestSeqRef = useRef(0);
  const selectedIdRef = useRef<Id | null>(null);

  const runFetch = useCallback(async (id: Id) => {
    const requestSeq = ++requestSeqRef.current;
    setIsOpen(true);
    setSelectedId(id);
    selectedIdRef.current = id;
    setIsLoading(true);
    setError(null);
    setData(null);

    try {
      const result = await fetcherRef.current(id);
      if (requestSeqRef.current !== requestSeq) return;
      setData(result ?? null);
    } catch (err) {
      if (requestSeqRef.current !== requestSeq) return;
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Unable to load record details. Please try again.";
      setError(message);
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setIsLoading(false);
      }
    }
  }, []);

  const openById = useCallback(
    (id: Id) => {
      void runFetch(id);
    },
    [runFetch]
  );

  const retry = useCallback(() => {
    if (selectedIdRef.current !== null) {
      void runFetch(selectedIdRef.current);
    }
  }, [runFetch]);

  const close = useCallback(() => {
    requestSeqRef.current += 1;
    selectedIdRef.current = null;
    setIsOpen(false);
    setSelectedId(null);
    setData(null);
    setIsLoading(false);
    setError(null);
  }, []);

  return {
    isOpen,
    selectedId,
    data,
    isLoading,
    error,
    openById,
    setData,
    close,
    retry,
  };
}
