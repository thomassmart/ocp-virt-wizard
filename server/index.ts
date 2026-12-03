import express from 'express';
import cors from 'cors';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  createEmptyPlan,
  DEFAULT_PLAN_NAME,
  normalizePlanProgress,
  parsePlan,
  type Plan,
} from '../shared/planSchema.ts';
import { renderLldMarkdown } from '../shared/lld.ts';
import { createShareToken, resolveShareToken } from './shareTokens.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '../data');
const PLANS_DIR = path.join(DATA_DIR, 'plans');
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 8080);

async function ensureDirs() {
  await fs.mkdir(PLANS_DIR, { recursive: true });
}

function planPath(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error('Invalid plan id');
  }
  return path.join(PLANS_DIR, `${id}.json`);
}

/** Stable, readable plan JSON: meta → progress → checklist → answers. */
export function serializePlan(plan: Plan): string {
  const normalized = normalizePlanProgress(plan);
  const ordered = {
    schemaVersion: normalized.schemaVersion,
    id: normalized.id,
    name: normalized.name,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
    showAdvanced: normalized.showAdvanced,
    showGuide: normalized.showGuide,
    sectionProgress: normalized.sectionProgress,
    prerequisiteCompletedIds: normalized.prerequisiteCompletedIds,
    // Legacy mirrors (derived from sectionProgress) for older clients
    visitedSteps: normalized.visitedSteps,
    savedSteps: normalized.savedSteps,
    answers: normalized.answers,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

async function listPlans(): Promise<Array<Pick<Plan, 'id' | 'name' | 'createdAt' | 'updatedAt'>>> {
  const files = await fs.readdir(PLANS_DIR);
  const plans = [];
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(PLANS_DIR, file), 'utf8');
      const plan = parsePlan(JSON.parse(raw));
      plans.push({
        id: plan.id,
        name: plan.name,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
      });
    } catch {
      // skip corrupt
    }
  }
  plans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return plans;
}

async function readPlan(id: string): Promise<Plan | null> {
  try {
    const raw = await fs.readFile(planPath(id), 'utf8');
    return parsePlan(JSON.parse(raw));
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

async function writePlan(plan: Plan): Promise<Plan> {
  const validated = parsePlan({
    ...plan,
    updatedAt: new Date().toISOString(),
  });
  await fs.writeFile(planPath(validated.id), serializePlan(validated), 'utf8');
  return validated;
}

const AUTH_REQUIRED = process.env.AUTH_REQUIRED === 'true';
const AUTH_HEADER = process.env.AUTH_HEADER || 'x-forwarded-user';

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!AUTH_REQUIRED) {
    next();
    return;
  }
  const user = req.header(AUTH_HEADER);
  if (!user?.trim()) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, dataDir: DATA_DIR, authRequired: AUTH_REQUIRED });
});

app.post('/api/plans/:id/share', requireAuth, async (req, res) => {
  try {
    const plan = await readPlan(req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const token = createShareToken(plan.id);
    res.json({ token, url: `/share/${token}` });
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.get('/api/readonly/:token', async (req, res) => {
  try {
    const planId = resolveShareToken(req.params.token);
    if (!planId) {
      res.status(404).json({ error: 'Share link expired or invalid' });
      return;
    }
    const plan = await readPlan(planId);
    if (!plan) {
      res.status(404).json({ error: 'Plan not found' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json({ readonly: true, plan });
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.get('/api/plans', async (_req, res) => {
  try {
    res.json(await listPlans());
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.get('/api/plans/:id', async (req, res) => {
  try {
    const plan = await readPlan(req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.json(plan);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.post('/api/plans', requireAuth, async (req, res) => {
  try {
    const id = randomUUID();
    const name = typeof req.body?.name === 'string' ? req.body.name : DEFAULT_PLAN_NAME;
    let plan: Plan;
    if (req.body?.answers) {
      const base = createEmptyPlan(id, name);
      const incomingAnswers =
        req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
      plan = parsePlan({
        ...base,
        ...req.body,
        id,
        name: req.body.name || name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        showAdvanced:
          typeof req.body?.showAdvanced === 'boolean' ? req.body.showAdvanced : base.showAdvanced,
        showGuide: typeof req.body?.showGuide === 'boolean' ? req.body.showGuide : base.showGuide,
        sectionProgress:
          req.body?.sectionProgress && typeof req.body.sectionProgress === 'object'
            ? { ...base.sectionProgress, ...req.body.sectionProgress }
            : base.sectionProgress,
        prerequisiteCompletedIds: Array.isArray(req.body?.prerequisiteCompletedIds)
          ? req.body.prerequisiteCompletedIds
          : base.prerequisiteCompletedIds,
        visitedSteps: Array.isArray(req.body?.visitedSteps)
          ? req.body.visitedSteps
          : base.visitedSteps,
        savedSteps: Array.isArray(req.body?.savedSteps) ? req.body.savedSteps : base.savedSteps,
        answers: {
          ...base.answers,
          ...incomingAnswers,
        },
      });
    } else {
      plan = createEmptyPlan(id, name);
    }
    const written = await writePlan(plan);
    res.status(201).json(written);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.put('/api/plans/:id', requireAuth, async (req, res) => {
  try {
    const existing = await readPlan(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const incomingAnswers =
      req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const plan = parsePlan({
      ...existing,
      ...req.body,
      id: req.params.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
      showAdvanced:
        typeof req.body?.showAdvanced === 'boolean'
          ? req.body.showAdvanced
          : existing.showAdvanced,
      showGuide:
        typeof req.body?.showGuide === 'boolean' ? req.body.showGuide : existing.showGuide,
      sectionProgress:
        req.body?.sectionProgress && typeof req.body.sectionProgress === 'object'
          ? { ...existing.sectionProgress, ...req.body.sectionProgress }
          : existing.sectionProgress,
      prerequisiteCompletedIds: Array.isArray(req.body?.prerequisiteCompletedIds)
        ? req.body.prerequisiteCompletedIds
        : (existing.prerequisiteCompletedIds ?? []),
      visitedSteps: Array.isArray(req.body?.visitedSteps)
        ? req.body.visitedSteps
        : existing.visitedSteps,
      savedSteps: Array.isArray(req.body?.savedSteps)
        ? req.body.savedSteps
        : existing.savedSteps,
      answers: {
        ...existing.answers,
        ...incomingAnswers,
      },
    });
    const written = await writePlan(plan);
    res.json(written);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.delete('/api/plans/:id', requireAuth, async (req, res) => {
  try {
    await fs.unlink(planPath(req.params.id));
    res.status(204).end();
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code: string }).code === 'ENOENT') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.status(400).json({ error: String(e) });
  }
});

app.get('/api/plans/:id/lld.md', async (req, res) => {
  try {
    const plan = await readPlan(req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const md = renderLldMarkdown(plan);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}-lld.md"`,
    );
    res.send(md);
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.post('/api/lld', async (req, res) => {
  try {
    const plan = parsePlan(req.body);
    const md = renderLldMarkdown(plan);
    res.json({ markdown: md });
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.use(express.static(DIST_DIR));
app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api')) {
    next();
    return;
  }
  res.sendFile(path.join(DIST_DIR, 'index.html'), (err) => {
    if (err) next();
  });
});

await ensureDirs();
app.listen(PORT, () => {
  console.log(`OpenShift Virt POC Wizard listening on :${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
