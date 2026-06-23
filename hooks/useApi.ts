//hooks/useApi.ts

import { useState, useCallback } from 'react';
import { ApiResponse, ApiError, UseApiState, UseApiReturn } from './types';

export default function useApi<T, A extends unknown[]>(
  apiFunction: (...args: A) => Promise<ApiResponse<T>>
): UseApiReturn<T, A> {
  const [state, setState] = useState<UseApiState<T>>({
    data: null,
    loading: false,
    error: null,
    pagination: null,
  });

  const execute = useCallback(
    async (...args: A): Promise<ApiResponse<T> | null> => {
      setState((prevState) => ({ ...prevState, loading: true, error: null, pagination: null }));
      try {
        const response = await apiFunction(...args);
        setState({ data: response.data, loading: false, error: null, pagination: response.pagination || null });
        return response;
      } catch (error: unknown) {
        const apiError = error as ApiError;
        const errorMessage =
          apiError?.error?.message ||
          (error as Error)?.message ||
          'An unknown error occurred';
        setState({ data: null, loading: false, error: errorMessage, pagination: null });
        return null;
      }
    },
    [apiFunction]
  );

  const reset = useCallback(() => {
    setState({ data: null, loading: false, error: null, pagination: null });
  }, []);

  return { ...state, execute, reset };
}