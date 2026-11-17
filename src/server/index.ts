import express from 'express';
import { Hono } from 'hono';
import { getRequestListener } from '@hono/node-server';
import { telemetryRouter } from '@devvit/analytics/server/reddit';
import { createServer, getServerPort } from '@devvit/web/server';
import { api } from './routes/api';
import { menu } from './routes/menu';
import { cron, triggers } from './routes/triggers';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/cron', cron);

app.route('/api', api);
app.route('/internal', internal);

const game = getRequestListener(app.fetch);

// Reddit's Journey telemetry adapter is an Express router, so Express sits in
// front: it answers /api/telemetry and hands everything else to the Hono app.
// The path check keeps the adapter's body parser away from the game's routes.
const server = express();
server.use((req, res, next) => {
  if (req.path.startsWith('/api/telemetry/')) telemetryRouter(req, res, next);
  else next();
});
server.use((req, res) => {
  void game(req, res);
});

createServer(server).listen(getServerPort());
