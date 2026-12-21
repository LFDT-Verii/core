/*
 * Copyright 2026 Velocity Team
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

const { describe, it } = require('node:test');
const { expect } = require('expect');
const { generateJWAKeyPair } = require('@verii/crypto');
const { isMatchingKeyPair, jwtSign, jwtVerify } = require('..');

describe('jose 5 JWK metadata compatibility', () => {
  const { privateKey, publicKey } = generateJWAKeyPair('ES256');
  const payload = { sub: 'test-subject' };
  const signAndVerify = async (privateMetadata, publicMetadata) => {
    const jwt = await jwtSign(
      payload,
      { ...privateKey, ...privateMetadata },
      { alg: 'ES256' },
    );
    expect(
      await jwtVerify(jwt, { ...publicKey, ...publicMetadata }),
    ).toMatchObject({ payload });
  };
  const matches = (privateMetadata) =>
    expect(
      isMatchingKeyPair({ ...privateKey, ...privateMetadata }, publicKey),
    ).resolves.toBe(true);

  const cases = [
    ['sign with string key_ops', signAndVerify, { key_ops: 'sign' }],
    ['sign with mixed key_ops', signAndVerify, { key_ops: ['sign', 'verify'] }],
    ['sign with string ext', signAndVerify, { ext: 'true' }],
    ['verify with sign-only key_ops', signAndVerify, {}, { key_ops: ['sign'] }],
    ['verify with string ext', signAndVerify, {}, { ext: 'true' }],
    ['match keys with string key_ops', matches, { key_ops: 'sign' }],
  ];

  cases.forEach(([name, check, ...metadata]) => {
    it(`should ${name}`, () => check(...metadata));
  });
});
