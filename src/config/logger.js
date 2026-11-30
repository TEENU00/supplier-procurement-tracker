const winston = require('winston');
const os = require('os');

const transports = [
  new winston.transports.Console({
    format: winston.format.combine(winston.format.timestamp(), winston.format.simple()),
  }),
];

// Ship logs to CloudWatch in deployed environments only. Locally, or in tests,
// CLOUDWATCH_LOG_GROUP is unset and the console transport above is all we use.
if (process.env.CLOUDWATCH_LOG_GROUP && process.env.NODE_ENV !== 'test') {
  const WinstonCloudWatch = require('winston-cloudwatch');
  transports.push(
    new WinstonCloudWatch({
      logGroupName: process.env.CLOUDWATCH_LOG_GROUP,
      logStreamName: process.env.CLOUDWATCH_LOG_STREAM || `${os.hostname()}-${new Date().toISOString().slice(0, 10)}`,
      awsRegion: process.env.AWS_REGION,
      jsonMessage: true,
    })
  );
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports,
});

module.exports = logger;
