import { EventEmitter } from 'node:events';
import { IncomingMessage, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import { app } from '../../server/app';

/**
 * Zero-dependency Netlify Functions v2 adapter for the RAKSHAK Express app.
 * Routes /.netlify/functions/api/* and /api/* requests cleanly into Express.
 */
export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  let targetPath = url.pathname;
  if (targetPath.startsWith('/.netlify/functions/api')) {
    targetPath = '/api' + targetPath.slice('/.netlify/functions/api'.length);
  }
  const fullUrl = `${targetPath}${url.search}`;

  const bodyBuf =
    req.method !== 'GET' && req.method !== 'HEAD'
      ? Buffer.from(await req.arrayBuffer())
      : undefined;

  const reqHeaders = Object.fromEntries(req.headers.entries());
  if (bodyBuf && !reqHeaders['content-length']) {
    reqHeaders['content-length'] = String(bodyBuf.byteLength);
  }

  const socket = Object.assign(new PassThrough(), {
    remoteAddress: req.headers.get('x-nf-client-connection-ip') || '127.0.0.1',
  }) as unknown as Socket;

  const nodeReq = new IncomingMessage(socket);
  nodeReq.url = fullUrl;
  nodeReq.method = req.method;
  nodeReq.headers = reqHeaders;
  if (bodyBuf && bodyBuf.byteLength > 0) {
    nodeReq.push(bodyBuf);
  }
  nodeReq.push(null);

  return new Promise<Response>((resolve) => {
    const emitter = new EventEmitter();
    const headerMap = new Map<string, string | string[]>();
    const chunks: Buffer[] = [];
    let finished = false;

    const nodeRes = Object.assign(emitter, {
      statusCode: 200,
      statusMessage: 'OK',
      headersSent: false,
      setHeader(name: string, value: string | number | readonly string[]) {
        headerMap.set(
          name.toLowerCase(),
          Array.isArray(value) ? value.map(String) : String(value)
        );
      },
      getHeader(name: string) {
        return headerMap.get(name.toLowerCase());
      },
      getHeaders() {
        return Object.fromEntries(headerMap.entries());
      },
      removeHeader(name: string) {
        headerMap.delete(name.toLowerCase());
      },
      hasHeader(name: string) {
        return headerMap.has(name.toLowerCase());
      },
      writeHead(code: number, headers?: Record<string, string | string[]>) {
        this.statusCode = code;
        if (headers) {
          for (const [k, v] of Object.entries(headers)) {
            this.setHeader(k, v);
          }
        }
        this.headersSent = true;
        return this;
      },
      flushHeaders() {
        this.headersSent = true;
      },
      write(chunk: unknown) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      },
      end(chunk?: unknown) {
        if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        this.headersSent = true;
        emitter.emit('finish');
        if (!finished) {
          finished = true;
          const headers = new Headers();
          for (const [k, v] of headerMap.entries()) {
            if (Array.isArray(v)) {
              for (const item of v) headers.append(k, item);
            } else {
              headers.set(k, v);
            }
          }
          const status = this.statusCode;
          const body = status === 204 || status === 304 ? null : Buffer.concat(chunks);
          resolve(new Response(body, { status, headers }));
        }
        return this;
      },
    }) as unknown as ServerResponse;

    app(nodeReq, nodeRes);
  });
}
