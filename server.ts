import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  downloadAndPrepareGithubSpanishDatasets,
  getDataDirs,
  readGithubSpanishSummary,
} from './server/githubSpanishDataset.ts';

async function startServer() {
  const app = express();
  const port = 3000;
  const rootDir = process.cwd();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', mode: 'local-zero-env' });
  });

  app.get('/api/datasets/github-spanish', async (_req, res) => {
    try {
      const summary = await readGithubSpanishSummary(rootDir);
      res.json({
        ready: Boolean(summary),
        summary,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to inspect dataset status',
      });
    }
  });

  app.post('/api/datasets/github-spanish/sync', async (_req, res) => {
    try {
      const summary = await downloadAndPrepareGithubSpanishDatasets(rootDir);
      res.json({
        ok: true,
        summary,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'GitHub dataset fetch failed',
      });
    }
  });

  app.get('/api/datasets/github-spanish/prepared/:name', async (req, res) => {
    const allowed = new Set(['doozan', 'greenants']);
    const name = String(req.params.name || '').toLowerCase();
    if (!allowed.has(name)) {
      res.status(400).json({ error: 'Unknown dataset name' });
      return;
    }

    const { processedDir } = getDataDirs(rootDir);
    const filename =
      name === 'doozan'
        ? 'doozan_spanish_prepared.json'
        : 'greenants_spanish_prepared.json';
    const filePath = path.join(processedDir, filename);

    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.send(raw);
    } catch {
      res.status(404).json({ error: 'Prepared dataset not found yet. Run /api/datasets/github-spanish/sync first.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Zekimo listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
