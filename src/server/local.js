import { appServer } from './server.js';

const port = Number(process.env.PORT || 3000);
appServer.listen(port, '127.0.0.1', () => {
  console.log('Góc Setup is available at http://127.0.0.1:' + port);
});
