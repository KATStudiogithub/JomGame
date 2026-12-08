import { handleApiRequest } from './apiHandler';
import { CloudflareEnv } from './store';

interface WorkerEnv extends CloudflareEnv {
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets not configured. Run npm run build first.', {
      status: 404
    });
  }
};
