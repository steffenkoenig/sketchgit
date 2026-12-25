import { describe, expect, it } from 'vitest';
import { findViolations, isAllowed } from './check-licenses.mjs';

describe('isAllowed', () => {
  it.each(['MIT', '(MIT OR GPL-3.0)', 'MIT AND ISC', 'GPL-3.0 OR MIT AND ISC', '(GPL-3.0 OR MIT) AND ISC'])('allows %s', (license) => {
    expect(isAllowed(license)).toBe(true);
  });

  it.each(['GPL-3.0', 'AGPL-3.0', 'MIT-0', 'MIT AND GPL-3.0', '(MIT OR ISC) AND GPL-3.0', 'MIT WITH some-exception', ''])(
    'refuses %s',
    (license) => {
      expect(isAllowed(license)).toBe(false);
    },
  );
});

describe('findViolations', () => {
  const check = (packages) => findViolations({ packages: { '': { license: 'GPL-3.0' }, ...packages } });

  it('names production packages with other licenses, also nested ones', () => {
    expect(check({
      'node_modules/fine': { version: '1.0.0', license: 'MIT' },
      'node_modules/fine/node_modules/@scope/bad': { version: '2.0.0', license: 'AGPL-3.0' },
      'node_modules/silent': { version: '3.0.0' },
    })).toEqual(['@scope/bad@2.0.0: AGPL-3.0', 'silent@3.0.0: no license given']);
  });

  it('ignores development packages', () => {
    expect(check({ 'node_modules/tool': { version: '1.0.0', license: 'GPL-3.0', dev: true } })).toEqual([]);
  });

  it('accepts an exception only with the license it was made for', () => {
    expect(check({ 'node_modules/elkjs': { version: '1.0.0', license: 'EPL-2.0' } })).toEqual([]);
    expect(check({ 'node_modules/other': { version: '1.0.0', license: 'EPL-2.0' } })).toEqual(['other@1.0.0: EPL-2.0']);
    expect(check({ 'node_modules/elkjs': { version: '2.0.0', license: 'GPL-3.0' } })).toEqual(['elkjs@2.0.0: GPL-3.0']);
  });
});
