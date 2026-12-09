export interface Result<T> {
  success: boolean;
  message: string | null;
  errorCode?: string | null;
  data: T[] | null;
}