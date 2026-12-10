import { handleApiRequest } from '../lib/app-handler.mjs';

export default async function handler(req, res) {
  const url = new URL(req.url || '/api/health', 'https://localhost');
  const rewritten = url.searchParams.get('__apiPath');
  const pathname = rewritten ? `/api/${rewritten.replace(/^\/+/, '')}` : url.pathname;
  await handleApiRequest(req, res, pathname);
}
