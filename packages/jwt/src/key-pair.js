/**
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
 */

const { findKey } = require('lodash/fp');
const { jwtSign, jwtVerify } = require('./core');
const { AlgorithmKeyProfiles } = require('./credential-envelope-verifier');
const { publicJwkFromPrivateJwk } = require('./key-transformer');

const algFromJwk = (jwk) =>
  findKey(
    ({ kty, crv }) => kty === jwk.kty && crv === jwk.crv,
    AlgorithmKeyProfiles,
  );

// Signs with the private JWK and verifies with the public JWK, so it holds
// only when both belong to the same key pair.
const isMatchingKeyPair = async (privateJwk, publicJwk) => {
  try {
    const alg = algFromJwk(privateJwk);
    if (alg == null) {
      return false;
    }
    // jwtSign prefers the JWK's own alg, which may not suit its kty and crv.
    const jwt = await jwtSign({}, { ...privateJwk, alg });
    await jwtVerify(jwt, publicJwk);
    return true;
  } catch {
    return false;
  }
};

module.exports = { algFromJwk, isMatchingKeyPair, publicJwkFromPrivateJwk };
