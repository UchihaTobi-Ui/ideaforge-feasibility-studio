import { handleApiRequest } from '../lib/app-handler.mjs';

export default async function handler(req, res) {
  const url = new URL(req.url || '/api/health', 'https://localhost');
  await handleApiRequest(req, res, url.pathname);
}
