export function parseStoryTags(input: string): string[] {
  const seen = new Set<string>();
  return input.split(',').map((tag) => tag.trim().slice(0, 40).trimEnd()).filter((tag) => {
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 15);
}

export function applyStoryTags(current: string[], tags: string[], remove: boolean): string[] {
  if (remove) {
    const keys = new Set(tags.map((tag) => tag.toLowerCase()));
    return current.filter((tag) => !keys.has(tag.trim().toLowerCase()));
  }
  return parseStoryTags([...current, ...tags].join(','));
}
