
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import {
  extname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError } from '../domain/errors.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { Router } from './router.js';

const DEFAULT_PUBLIC_DIRECTORY = fileURLToPath(
  new URL('../../public/', import.meta.url),
);

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

const STATUS_BY_ERROR_CODE = {
  VALIDATION: 400,
  INVALID_JSON: 400,
  INVALID_PATH: 400,
  INVALID_TICKET: 400,
  EVENT_MISMATCH: 400,

  NOT_FOUND: 404,

  FORBIDDEN: 403,

  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,

  SOLD_OUT: 409,
  NOT_SOLD_OUT: 409,
  ALREADY_ON_WAITLIST: 409,
  OFFER_EXPIRED: 409,
  EMAIL_TAKEN: 409,
  INVALID_STATE: 409,
  INVALID_TRANSITION: 409,
  DUPLICATE_CHECKIN: 409,
  BOOKING_NOT_ELIGIBLE: 409,

  PAYMENT_DECLINED: 402,
  BOOKING_EXPIRED: 409,

  RATE_LIMITED: 429,

  PAYLOAD_TOO_LARGE: 413,
};

function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    ...headers,
  });

  response.end(JSON.stringify(body));
}

function sendError(response, status, code, message, details = {}) {
  const headers = {};

  if (
    code === 'RATE_LIMITED' &&
    Number.isInteger(details.retryAfterSeconds) &&
    details.retryAfterSeconds > 0
  ) {
    headers['Retry-After'] = String(details.retryAfterSeconds);
  }

  sendJson(
    response,
    status,
    {
      error: {
        code,
        message,
        ...(Object.keys(details).length > 0 ? { details } : {}),
      },
    },
    headers,
  );
}

const MAX_BODY_BYTES = 1_000_000;

async function readJsonBody(request) {
  const contentType = request.headers['content-type']
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();

  if (contentType !== 'application/json') return undefined;

  let text = '';
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;

    // Stop reading a huge body instead of holding it all in memory.
    if (size > MAX_BODY_BYTES) {
      throw new DomainError(
        'PAYLOAD_TOO_LARGE',
        'The request body is too large',
      );
    }

    text += chunk;
  }

  if (!text) return undefined;

  try {
    return JSON.parse(text);
  } catch {
    throw new DomainError(
      'INVALID_JSON',
      'Request body must contain valid JSON',
    );
  }
}

async function servePublicFile(
  response,
  pathname,
  publicDirectory,
  method,
) {
  let decodedPath;

  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendError(response, 400, 'INVALID_PATH', 'The request path is invalid');
    return;
  }

  const root = resolve(publicDirectory);

  const requestedPath = resolve(
    root,
    `.${decodedPath === '/' ? '/index.html' : decodedPath}`,
  );

  const relativePath = relative(root, requestedPath);

  if (
    isAbsolute(relativePath) ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`)
  ) {
    sendError(response, 404, 'NOT_FOUND', 'File not found');
    return;
  }

  try {
    const [realRoot, realFile] = await Promise.all([
      realpath(root),
      realpath(requestedPath),
    ]);

    const actualRelativePath = relative(realRoot, realFile);

    if (
      isAbsolute(actualRelativePath) ||
      actualRelativePath === '..' ||
      actualRelativePath.startsWith(`..${sep}`)
    ) {
      sendError(response, 404, 'NOT_FOUND', 'File not found');
      return;
    }

    const fileStats = await stat(realFile);

    if (!fileStats.isFile()) {
      sendError(response, 404, 'NOT_FOUND', 'File not found');
      return;
    }

    response.writeHead(200, {
      'content-length': fileStats.size,
      'content-type':
        CONTENT_TYPES[extname(realFile).toLowerCase()] ??
        'application/octet-stream',
    });

    if (method === 'HEAD') {
      response.end();
      return;
    }

    const stream = createReadStream(realFile);

    stream.on('error', () => {
      if (response.headersSent) {
        response.destroy();
      } else {
        sendError(
          response,
          500,
          'INTERNAL_ERROR',
          'An unexpected error occurred',
        );
      }
    });

    stream.pipe(response);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      sendError(response, 404, 'NOT_FOUND', 'File not found');
      return;
    }

    throw error;
  }
}

export function createAppServer({
  router = new Router(),
  publicDirectory = DEFAULT_PUBLIC_DIRECTORY,
} = {}) {
  if (!router.match('GET', '/health')) {
    router.get('/health', () => ({
      status: 200,
      body: { status: 'ok' },
    }));
  }

  return createServer(async (request, response) => {
    applySecurityHeaders(response);

    try {
      const url = new URL(request.url, 'http://localhost');

      const route = router.match(
        request.method ?? 'GET',
        url.pathname,
      );

      const body = await readJsonBody(request);

      if (route) {
        const result = await route.handler({
          request,
          params: route.params,
          body,
        });

        sendJson(
          response,
          result?.status ?? 200,
          result?.body ?? result ?? null,
        );
      } else if (
        url.pathname === '/api' ||
        url.pathname.startsWith('/api/')
      ) {
        sendError(
          response,
          404,
          'NOT_FOUND',
          'API route not found',
        );
      } else if (
        request.method === 'GET' ||
        request.method === 'HEAD'
      ) {
        await servePublicFile(
          response,
          url.pathname,
          publicDirectory,
          request.method,
        );
      } else {
        sendError(
          response,
          404,
          'NOT_FOUND',
          'Route not found',
        );
      }
    } catch (error) {
      console.error('Request failed:', error);

      // The rest of an oversized upload was never read. Close the connection
      // so the unread bytes cannot be mistaken for the next request.
      if (error?.code === 'PAYLOAD_TOO_LARGE') {
        response.setHeader('Connection', 'close');
      }

      if (response.headersSent) {
        response.destroy(error);
        return;
      }

      if (error instanceof DomainError) {
        sendError(
          response,
          STATUS_BY_ERROR_CODE[error.code] ?? 400,
          error.code,
          error.message,
          error.details,
        );

        return;
      }

      sendError(
        response,
        500,
        'INTERNAL_ERROR',
        'An unexpected error occurred',
      );
    }
  });
}
