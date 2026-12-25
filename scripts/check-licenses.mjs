/**
 * Fails when a production dependency has a license we do not allow.
 *
 * Reads package-lock.json, which also lists the optional packages of other
 * platforms, so the result does not depend on the machine it runs on.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALLOWED = new Set([
  'MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'CC0-1.0', 'Unlicense', '0BSD', 'LGPL-2.1',
  'LGPL-3.0-or-later', 'BlueOak-1.0.0', 'MPL-2.0', 'Python-2.0', 'CC-BY-4.0', 'OFL-1.1',
]);

// Licenses accepted for one package only, instead of for all.
const EXCEPTIONS = new Map([
  // Layout engine of Prisma Studio and of Mermaid, which loads it for diagrams that ask for it. Used unmodified.
  ['elkjs', 'EPL-2.0'],
  // Permissive, like MIT and BSD.
  ['@csstools/color-helpers', 'MIT-0'],
  ['@csstools/css-syntax-patches-for-csstree', 'MIT-0'],
  ['postal-mime', 'MIT-0'],
  ['pako', 'Zlib'],
]);

// Packages that name no license in package.json, but have a license file.
const FROM_LICENSE_FILE = new Map([['khroma', 'MIT']]);

/** Evaluates an SPDX expression: AND needs all parts, OR needs one, AND binds tighter. */
export function isAllowed(expression, exception) {
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? [];
  let position = 0;
  const operand = () => {
    const token = tokens[position++];
    if (token !== '(') return ALLOWED.has(token) || (token !== undefined && token === exception);
    const result = either();
    if (tokens[position++] !== ')') throw new Error(`Invalid license expression: ${expression}`);
    return result;
  };
  const both = () => {
    let result = operand();
    while (tokens[position] === 'AND') { position++; result = operand() && result; }
    return result;
  };
  const either = () => {
    let result = both();
    while (tokens[position] === 'OR') { position++; result = both() || result; }
    return result;
  };
  const result = either();
  // Anything left over, such as "WITH some-exception", is for a person to decide.
  return result && position === tokens.length;
}

/** Returns "name@version: license" for every production package that is not allowed. */
export function findViolations(lockfile) {
  return Object.entries(lockfile.packages)
    .filter(([path, info]) => path && !info.dev && !info.link)
    .map(([path, { version, license }]) => {
      const name = path.split('node_modules/').at(-1);
      return { name, version, license: license ?? FROM_LICENSE_FILE.get(name) };
    })
    .filter(({ name, license }) => !license || !isAllowed(license, EXCEPTIONS.get(name)))
    .map(({ name, version, license }) => `${name}@${version}: ${license ?? 'no license given'}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const violations = findViolations(JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')));
  if (violations.length > 0) {
    console.error(`Production dependencies with a license that is not allowed:\n${violations.join('\n')}`);
    process.exit(1);
  }
  console.info('All production dependencies have an allowed license.');
}
