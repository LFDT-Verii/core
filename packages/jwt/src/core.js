/**
 * Copyright 2023 Velocity Team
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

const {
  SignJWT,
  UnsecuredJWT,
  jwtVerify: joseJwtVerify,
  importJWK,
  calculateJwkThumbprint,
  decodeJwt,
  decodeProtectedHeader,
  compactVerify: joseJwsVerify,
  base64url,
} = require('jose');
const { default: canonicalize } = require('canonicalize');

const utf8Decoder = new TextDecoder('utf-8');
const { flow, isString, omit, split } = require('lodash/fp');
const { KeyAlgorithms } = require('@verii/crypto');
const {
  setIssuedAt,
  setOptionalNotBefore,
  setProtectedHeader,
  setOptionalJti,
  setOptionalIssuer,
  setOptionalAudience,
  setOptionalExpirationTime,
  setOptionalSubject,
} = require('./jwt-fp');
const {
  ES256K,
  es256kJwsVerify,
  es256kJwtVerify,
  es256kSign,
} = require('./es256k');
const {
  hexFromJwk,
  jwkFromSecp256k1Key,
  jwkFromStringified,
  publicJwkFromPrivateJwk,
  publicKeyFromPrivateKey,
  stringifyJwk,
} = require('./key-transformer');

const keyAlgorithmToJoseAlg = (keyAlgorithm = KeyAlgorithms.SECP256K1) =>
  keyAlgorithm === KeyAlgorithms.SECP256K1 ? 'ES256K' : keyAlgorithm;

const DEFAULT_ASYMMETRIC_ALG = 'ES256K';
const DEFAULT_SYMMETRIC_ALG = 'HS256';
const DERIVE_JWK_HEX_DEPRECATION_CODE = 'VERII_JWT_DEP001';

const emitDeriveJwkHexDeprecationWarning = () =>
  process.emitWarning(
    'Passing a hex key to deriveJwk is deprecated. Pass a JWK instead.',
    {
      code: DERIVE_JWK_HEX_DEPRECATION_CODE,
      type: 'DeprecationWarning',
    },
  );

const jwtSign = async (
  payload,
  keyOrSecret,
  {
    nbf,
    iat,
    jti,
    issuer,
    audience,
    subject,
    exp,
    expiresIn,
    alg: optionsAlg,
    ...options
  } = {},
) => {
  try {
    const alg = resolveSigningAlg(keyOrSecret, optionsAlg);
    const header = { typ: 'JWT', alg, ...options };
    const setClaims = flow(
      setOptionalNotBefore(nbf),
      setOptionalJti(toJsonValue(jti)),
      setOptionalIssuer(toJsonValue(issuer)),
      setOptionalAudience(toJsonValue(audience)),
      setOptionalExpirationTime(exp ?? expiresIn),
      setOptionalSubject(toJsonValue(subject)),
      setIssuedAt(iat),
    );
    const claims = toJsonClaims(payload);
    if (isEs256kKey(alg, keyOrSecret)) {
      return await es256kSign(
        setClaims(new UnsecuredJWT(claims)),
        header,
        keyOrSecret,
      );
    }
    return setProtectedHeader(header, setClaims(new SignJWT(claims))).sign(
      await toKeyOrSecret(keyOrSecret, alg),
    );
  } catch (error) /* istanbul ignore next */ {
    if (['test', 'development'].includes(process.env.NODE_ENV)) {
      console.error('Error signing the payload', error);
    }
    throw error;
  }
};

const jwtDecode = (jwt) => ({
  payload: decodeJwt(jwt),
  header: decodeProtectedHeader(jwt),
});

const safeJwtDecode = (jwt) => {
  try {
    return jwtDecode(jwt);
  } catch {
    return null;
  }
};

const jwtVerify = async (jwt, keyOrSecret, options = {}) => {
  const header = decodeProtectedHeader(jwt);
  const verificationKey = toVerificationKey(keyOrSecret);
  const verifyOptions = { clockTolerance: '120s', ...options };
  if (isEs256kKey(header.alg, verificationKey)) {
    const payload = await es256kJwtVerify(
      jwt,
      header,
      verificationKey,
      verifyOptions,
    );
    return { header, payload };
  }
  const { payload } = await joseJwtVerify(
    jwt,
    await toKeyOrSecret(verificationKey, header.alg),
    verifyOptions,
  );
  return { header, payload };
};

