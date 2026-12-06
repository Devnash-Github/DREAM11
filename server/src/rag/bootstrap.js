import { geminiConfigured } from '../services/gemini.js';
import { ensureSportsVectorIndex, startSportsSync } from './sports.js';

/** Runs once at boot, in the background: make sure the index exists and an empty catalog gets filled. */
export async function bootstrapRag() {
  if (process.env.RAG_BOOTSTRAP === 'off') return;
  const index = geminiConfigured() ? await ensureSportsVectorIndex((m) => console.warn(`[rag] ${m}`)) : 'not configured';
  console.log(`[rag] sports vector index: ${index}`);
  const { started } = await startSportsSync();
  console.log(`[rag] sports sync ${started ? 'started' : 'already running'}`);
}
