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

// jose 6 dropped ES256K, so node:crypto signs and verifies it while jose
// still builds and validates the claims.

const {
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} = require('node:crypto');
const { promisify } = require('node:util');
const { UnsecuredJWT, base64url, errors } = require('jose');

const ES256K = 'ES256K';

// The async forms run in the threadpool, as jose's do, instead of blocking
// the event loop.
const signAsync = promisify(sign);
const verifyAsync = promisify(verify);

const es256kJwsVerify = async (jws, header, jwk, options) => {
  const encodedPayload = await verifyCompactJws(jws, header, jwk, options);
  return JSON.parse(new TextDecoder().decode(base64url.decode(encodedPayload)));
};

const es256kJwtVerify = async (jwt, header, jwk, options) => {
  const encodedPayload = await verifyCompactJws(jwt, header, jwk, options);
  const unsecuredHeader = base64url.encode(
    JSON.stringify({ alg: 'none', typ: header.typ }),
  );
  return UnsecuredJWT.decode(`${unsecuredHeader}.${encodedPayload}.`, options)
    .payload;
};

// Takes an UnsecuredJWT so that jose's builders set the claims.
const es256kSign = async (unsecuredJwt, header, jwk) => {
  assertNoCriticalHeader(header);
  const [, encodedPayload] = unsecuredJwt.encode().split('.');
  const signingInput = `${base64url.encode(JSON.stringify(header))}.${encodedPayload}`;
  const signature = await signAsync('sha256', Buffer.from(signingInput), {
    key: secp256k1Key(createPrivateKey({ key: jwk, format: 'jwk' })),
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64url.encode(signature)}`;
};

const verifyCompactJws = async (jws, header, jwk, { algorithms }) => {
  assertAlgorithmAllowed(algorithms);
  assertNoCriticalHeader(header);
  const [encodedHeader, encodedPayload, encodedSignature] =
    splitCompactJws(jws);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const key = secp256k1Key(createPublicKey({ key: jwk, format: 'jwk' }));
  if (!(await isValidSignature(signingInput, key, encodedSignature))) {
    throw new errors.JWSSignatureVerificationFailed();
  }
  return encodedPayload;
};

const assertNoCriticalHeader = (header) => {
  if (header.crit !== undefined) {
    throw new errors.JOSENotSupported(
      '"crit" (Critical) Header Parameter is not supported',
    );
  }
};

const assertAlgorithmAllowed = (algorithms) => {
  if (algorithms === undefined) {
    return;
  }
  if (!isArrayOfStrings(algorithms)) {
    throw new TypeError('"algorithms" option must be an array of strings');
  }
  if (!algorithms.includes(ES256K)) {
    throw new errors.JOSEAlgNotAllowed(
      '"alg" (Algorithm) Header Parameter value not allowed',
    );
  }
};

const isArrayOfStrings = (value) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const secp256k1Key = (keyObject) => {
  if (keyObject.asymmetricKeyDetails?.namedCurve !== 'secp256k1') {
    throw new TypeError(
      'Invalid key for the ES256K algorithm, its curve must be secp256k1',
    );
  }
  return keyObject;
};

const splitCompactJws = (jws) => {
  const parts = jws.split('.');
  if (parts.length !== 3) {
    throw new errors.JWSInvalid('Invalid Compact JWS');
  }
  return parts;
};

const isValidSignature = async (signingInput, key, encodedSignature) => {
  try {
    return await verifyAsync(
      'sha256',
      Buffer.from(signingInput),
      { key, dsaEncoding: 'ieee-p1363' },
      base64url.decode(encodedSignature),
    );
  } catch {
    return false;
  }
};

module.exports = { ES256K, es256kJwsVerify, es256kJwtVerify, es256kSign };
