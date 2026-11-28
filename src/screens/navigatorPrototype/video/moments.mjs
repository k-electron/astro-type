// PROTOTYPE (#193): the moments' ids and surfaces, read from story.ts.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../story.ts', import.meta.url), 'utf8');
const ids = [
  ...src.matchAll(
    /^ {4}id: '([^']+)',\n {4}chapter: '((?:[^'\\]|\\.)*)',\n {4}day: '([^']+)',\n {4}primary: '(\w+)',\n {4}surfaces: \[([^\]]+)\]/gm,
  ),
];
export const MOMENTS = ids.map((m) => ({
  id: m[1],
  chapter: m[2].replace(/\\'/g, "'"),
  day: m[3],
  primary: m[4],
  surfaces: m[5].match(/\w+/g),
}));
