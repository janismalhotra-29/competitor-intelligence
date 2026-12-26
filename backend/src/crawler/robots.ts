export type RobotsRule = { allow: boolean; path: string };

/** The rules that apply to everyone (`User-agent: *`). Rules for named bots, such as GPTBot, are not ours. */
export function parseRobots(text: string): RobotsRule[] {
  const rules: RobotsRule[] = [];
  let agents: string[] = [];
  let inRules = false;

  for (const line of text.split(/\r?\n/)) {
    const [, field, value] = line.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!field) continue;

    switch (field.toLowerCase()) {
      case 'user-agent':
        // Several names in a row share the rules below them
        if (inRules) agents = [];
        inRules = false;
        agents.push(value);
        break;
      case 'allow':
      case 'disallow':
        inRules = true;
        if (value && agents.includes('*')) rules.push({ allow: field.toLowerCase() === 'allow', path: value });
        break;
    }
  }
  return rules;
}

/** `*` stands for any text and a final `$` for the end of the address. */
function matches(path: string, rule: string): boolean {
  const pattern = rule
    .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
    .replace(/\*+/g, '.*')
    .replace(/\$(?!$)/g, '\\$');
  return new RegExp(`^${pattern}`).test(path);
}

/** The longest matching rule wins, and "allow" wins a tie. */
export function isPathAllowed(rules: RobotsRule[], path: string): boolean {
  const [best] = rules
    .filter((rule) => matches(path, rule.path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return best?.allow ?? true;
}
