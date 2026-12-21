/*
 * Copyright 2026 Velocity Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */

const { describe, it } = require('node:test');
const { expect } = require('expect');
const {
  openid4vcHash,
} = require('../../src/entities/openid4vci/domain/openid4vc-hash');

// FIPS 180-2 test vectors for "abc"
const SHA256_ABC =
  'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const SHA384_ABC =
  'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7';

describe('openid4vcHash', () => {
  it('hashes a string with the named algorithm', () => {
    expect(Buffer.from(openid4vcHash('abc', 'sha-256')).toString('hex')).toBe(
      SHA256_ABC,
    );
    expect(Buffer.from(openid4vcHash('abc', 'sha-384')).toString('hex')).toBe(
      SHA384_ABC,
    );
  });

  it('hashes an ArrayBuffer', () => {
    const data = new TextEncoder().encode('abc').buffer;

    expect(Buffer.from(openid4vcHash(data, 'sha-256')).toString('hex')).toBe(
      SHA256_ABC,
    );
  });
});
