import type { connectHost } from '@openchamber/sdk';
import type { BookMeta } from './domain/library.ts';

type Host = ReturnType<typeof connectHost>;

export type ServiceError = Error & { code?: string };

const call = async <T>(host: Host, request: Parameters<Host['serviceRequest']>[0]): Promise<T> => {
  const result = await host.serviceRequest(request);
  if ('bytes' in result) throw new Error('Unexpected binary answer from the library service.');
  if (result.status >= 200 && result.status < 300) {
    return (result.body ? JSON.parse(result.body) : undefined) as T;
  }
  let message = `The library service answered ${result.status}.`;
  try {
    const parsed = JSON.parse(result.body) as { message?: string };
    if (parsed.message) message = parsed.message;
  } catch { /* keep default */ }
  const error = new Error(message) as ServiceError;
  error.code = result.status === 404 ? 'NOT_FOUND' : 'SERVICE_ERROR';
  throw error;
};

export const listBooks = (host: Host) => call<BookMeta[]>(host, { method: 'GET', path: '/books' });

export const uploadBook = async (
  host: Host,
  bytes: Uint8Array<ArrayBuffer>,
  fileName: string,
  meta: { title?: string; author?: string } = {},
): Promise<BookMeta> => {
  const query: Record<string, string> = { name: fileName };
  if (meta.title) query.title = meta.title;
  if (meta.author) query.author = meta.author;
  const result = await host.serviceRequest({
    method: 'PUT',
    path: '/books',
    query,
    bytes,
    responseType: 'bytes',
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Import failed (${result.status}). The file may be too large.`);
  }
  return JSON.parse(new TextDecoder().decode(result.bytes)) as BookMeta;
};

export const downloadBook = async (host: Host, id: string): Promise<Uint8Array> => {
  const result = await host.serviceRequest({
    method: 'GET',
    path: '/books/file',
    query: { id },
    responseType: 'bytes',
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(result.status === 404 ? 'That book is no longer in your library.' : `Could not load the book (${result.status}).`);
  }
  return result.bytes;
};

export const deleteBook = (host: Host, id: string) =>
  call<{ deleted: boolean }>(host, { method: 'DELETE', path: '/books/file', query: { id } });
