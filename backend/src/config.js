module.exports = {
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    `postgres://${process.env.DB_USER || 'quizbattle'}:${process.env.DB_PASSWORD || 'quizbattle'}@${
      process.env.DB_HOST || 'localhost'
    }:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'quizbattle'}`,
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  gameTtlSeconds: 2 * 60 * 60, // games expire from Redis after 2 hours
  podName: process.env.POD_NAME || require('os').hostname(),
};
