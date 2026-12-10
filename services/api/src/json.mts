import type { ServerResponse } from 'node:http';

export const BodyLimitBytes = 64 * 1024;

export class BadRequestError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'BadRequestError';
  }
}

export const readJson = async (request: AsyncIterable<unknown>): Promise<unknown> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buffer.length;
    if (size <= BodyLimitBytes) {
      chunks.push(buffer);
    }
  }
  if (size > BodyLimitBytes) {
    throw new BadRequestError('request body exceeds 64 KB');
  }
  if (size === 0) {
    throw new BadRequestError('request body is required');
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    throw new BadRequestError('request body is not valid JSON', { cause: error });
  }
};

export const sendJson = (
  response: Pick<ServerResponse, 'end' | 'writeHead'>,
  status: number,
  body: unknown,
): void => {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'content-length': Buffer.byteLength(payload),
    'content-type': 'application/json',
  });
  response.end(payload);
};
