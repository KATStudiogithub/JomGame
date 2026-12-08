import { handleApiRequest } from '../../src/cloudflare/apiHandler';
import { CloudflareEnv } from '../../src/cloudflare/store';

interface PagesContext {
  request: Request;
  env: CloudflareEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleApiRequest(context.request, context.env);
}