const jwsVerify = async (jws, keyOrSecret, options = {}) => {
  const header = decodeProtectedHeader(jws);
  const verificationKey = toVerificationKey(keyOrSecret);
  const verifyOptions = { clockTolerance: '120s', ...options };
  if (isEs256kKey(header.alg, verificationKey)) {
    const payload = await es256kJwsVerify(
      jws,
      header,
      verificationKey,
      verifyOptions,
    );
    return { header, payload };
  }
  const { payload } = await joseJwsVerify(
    jws,
    await toKeyOrSecret(verificationKey, header.alg),
    verifyOptions,
  );
  return { header, payload: JSON.parse(new TextDecoder().decode(payload)) };
};

const base64UrlToJwk = (base64String) => {
  const buffer = base64url.decode(base64String);
  return JSON.parse(utf8Decoder.decode(buffer));
};

const jwkToPublicBase64Url = (json) => base64url.encode(canonicalize(json));

const jwkThumbprint = calculateJwkThumbprint;

const jwtHeaderDecode = decodeProtectedHeader;

const tamperJwt = (jwt, mergeObj) => {
  const [headerBase64, payloadBase64, signatureBase64] = split('.', jwt);
  const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString());
  const tamperedPayload = {
    ...payload,
    ...mergeObj,
  };
  const tamperedPayloadJson = JSON.stringify(tamperedPayload);
  const tamperedPayloadBuffer = Buffer.from(tamperedPayloadJson);
  const tamperedPayloadBase64String = tamperedPayloadBuffer.toString('base64');
  const trimmedStr = tamperedPayloadBase64String.replace(/=+$/, '');
  return `${headerBase64}.${trimmedStr}.${signatureBase64}`;
};

const jwtSignSymmetric = async (payload, key, { alg = 'HS256' } = {}) => {
  const secret = new TextEncoder().encode(key);
  const result = await new SignJWT(toJsonClaims(payload))
    .setProtectedHeader({ alg })
    .sign(secret);
  return result;
};

const deriveJwk = (jwt, key) => {
  const candidate = key != null ? key : jwtDecode(jwt)?.header?.jwk;
  if (candidate != null && typeof candidate === 'object') {
    return candidate;
  }
  emitDeriveJwkHexDeprecationWarning();
  return jwkFromSecp256k1Key(candidate, false);
};

const resolveSigningAlg = (keyOrSecret, optionsAlg) =>
  keyAlgorithmToJoseAlg(
    isString(keyOrSecret)
      ? (optionsAlg ?? DEFAULT_SYMMETRIC_ALG)
      : (keyOrSecret.alg ?? optionsAlg ?? DEFAULT_ASYMMETRIC_ALG),
  );

// jose 6 structuredClones the claims, which loses toJSON (an ObjectId signs as
// its internals), so they are serialized as jose 5 did. Anything else goes to
// jose unchanged.
const toJsonClaims = (payload) =>
  isClaimsSet(payload) ? toJsonValue(payload) : payload;

// jose 6's claims-set check, which jose doesn't export.
const isClaimsSet = (payload) => {
  if (Object.prototype.toString.call(payload) !== '[object Object]') {
    return false;
  }
  const prototype = Object.getPrototypeOf(payload);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
};

// jose 6's claim setters also refuse non-string iss, sub, jti and aud values
// that jose 5 serialized, such as an ObjectId.
const toJsonValue = (value) =>
  value == null ? value : JSON.parse(JSON.stringify(value));

// A string secret stays on jose, whose errors don't quote it as node:crypto's do.
const isEs256kKey = (alg, keyOrSecret) =>
  alg === ES256K && !isString(keyOrSecret);

// jose 5 ignored ext and key_ops. jose 6 rejects a non-boolean ext or a
// non-array key_ops, refuses key_ops that lack the operation, such as ['sign']
// for verification, and imports the key with key_ops as its WebCrypto usages,
// which fail for ['sign', 'verify'] on an EC private key. So both are dropped.
const toKeyOrSecret = (keyOrSecret, alg) =>
  isString(keyOrSecret)
    ? new TextEncoder().encode(keyOrSecret)
    : importJWK(omit(['ext', 'key_ops'], keyOrSecret), alg);

// jose 6 refuses private keys for verification, and node:crypto rejects a
// private JWK whose private members don't match its public ones.
const toVerificationKey = (keyOrSecret) =>
  isString(keyOrSecret) ? keyOrSecret : publicJwkFromPrivateJwk(keyOrSecret);

module.exports = {
  deriveJwk,
  hexFromJwk,
  jwkFromSecp256k1Key,
  jwkFromStringified,
  jwtDecode,
  jwtHeaderDecode,
  jwtSign,
  jwtSignSymmetric,
  jwkThumbprint,
  jwsVerify,
  jwtVerify,
  publicKeyFromPrivateKey,
  safeJwtDecode,
  stringifyJwk,
  tamperJwt,
  base64UrlToJwk,
  jwkToPublicBase64Url,
  keyAlgorithmToJoseAlg,
};
