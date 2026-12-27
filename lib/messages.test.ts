import { describe, it, expect } from 'vitest';
import de from '../messages/de.json';
import en from '../messages/en.json';

function keys(value: object, path = ''): string[] {
  return Object.entries(value).flatMap(([name, child]) =>
    typeof child === 'object' ? keys(child as object, `${path}${name}.`) : [`${path}${name}`]);
}

describe('message catalogues', () => {
  it('have the same keys in English and German', () => {
    expect(keys(de).sort()).toEqual(keys(en).sort());
  });
});
