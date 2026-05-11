//admin-spc-website-main\hooks\types.ts

/**
 * Represents a successful API response structure.
 * @template T The type of the data payload.
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

/**
 * Represents a failed API response structure.
 */
export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Represents the state of an API call within the hook.
 * @template T The type of the expected data.
 */
export interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  pagination: ApiResponse<unknown>['pagination'] | null;
}

/**
 * The return type of the useApi hook, including state and actions.
 * @template T The type of the expected data.
 * @template A A tuple representing the types of the arguments for the execute function.
 */
export interface UseApiReturn<T, A extends unknown[]> extends UseApiState<T> {
  execute: (...args: A) => Promise<ApiResponse<T> | null>;
  reset: () => void;
}