require('dotenv').config();
const connectDB = require('./config/db');
const createApp = require('./app');
const logger = require('./config/logger');

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/procurement_tracker';

async function main() {
  await connectDB(MONGO_URI);
  logger.info(`Connected to MongoDB at ${MONGO_URI}`);

  const app = createApp();
  app.listen(PORT, () => logger.info(`procurement-tracker backend listening on port ${PORT}`));
}

main().catch((err) => {
  logger.error('Failed to start server', { error: err.message, stack: err.stack });
  process.exit(1);
});
