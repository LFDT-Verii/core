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
const { generateJWAKeyPair } = require('@verii/crypto');
const { jwtDecode, jwtSign, jwtSignSymmetric } = require('..');

class JsonId {
  constructor(hex) {
    this.hex = hex;
  }

  toJSON() {
    return this.hex;
  }
}

class Profile {
  constructor(name) {
    this.name = name;
  }

  toJSON() {
    return { displayName: this.name };
  }
}

describe('jose 5 claim serialization', () => {
  const id = new JsonId('0123456789abcdef01234567');
  const payload = {
    id,
    date: new Date('2025-01-02T03:04:05Z'),
    bytes: Buffer.from([0, 127, 255]),
    nested: { profile: new Profile('Ada') },
  };
  const options = {
    iat: 1735787045,
    issuer: new JsonId('0123456789abcdef01234568'),
    subject: id,
    jti: new JsonId('0123456789abcdef01234569'),
    audience: ['wallet', new JsonId('0123456789abcdef0123456a')],
  };
  const claims = {
    ...payload,
    iat: options.iat,
    iss: options.issuer,
    sub: options.subject,
    jti: options.jti,
    aud: options.audience,
  };
  const secret = 'test signing secret';
  const signWithKey = (keyAlgorithm, alg) =>
    jwtSign(payload, generateJWAKeyPair(keyAlgorithm).privateKey, {
      ...options,
      alg,
    });
  const signHs256 = () =>
    jwtSign(payload, secret, { ...options, alg: 'HS256' });
  const signSymmetric = (input) => jwtSignSymmetric(input, secret);
  const nestedJson = { item: { toJSON: () => 'value' } };
  const fromNullParent = Object.assign(
    Object.create(Object.create(null)),
    nestedJson,
  );
  const noPrototype = Object.assign(Object.create(null), nestedJson);

  const cases = [
    ['jwtSign ES256K', () => signWithKey('SECP256K1', 'ES256K')],
    ['jwtSign ES256', () => signWithKey('ES256', 'ES256')],
    ['jwtSign HS256', signHs256],
    ['jwtSignSymmetric', signSymmetric],
    ['a payload with a null-prototype parent', signSymmetric, fromNullParent],
    ['a payload with a null prototype', signSymmetric, noPrototype],
  ];

  cases.forEach(([name, sign, expected = claims]) => {
    it(`should preserve JSON claims with ${name}`, async () => {
      expect(jwtDecode(await sign(expected)).payload).toEqual(
        JSON.parse(JSON.stringify(expected)),
      );
    });
  });
});
