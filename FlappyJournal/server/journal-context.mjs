import { bayesianContextInjector } from './bayesian-context-injector.js';
import { emotionalContextInjector } from './emotional-context-injector.js';
import { mathematicalContextInjector } from './mathematical-context-injector.js';

const maxBodyBytes = 128 * 1024;

export function journalStatus() {
  const math = mathematicalContextInjector.getCurrentMathematicalState();
  const emotion = emotionalContextInjector.getCurrentEmotionalState();
  const bayes = bayesianContextInjector.getCurrentBayesianState();
  const modules = [
    { name: 'mathematical-context', ready: math.isActive && Number.isFinite(math.calculations.timestamp) },
    { name: 'emotional-context', ready: emotion.isActive && Number.isFinite(emotion.resonanceLevel) },
    { name: 'bayesian-context', ready: bayes.isActive && bayes.beliefs.length > 0 && bayes.goals.length > 0 }
  ];
  return { service: 'featherweight-core', mode: 'journal', ready: modules.every(module => module.ready), modules };
}

export function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

export async function handleJournalContext(req, res) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return send(res, 415, { error: 'Expected application/json' });
  }

  if (Number(req.headers['content-length']) > maxBodyBytes) {
    return send(res, 413, { error: 'Body exceeds 128 KiB' });
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBodyBytes) return send(res, 413, { error: 'Body exceeds 128 KiB' });
    chunks.push(chunk);
  }

  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return send(res, 400, { error: 'Invalid JSON' });
  }
  if (typeof input?.text !== 'string' || !input.text.trim()) {
    return send(res, 400, { error: 'Expected a nonempty text field' });
  }

  const { detectedEmotions, primaryEmotion } = emotionalContextInjector.analyzeUserEmotionalContext(input.text);
  return send(res, 200, { method: 'keyword', primaryEmotion, detectedEmotions });
}
