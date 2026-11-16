import dns from 'node:dns';
import mongoose from 'mongoose';

let connectionPromise;

function configureDnsServers() {
  const configuredServers = process.env.MONGO_DNS_SERVERS;
  if (!configuredServers) return;

  const servers = configuredServers.split(',').map((server) => server.trim()).filter(Boolean);
  if (!servers.length) {
    throw new Error('MONGO_DNS_SERVERS must contain at least one DNS server address');
  }
  dns.setServers(servers);
}

async function connectDB() {
  const uri = process.env.MONGO_DB;
  if (!uri) {
    throw new Error('MONGO_DB must be set in Backend/.env');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectionPromise) return connectionPromise;

  configureDnsServers();
  connectionPromise = mongoose.connect(uri)
    .then(() => {
      console.log('Connected to MongoDB');
      const connection = mongoose.connection;
      connectionPromise = undefined;
      return connection;
    })
    .catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  return connectionPromise;
}

export default connectDB;
