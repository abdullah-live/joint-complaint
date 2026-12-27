// A throwaway local MongoDB for development. Its data is gone when you stop it.
import { MongoMemoryServer } from 'mongodb-memory-server';

const server = await MongoMemoryServer.create({ instance: { port: 27018 } });
console.log(`Local test database: ${server.getUri()}  (Ctrl+C stops it and deletes its data)`);
process.on('SIGINT', async () => {
  await server.stop();
  process.exit(0);
});
