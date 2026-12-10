import { parse } from 'cookie';
import { createHash } from 'crypto';

export type ApiResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  cookies?: string[];
};

export function sessionFromRequest(event: any): { id: string; hash: string } | null {
  const cookieHeader = event.cookies?.join('; ')
    ?? event.headers?.cookie
    ?? event.headers?.Cookie
    ?? '';
  const id = parse(cookieHeader).auxilia_sid;
  if (!id || !/^[a-f0-9]{32}$/i.test(id)) return null;
  return { id, hash: createHash('sha256').update(id).digest('hex') };
}

export function jsonResponse(
  statusCode: number,
  body: Record<string, unknown>,
  cookies?: string[],
): ApiResponse {
  return {
    statusCode,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(cookies ? { cookies } : {}),
  };
}

export function noStoreResponse(statusCode: number, body = ''): ApiResponse {
  return { statusCode, headers: { 'Cache-Control': 'no-store' }, body };
}
