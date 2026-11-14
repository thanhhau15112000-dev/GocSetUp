import { handleAsNodeRequest } from 'cloudflare:node';
import { appServer } from './server/server.js';

const nodeServerPort = 8787;
appServer.listen(nodeServerPort);

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/') || pathname.startsWith('/media/')
      || pathname === '/studio' || pathname === '/studio/'
      || pathname === '/demo-setup' || pathname === '/demo-setup/') {
      return handleAsNodeRequest(nodeServerPort, request);
    }
    return env.ASSETS.fetch(request);
  },
};
