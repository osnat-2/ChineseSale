export interface ApiResponseMessage {
  message: string;
  success: boolean;
}

export function readApiResponseMessage(
  body: unknown,
  isHttpError = false
): ApiResponseMessage | null {
  if (typeof body === 'string') {
    const message = body.trim();
    return message ? { message, success: !isHttpError } : null;
  }

  if (typeof body !== 'object' || body === null || !('message' in body)) {
    return null;
  }

  const { message } = body;
  if (typeof message !== 'string' || !message.trim()) {
    return null;
  }

  const hasSuccess = 'success' in body && typeof body.success === 'boolean';
  if (!isHttpError && !hasSuccess) {
    return null;
  }

  return {
    message: message.trim(),
    success: !isHttpError && 'success' in body && body.success === true,
  };
}

export function readHttpErrorMessage(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('error' in error)) {
    return null;
  }

  const body: unknown = error.error;
  const responseMessage = readApiResponseMessage(body, true)?.message;
  if (responseMessage) {
    return responseMessage;
  }

  if (typeof body !== 'object' || body === null) {
    return null;
  }

  const validationErrors = 'errors' in body ? formatValidationErrors(body.errors) : null;
  const detail = 'detail' in body && typeof body.detail === 'string' ? body.detail.trim() : '';
  const title = 'title' in body && typeof body.title === 'string' ? body.title.trim() : '';
  if (validationErrors) {
    return [detail || title, validationErrors].filter(Boolean).join(' ');
  }

  return detail || title || null;
}

// ASP.NET Core validation problem responses group messages by DTO field; keep every field visible in one form alert.
function formatValidationErrors(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const entries = Object.entries(value).flatMap(([field, messages]) => {
    const fieldMessages = Array.isArray(messages)
      ? messages.filter((message): message is string => typeof message === 'string' && !!message.trim())
      : typeof messages === 'string' && messages.trim()
        ? [messages]
        : [];
    return fieldMessages.map((message) => `${field}: ${message.trim()}`);
  });

  return entries.length ? entries.join(' ') : null;
}

export function readHttpErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('error' in error)) {
    return null;
  }

  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('errorCode' in body)) {
    return null;
  }

  return typeof body.errorCode === 'string' ? body.errorCode : null;
}

export function hasApiResponseMessage(body: unknown): boolean {
  return readApiResponseMessage(body) !== null;
}
