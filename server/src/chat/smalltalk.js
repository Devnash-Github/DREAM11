import { BOT_NAME } from './persona.js';

const ANSWERS = {
  greet: {
    en: `Hey! I'm ${BOT_NAME}. Ask me about sports, coding, science, writing, math or everyday questions!`,
    hi: `नमस्ते! मैं ${BOT_NAME} हूँ, आपका खेल साथी। मुझसे मैच, टीम, टूर्नामेंट, रीप्ले और हाइलाइट्स के बारे में पूछिए!`,
    hinglish: `Namaste! Main ${BOT_NAME} hoon, aapka sports companion. Matches, teams, replays aur highlights ke baare mein poochhiye!`,
  },
  thanks: { en: "You're welcome! Want to find a match or highlight?", hi: 'आपका स्वागत है! कोई मैच या हाइलाइट ढूँढें?', hinglish: 'Koi baat nahi! Koi match ya highlight dhoondhein?' },
  bye: { en: 'See you at the next match!', hi: 'अगले मैच में मिलते हैं!', hinglish: 'Agle match mein milte hain!' },
  about: {
    en: `I'm ${BOT_NAME}. I can help with general questions and find verified fixtures, replays and highlights on DREAM11.`,
    hi: `मैं ${BOT_NAME} हूँ। मैं DREAM11 पर मैच की जानकारी, उपलब्ध रीप्ले और हाइलाइट्स ढूँढ सकता हूँ।`,
    hinglish: `Main ${BOT_NAME} hoon. DREAM11 par fixtures, replays aur highlights dhoondh sakta hoon.`,
  },
};

const PATTERNS = {
  greet: /^(?:hi+|hello+|hey+|namaste|namaskar|good morning|good evening|नमस्ते|हेलो)(?: sporty)?$/iu,
  thanks: /^(?:thanks|thank you|thx|shukriya|dhanyavad|धन्यवाद|शुक्रिया)(?: sporty)?$/iu,
  bye: /^(?:bye|goodbye|see you|alvida|अलविदा)(?: sporty)?$/iu,
  about: /^(?:who are you|what can you do|your name|help|tum kaun ho|aap kaun ho|तुम कौन हो|आप कौन हैं)$/iu,
};

export function smallTalk(message, lang = 'en') {
  const text = message.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!text || text.split(' ').length > 6) return null;
  for (const [kind, pattern] of Object.entries(PATTERNS)) {
    if (pattern.test(text)) return ANSWERS[kind][lang] || ANSWERS[kind].en;
  }
  return null;
}
