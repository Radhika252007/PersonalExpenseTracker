import { pathToFileURL } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import cfg from './config.js';
import connectDB from './config/mongo.js';
import authRoutes from './routes/auth.routes.js';
import budgetRoutes from './routes/budgets.routes.js';
import categoryRoutes from './routes/categories.routes.js';
import reportRoutes from './routes/reports.routes.js';
import recurringRoutes from './routes/recurring.routes.js';
import transactionRoutes from './routes/transactions.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import { startRecurringScheduler } from './services/recurring-scheduler.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: cfg.clientOrigin, credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/recurring', recurringRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/settings', settingsRoutes);

app.use((req, res) => res.status(404).json({ message: 'Not found' }));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Internal server error' : err.message });
});

export default app;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((error) => {
    console.error('Failed to start API server:', error);
    process.exitCode = 1;
  });
}

async function startServer() {
  await connectDB();
  startRecurringScheduler();
  return app.listen(cfg.port, () => console.log(`API running on http://localhost:${cfg.port}`));
}

export { startServer };