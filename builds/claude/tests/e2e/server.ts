import { makeServer } from '../../scripts/host.mjs';
export default async function () {
  const server = makeServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const a = server.address();
  process.env.GAME_URL = `http://localhost:${typeof a === 'object' && a ? a.port : 0}/`;
  return () => new Promise<void>((ok) => { server.close(() => ok()); server.closeAllConnections(); });
}
