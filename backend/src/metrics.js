// Prometheus metrics, exposed at GET /metrics and scraped by Prometheus.
const client = require('prom-client');

const register = new client.Registry();
register.setDefaultLabels({ app: 'quizbattle-backend' });
client.collectDefaultMetrics({ register }); // CPU, memory, event loop lag, GC…

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register],
});

const activeGames = new client.Gauge({
  name: 'quizbattle_active_games',
  help: 'Games currently running (global, read from Redis — use max() across pods)',
  registers: [register],
});

const connectedPlayers = new client.Gauge({
  name: 'quizbattle_connected_players',
  help: 'Player websocket connections on this pod',
  registers: [register],
});

const gamesCreated = new client.Counter({
  name: 'quizbattle_games_created_total',
  help: 'Total games created',
  registers: [register],
});

const gamesFinished = new client.Counter({
  name: 'quizbattle_games_finished_total',
  help: 'Total games finished',
  registers: [register],
});

const playersJoined = new client.Counter({
  name: 'quizbattle_players_joined_total',
  help: 'Total players that joined a game',
  registers: [register],
});

const answers = new client.Counter({
  name: 'quizbattle_answers_total',
  help: 'Answers scored, by correctness',
  labelNames: ['result'], // correct | wrong | missed
  registers: [register],
});

const quizzesCreated = new client.Counter({
  name: 'quizbattle_quizzes_created_total',
  help: 'Custom quizzes created through the API',
  registers: [register],
});

const reactions = new client.Counter({
  name: 'quizbattle_reactions_total',
  help: 'Emoji reactions sent by players to the host screen',
  labelNames: ['emoji'],
  registers: [register],
});

/** Express middleware that times every request. */
function httpMetrics(req, res, next) {
  if (req.path === '/metrics') return next();
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    const route = req.route ? req.baseUrl + req.route.path : 'unmatched';
    end({ method: req.method, route, status: res.statusCode });
  });
  next();
}

module.exports = {
  register,
  httpMetrics,
  activeGames,
  connectedPlayers,
  gamesCreated,
  gamesFinished,
  playersJoined,
  answers,
  quizzesCreated,
  reactions,
};
