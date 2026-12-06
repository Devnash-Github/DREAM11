// Choose real sports sources before the Gemini call. Each returned tool is bounded and public.
const SPORTS = ['cricket', 'football', 'hockey', 'basketball', 'tennis', 'badminton', 'kabaddi', 'athletics'];
const sportIn = (message) => SPORTS.find((sport) => new RegExp(`\\b${sport}\\b`, 'i').test(message))
  || (/क्रिकेट/u.test(message) ? 'cricket' : undefined);

export function pickLookups(message) {
  if (/\b(?:my list|saved|bookmarks|watchlist)\b|मेरी सूची|मेरी लिस्ट/iu.test(message)) return [{ name: 'get_my_list', args: {} }];
  const sport = sportIn(message);
  const args = sport ? { sport } : {};
  const fixture = /\b(?:match|matches|fixture|fixtures|score|result|upcoming|today|tomorrow|live|schedule)\b|मैच|स्कोर|आगामी/iu.test(message);
  const replay = /\b(?:recording|recordings|replay|replays|full match|full event|watch|video|videos|uploaded)\b|रिकॉर्डिंग|वीडियो/iu.test(message);
  const highlight = /\b(?:highlight|highlights|clip|clips|moment|moments)\b|हाइलाइट|क्लिप/iu.test(message);
  const out = [];
  if (fixture) out.push({ name: 'get_sports_fixtures', args });
  if (replay) out.push({ name: 'get_available_recordings', args });
  if (highlight) out.push({ name: 'get_published_highlights', args });
  if (!out.length) out.push({ name: 'search_sports_catalog', args: { query: message, ...args } });
  return out.slice(0, 3);
}
