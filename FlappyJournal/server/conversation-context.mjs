// Journal chat context follows the connection that produced it. A closed
// connection can be garbage collected along with all its previous messages.
const histories = new WeakMap();
const maxTurns = 8;
const maxCharactersPerTurn = 2048;

export function previousTurns(connection, currentMessage) {
  if (!connection || typeof connection !== 'object' || typeof currentMessage !== 'string') return [];
  const history = histories.get(connection) || [];
  const prior = history.slice();
  history.push({ summary: currentMessage.slice(0, maxCharactersPerTurn) });
  if (history.length > maxTurns) history.shift();
  histories.set(connection, history);
  return prior;
}
