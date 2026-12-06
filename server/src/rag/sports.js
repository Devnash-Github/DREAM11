import { createHash, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { redis } from '../cache/redis.js';
import { Clip, SourceVideo, SportsDocument, SyncState } from '../db/models.js';
import { embedTexts, geminiConfigured, GeminiError } from '../services/gemini.js';
import { getFixtures } from '../services/sports.js';

const LOCK = 'rag:sports:lock';
const INDEX = 'sports_vector';
const hash = (s) => createHash('sha256').update(s).digest('hex');
const clean = (s, n = 1800) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function toSportsDocument(type, item) {
  const sourceId = String(item._id || item.id || '');
  const sport = clean(item.sport, 40);
  const title = clean(item.title, 160);
  if (!sourceId || !sport || !title) return null;
  const tournament = clean(item.tournament || item.league, 120);
  const description = clean(item.description, 1200);
  const teams = [item.home || item.homeTeam, item.away || item.awayTeam].filter(Boolean).map((x) => clean(x, 100));
  const relevantDate = item.startsAt || item.eventDate || item.publishedAt || item.createdAt || null;
  const status = type === 'fixture' ? clean(item.status, 40) : 'prerecorded';
  const text = [
    `${title}. Sport: ${sport}. Type: ${type}. Status: ${status}.`,
    tournament && `Tournament: ${tournament}.`,
    teams.length && `Teams: ${teams.join(' versus ')}.`,
    item.matchTitle && `Match: ${clean(item.matchTitle, 160)}.`,
    description,
    relevantDate && `Date: ${new Date(relevantDate).toISOString().slice(0, 10)}.`,
  ].filter(Boolean).join(' ');
  return {
    sourceType: type, sourceId, sport, title, tournament, teams, description,
    relevantDate: relevantDate ? new Date(relevantDate) : undefined,
    published: true, text,
    textHash: hash(`${env.gemini.embedModel}|${env.gemini.embedDims}|${text}`),
    embeddingModel: env.gemini.embedModel, embeddingDims: env.gemini.embedDims,
  };
}

const state = async () => (await SyncState.findOne({ key: 'sports' }).lean())?.value || {};
const setState = async (patch) => SyncState.updateOne({ key: 'sports' }, { $set: { value: { ...(await state()), ...patch } } }, { upsert: true });

export async function sportsSyncStatus() {
  const last = await state();
  return {
    documents: await SportsDocument.countDocuments({ published: true }),
    running: Boolean(await redis.get(LOCK).catch(() => null)),
    lastSync: last.lastSync || null,
    lastRun: last.lastRun || null,
    lastResult: last.lastResult || null,
    stale: !last.lastSync || Date.now() - new Date(last.lastSync).getTime() > 3 * 86400_000,
  };
}

export async function ensureSportsVectorIndex(log = () => {}) {
  try {
    const indexes = await SportsDocument.collection.listSearchIndexes().toArray();
    const found = indexes.find((i) => i.name === INDEX);
    if (found) {
      const dims = found.latestDefinition?.fields?.find((f) => f.type === 'vector')?.numDimensions;
      if (dims && dims !== env.gemini.embedDims) { log(`Sports vector index has ${dims} dimensions; expected ${env.gemini.embedDims}`); return 'dimension-mismatch'; }
      return 'exists';
    }
    await SportsDocument.collection.createSearchIndex({ name: INDEX, type: 'vectorSearch', definition: { fields: [
      { type: 'vector', path: 'embedding', numDimensions: env.gemini.embedDims, similarity: 'cosine' },
      { type: 'filter', path: 'published' }, { type: 'filter', path: 'sport' },
      { type: 'filter', path: 'sourceType' }, { type: 'filter', path: 'tournament' },
      { type: 'filter', path: 'relevantDate' },
    ] } });
    return 'created';
  } catch (err) {
    log(`Sports vector search unavailable (${err.codeName || err.message}); using local cosine search`);
    return 'unavailable';
  }
}

export async function syncSports({ budget = env.sync.embedBudget, lockToken = null } = {}) {
  const token = lockToken || randomUUID();
  if (!lockToken && await redis.set(LOCK, token, 'EX', 1800, 'NX') !== 'OK') return { started: false };
  try {
    const [videos, clips, fixtureData] = await Promise.all([
      SourceVideo.find({ published: true, storageKey: { $exists: true } }).lean(),
      Clip.find({ published: true }).lean(),
      getFixtures(),
    ]);
    const records = [
      ...videos.map((v) => toSportsDocument('recording', v)),
      ...clips.map((c) => toSportsDocument('highlight', c)),
      ...fixtureData.events.map((f) => toSportsDocument('fixture', f)),
    ].filter(Boolean);
    const ids = (type) => records.filter((r) => r.sourceType === type).map((r) => r.sourceId);
    await SportsDocument.deleteMany({ sourceType: 'recording', sourceId: { $nin: ids('recording') } });
    await SportsDocument.deleteMany({ sourceType: 'highlight', sourceId: { $nin: ids('highlight') } });
    if (!fixtureData.partial) await SportsDocument.deleteMany({ sourceType: 'fixture', sourceId: { $nin: ids('fixture') } });

    const existing = await SportsDocument.find({}, 'sourceType sourceId textHash embeddedAt').lean();
    const have = new Map(existing.map((d) => [`${d.sourceType}:${d.sourceId}`, d]));
    const pending = [];
    for (const record of records) {
      const old = have.get(`${record.sourceType}:${record.sourceId}`);
      if (old?.textHash === record.textHash && old.embeddedAt) continue;
      // Save fresh metadata immediately, and remove an old vector if its text changed.
      await SportsDocument.updateOne({ sourceType: record.sourceType, sourceId: record.sourceId },
        { $set: record, $unset: { embedding: '', embeddedAt: '' } }, { upsert: true });
      pending.push(record);
    }
    pending.sort((a, b) => Number(!have.has(`${b.sourceType}:${b.sourceId}`)) - Number(!have.has(`${a.sourceType}:${a.sourceId}`)));
    const selected = pending.slice(0, Math.max(0, budget));
    let embedded = 0;
    let error = null;
    if (geminiConfigured()) {
      for (let i = 0; i < selected.length; i += 20) {
        const group = selected.slice(i, i + 20);
        try {
          const vectors = await embedTexts(group.map((r) => r.text), { titles: group.map((r) => r.title) });
          await SportsDocument.bulkWrite(group.map((r, j) => ({ updateOne: {
            filter: { sourceType: r.sourceType, sourceId: r.sourceId, textHash: r.textHash },
            update: { $set: { embedding: vectors[j], embeddedAt: new Date() } },
          } })));
          embedded += group.length;
        } catch (err) {
          if (!(err instanceof GeminiError)) throw err;
          error = err.status === 429 ? 'Gemini embedding quota reached' : `Gemini embedding error ${err.status}`;
          break;
        }
        if (i + 20 < selected.length) await pause(8000);
      }
    } else if (selected.length) error = 'Gemini is not configured';
    const complete = !error && pending.length === embedded && !fixtureData.partial;
    const result = { candidates: records.length, changed: pending.length, embedded, deferred: pending.length - embedded, partial: !complete, error };
    await setState({ lastRun: new Date().toISOString(), ...(complete ? { lastSync: new Date().toISOString() } : {}), lastResult: result });
    return { started: true, result };
  } finally {
    await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0", 1, LOCK, token).catch(() => {});
  }
}

export async function startSportsSync(options) {
  const token = randomUUID();
  if (await redis.set(LOCK, token, 'EX', 1800, 'NX') !== 'OK') return { started: false };
  const task = syncSports({ ...options, lockToken: token });
  task.catch((err) => setState({ lastRun: new Date().toISOString(), lastResult: { error: err.message } }).catch(() => {}));
  return { started: true };
}

const toResult = (d, score) => ({
  id: d.sourceId, type: d.sourceType, sport: d.sport, title: d.title,
  tournament: d.tournament || null, description: d.description || '',
  relevantDate: d.relevantDate || null,
  url: d.sourceType === 'recording' ? `/recordings/${d.sourceId}` : d.sourceType === 'highlight' ? `/highlights/${d.sourceId}` : `/match/${encodeURIComponent(d.sourceId)}`,
  score: Number(score.toFixed(4)),
});

async function stillPublic(d) {
  if (d.sourceType === 'recording') return Boolean(await SourceVideo.exists({ _id: d.sourceId, published: true, storageKey: { $exists: true } }));
  if (d.sourceType === 'highlight') return Boolean(await Clip.exists({ _id: d.sourceId, published: true }));
  return true;
}

export async function searchSports(query, { sport, type, tournament, limit = 8 } = {}) {
  const filter = { published: true, ...(sport && { sport }), ...(type && { sourceType: type }), ...(tournament && { tournament }) };
  let ranked = [];
  const hasVectors = geminiConfigured() && Boolean(await SportsDocument.exists({ ...filter, embeddedAt: { $exists: true } }));
  if (hasVectors) {
    try {
      const cacheKey = `rag:sports:q:${hash(`${env.gemini.embedModel}|${env.gemini.embedDims}|${query}`)}`;
      let vector = await redis.get(cacheKey).then((hit) => hit && JSON.parse(hit)).catch(() => null);
      if (!vector) {
        [vector] = await embedTexts([query], { kind: 'query' });
        redis.set(cacheKey, JSON.stringify(vector), 'EX', 86400).catch(() => {});
      }
      try {
        const atlasFilter = Object.entries(filter).map(([key, value]) => ({ [key]: { $eq: value } }));
        ranked = await SportsDocument.aggregate([
          { $vectorSearch: { index: INDEX, path: 'embedding', queryVector: vector, numCandidates: 100, limit: limit * 2, filter: { $and: atlasFilter } } },
          { $project: { embedding: 0, text: 0, score: { $meta: 'vectorSearchScore' } } },
        ]);
      } catch {
        const docs = await SportsDocument.find({ ...filter, embedding: { $exists: true } }).select('+embedding').limit(5000).lean();
        ranked = docs.map((d) => ({ ...d, score: d.embedding?.length === vector.length ? d.embedding.reduce((n, x, i) => n + x * vector[i], 0) : 0 }))
          .sort((a, b) => b.score - a.score).slice(0, limit * 2);
      }
    } catch { /* lexical fallback below */ }
  }
  if (!ranked.length) {
    const words = clean(query, 120).split(/\s+/).filter((w) => w.length > 2).slice(0, 8);
    const re = new RegExp(words.length ? words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') : '^$', 'i');
    ranked = (await SportsDocument.find({ ...filter, $or: [{ title: re }, { description: re }, { tournament: re }, { text: re }] }).limit(limit * 2).lean())
      .map((d) => ({ ...d, score: 0 }));
  }
  const publicRows = [];
  for (const row of ranked) {
    if (await stillPublic(row)) publicRows.push(toResult(row, row.score));
    if (publicRows.length >= limit) break;
  }
  return publicRows;
}
