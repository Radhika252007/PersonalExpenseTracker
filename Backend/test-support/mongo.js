import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import connectDB from '../config/mongo.js';

let mongoServer;

async function connectTestDatabase() {
  mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGO_DB = mongoServer.getUri();
  await connectDB();
}

async function disconnectTestDatabase() {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}

export { connectTestDatabase, disconnectTestDatabase };
