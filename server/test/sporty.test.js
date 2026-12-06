import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { boot, creds } from './helpers.js';

let t;
let recording;
let clip;
let token;

before(async () => {
  t = await boot();
  const user = await t.models.User.create({ name: 'Admin', email: 'sporty@example.com', role: 'admin' });
  recording = await t.models.SourceVideo.create({ title: 'Cricket Final Replay', sport: 'cricket', tournament: 'Test Cup',
    description: 'A recorded cricket final.', uploadedBy: user._id, storageKey: 'originals/test.mp4', status: 'completed', published: true, publishedAt: new Date() });
  clip = await t.models.Clip.create({ sourceVideo: recording._id, title: 'Final over highlight', sport: 'cricket',
    tournament: 'Test Cup', storageKey: 'clips/test.mp4', published: true, publishedAt: new Date() });
  token = (await request(t.app).post('/api/auth/signup').send(creds(202))).body.accessToken;
});
after(async () => { await t.close(); });

describe('SPORTY public sports data', () => {
  it('indexes only metadata and returns real published content', async () => {
    const { toSportsDocument, searchSports } = await import('../src/rag/sports.js');
    const doc = toSportsDocument('recording', recording);
    assert.match(doc.text, /Cricket Final Replay/);
    assert.doesNotMatch(JSON.stringify(doc), /originals\/test.mp4/);
    await t.models.SportsDocument.create(doc);
    const results = await searchSports('Cricket Final', { sport: 'cricket' });
    assert.equal(results.length, 1);
    assert.equal(results[0].url, `/recordings/${recording._id}`);
    const api = await request(t.app).get('/api/rag/search?q=Cricket%20Final&sport=cricket').set('Authorization', `Bearer ${token}`);
    assert.equal(api.status, 200);
    assert.equal(api.body.results.length, 1);
  });

  it('never returns an unpublished replay or highlight', async () => {
    const { executeSportsTool } = await import('../src/chat/sportsTools.js');
    const before = await executeSportsTool('get_available_recordings', { sport: 'cricket' });
    assert.equal(before.content[0].id, String(recording._id));
    await t.models.SourceVideo.updateOne({ _id: recording._id }, { published: false });
    await t.models.Clip.updateOne({ _id: clip._id }, { published: false });
    const after = await executeSportsTool('get_available_recordings', { sport: 'cricket' });
    assert.deepEqual(after.content, []);
    const { searchSports } = await import('../src/rag/sports.js');
    assert.deepEqual(await searchSports('Cricket Final', { sport: 'cricket' }), []);
  });
});
