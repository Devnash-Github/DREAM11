// Choose real sports sources before the Gemini call. Each returned tool is bounded and public.
const SPORTS = ['cricket', 'football', 'hockey', 'basketball', 'tennis', 'badminton', 'kabaddi', 'athletics'];
const sportIn = (message) => SPORTS.find((sport) => new RegExp(`\\b${sport}\\b`, 'i').test(message))
  || (/क्रिकेट/u.test(message) ? 'cricket' : undefined);

/** Sports turns may need verified data; ordinary knowledge turns can go straight to Gemini. */
export function needsSportsLookup(message, history = []) {
  const sportsTerms = /\b(?:cricket|football|soccer|hockey|basketball|tennis|badminton|kabaddi|athletics|olympics?|fifa|ipl|nba|nfl|sports?|athlete|player|tournament|fixture|score|goal|wicket|innings|replay|highlight|watchlist|my list|world cup|championship)\b|क्रिकेट|मैच|स्कोर|खेल/iu;
  const current = sportsTerms.test(message)
    || /\b(?:meri list|mere saved|saved matches)\b/iu.test(message)
    || /\b(?:match|matches|game|games)\b/iu.test(message) && /\b(?:team|won|winning|played|live|upcoming|today|yesterday|final|league)\b/iu.test(message);
  if (current) return true;
  const followup = /^(?:and |what about |how about |when |where |who |which |is it |are they |do we |show me |more |another |them|it\b)/iu.test(message.trim())
    && !/\b(?:code|coding|program|python|javascript|science|math|write|essay|email|algorithm)\b/iu.test(message);
  return followup && history.slice(-4).some((item) => sportsTerms.test(item.parts?.[0]?.text || ''));
}

export function pickLookups(message) {
  if (/\b(?:my list|saved|bookmarks|watchlist|meri list)\b|मेरी सूची|मेरी लिस्ट/iu.test(message)) return [{ name: 'get_my_list', args: {} }];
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
