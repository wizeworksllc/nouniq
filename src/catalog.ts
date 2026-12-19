/** Only pass services returned by the requester's workspace catalog. */
export type CatalogEntry = { definition: string; summary: string; searchPhrases: string };

const filler = new Set('a an and are as at can could do for from get help i in is it me my need of on our please the to want we with would'.split(' '));

function normalize(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function findServices<T extends CatalogEntry>(catalog: T[], input: string) {
  if (!input.trim()) return catalog.map(service => ({ service, phrase: '' }));
  const query = normalize(input);
  if (!query) return [];
  const words = [...new Set(query.split(' ').filter(word => !filler.has(word)))];
  function score(text: string, allowSubstring = false) {
    const field = normalize(text);
    if (!field) return 0;
    if (query === field) return 100;
    if (allowSubstring && field.includes(query)) return 80;
    const tokens = new Set(field.split(' '));
    const count = words.filter(word => tokens.has(word)).length;
    return count && count * 2 >= words.length ? 60 * count / words.length : 0;
  }
  return catalog.map(service => {
    const titleScore = score(service.definition, true);
    let best = titleScore ? titleScore + 10 : 0;
    let phrase = '';
    for (const example of service.searchPhrases.split('\n').map(s => s.trim()).filter(Boolean)) {
      const relevance = score(example);
      if (relevance > best) { best = relevance; phrase = example; }
    }
    const descriptionScore = score(service.summary) * 0.7;
    if (descriptionScore > best) { best = descriptionScore; phrase = ''; }
    return { service, phrase, best };
  }).filter(match => match.best > 0).sort((a, b) => b.best - a.best);
}
