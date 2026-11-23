import cron from 'node-cron';
import { processDueRecurring } from './recurring.service.js';

function runDueRecurring() {
  processDueRecurring().catch((error) => {
    console.error('Recurring transaction generation failed:', error);
  });
}

function startRecurringScheduler() {
  runDueRecurring();
  return cron.schedule('* * * * *', runDueRecurring);
}

export { startRecurringScheduler };
