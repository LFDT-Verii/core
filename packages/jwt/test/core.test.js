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
  createPrivateKey,
  createPublicKey,
  sign,
  webcrypto,
} = require('node:crypto');
const { before, describe, it, mock } = require('node:test');
const { expect } = require('expect');

const {
  jwtVerify: joseJwtVerify,
  generateKeyPair: joseGenerateKeyPair,
  SignJWT,
  errors,
  exportJWK,
} = require('jose');
const { generateJWAKeyPair, generateKeyPair } = require('@verii/crypto');
const { nanoid } = require('nanoid');
const { URLSAFE_BASE64_FORMAT } = require('@verii/test-regexes');
const {
  jwtSign,
  jwtSignSymmetric,
  jwtDecode,
  jwtVerify,
  jwsVerify,
  jwkFromSecp256k1Key,
  tamperJwt,
  deriveJwk,
  safeJwtDecode,
  jwkToPublicBase64Url,
  base64UrlToJwk,
} = require('../src/core');
const { generateDocJwt, publicJwkFromPrivateJwk } = require('../index');
const jose5Fixtures = require('./fixtures/es256k-jose5.json');

const es256kHeader = { typ: 'JWT', alg: 'ES256K' };
const criticalHeader = { crit: ['example'], example: true };
const iat = 1700000000;
const currentDate = new Date(iat * 1000);
const halfOrder =
  0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n / 2n;

const hasHighS = (token) => {
  const signature = Buffer.from(token.split('.')[2], 'base64url');
  return BigInt(`0x${signature.subarray(32).toString('hex')}`) > halfOrder;
};

describe('JWT Tests', () => {
  let secp256kKeyPair;
  let es256JoseKeyPair;
  let es256KeyPair;
  let rs256KeyPair;
  let hs384Secret;
  let hs384JoseSecret;
  before(async () => {
    secp256kKeyPair = generateKeyPair({ format: 'jwk' });
    rs256KeyPair = generateJWAKeyPair('RS256');
    es256JoseKeyPair = await joseGenerateKeyPair('ES256');
    es256KeyPair = {
      privateKey: await exportJWK(es256JoseKeyPair.privateKey),
      publicKey: await exportJWK(es256JoseKeyPair.publicKey),
    };
    hs384Secret = nanoid(64);
    hs384JoseSecret = new TextEncoder().encode(hs384Secret);
  });

  const payload = {
    field: 'value',
  };

  describe('Generate simple JWT', () => {
    it('Should sign HMAC JWTs from generic payload', async () => {
      const genericPayload = { field: 'value' };
      const result = await jwtSign(genericPayload, hs384Secret, {
        alg: 'HS384',
      });
      const verified = await joseJwtVerify(result, hs384JoseSecret);

      expect(verified).toEqual({
        payload: {
          ...payload,
          iat: expect.any(Number),
        },
        protectedHeader: {
          alg: 'HS384',
          typ: 'JWT',
        },
      });
    });

    it('Should generate JWT from generic payload using ES256', async () => {
      const genericPayload = { field: 'value' };
      const result = await jwtSign(genericPayload, es256KeyPair.privateKey, {
        alg: 'ES256',
      });
      const verified = await joseJwtVerify(result, es256JoseKeyPair.publicKey);

      expect(verified).toEqual({
        payload: {
          ...payload,
          iat: expect.any(Number),
        },
        protectedHeader: {
          alg: 'ES256',
          typ: 'JWT',
        },
      });
    });

    it('cross-verifies ES256K with jose 5 and keeps the same header and claim bytes', async () => {
      const options = {
        iat,
        nbf: iat,
        exp: iat + 300,
        jti: 'jwt-1',
        issuer: 'issuer',
        audience: ['holder', 'verifier'],
        subject: 'subject',
        kid: 'issuer-key',
      };
      const protectedHeader = { ...es256kHeader, kid: options.kid };
      const privateKey = createPrivateKey({
        key: secp256kKeyPair.privateKey,
        format: 'jwk',
      });
      const publicKey = createPublicKey(privateKey);
      const reference = await new SignJWT(payload)
        .setNotBefore(options.nbf)
        .setJti(options.jti)
        .setIssuer(options.issuer)
        .setAudience(options.audience)
        .setExpirationTime(options.exp)
        .setSubject(options.subject)
        .setIssuedAt(options.iat)
        .setProtectedHeader(protectedHeader)
        .sign(privateKey);
      const actual = await jwtSign(
        payload,
        secp256kKeyPair.privateKey,
        options,
      );

      expect(actual.split('.').slice(0, 2)).toEqual(
        reference.split('.').slice(0, 2),
      );
      const verified = await joseJwtVerify(actual, publicKey, { currentDate });
      const expected = { header: protectedHeader, payload: verified.payload };
      await expect(
        jwtVerify(reference, secp256kKeyPair.publicKey, { currentDate }),
      ).resolves.toEqual(expected);
      await expect(
        jwsVerify(reference, secp256kKeyPair.publicKey),
      ).resolves.toEqual(expected);
    });

    it('should produce high-S ES256K signatures', async () => {
      const tokens = await Promise.all(
        Array.from({ length: 64 }, () =>
          jwtSign(payload, secp256kKeyPair.privateKey, { iat }),
        ),
      );
      expect(tokens.some(hasHighS)).toEqual(true);
    });

    it('should reject a pre-built SignJWT as the payload', async () => {
      await expect(
        jwtSign(new SignJWT(payload), secp256kKeyPair.privateKey),
      ).rejects.toBeInstanceOf(TypeError);
    });

    it('should reject a critical header when signing ES256K', async () => {
      await expect(
        jwtSign(payload, secp256kKeyPair.privateKey, criticalHeader),
      ).rejects.toBeInstanceOf(errors.JOSENotSupported);
    });

    it('should generate a ed25519 jwt', async () => {
      const edKeyPair = await joseGenerateKeyPair('EdDSA', { crv: 'Ed25519' });
      const privateJwk = await exportJWK(edKeyPair.privateKey);
      const publicJwk = await exportJWK(edKeyPair.publicKey);

      const docJwt = await generateDocJwt({ nonce: '123' }, privateJwk, {
        alg: 'EdDSA',
      });
      expect(docJwt).toMatch(/eyJ0eXAiOiJKV1QiLCJhbG/);
      expect(await jwtVerify(docJwt, publicJwk)).toEqual({
        header: { jwk: publicJwk, alg: 'EdDSA', typ: 'JWT' },
        payload: {
          nonce: '123',
          iat: expect.any(Number),
          nbf: expect.any(Number),
        },
      });
    });
  });

  describe('Generate symmetric JWT', () => {
    const secret =
      'cc7e0d44fd473002f1c42167459001140ec6389b7353f8088f4d9a95f2f596f2';
    const encodedSecret = new TextEncoder().encode(secret);

    it('should generate a simmetric jwt', async () => {
      const result = await jwtSignSymmetric(payload, secret);
      const verified = await joseJwtVerify(result, encodedSecret);
      expect(verified).toEqual({
        payload: {
          ...payload,
        },
        protectedHeader: {
          alg: 'HS256',
        },
      });
    });
  });

  describe('Decode JWT', () => {
    it('Should throw if badly formatted', () => {
      expect(() => jwtDecode(`break-${jose5Fixtures[0].token}`)).toThrow(Error);
    });

    it('Should decode JWT using secp256k1', () => {
      const { token, payload: claims } = jose5Fixtures[0];
      expect(jwtDecode(token)).toEqual({
        header: es256kHeader,
        payload: claims,
      });
    });

    it('Should decode JWT using ES256', async () => {
      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: 'ES256' })
        .sign(es256JoseKeyPair.privateKey);

      const decoded = jwtDecode(jwt);

      expect(decoded).toEqual({
        header: {
          alg: 'ES256',
          kid: es256KeyPair.kid,
        },
        payload,
      });
    });

    it('Should decode JWT using HS384', async () => {
      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: 'HS384' })
        .sign(hs384JoseSecret);

      const decoded = jwtDecode(jwt);

      expect(decoded).toEqual({
        header: {
          alg: 'HS384',
          kid: es256KeyPair.kid,
        },
        payload,
      });
    });
  });

  describe('Safe Decode JWT', () => {
    const { token, payload: claims } = jose5Fixtures[0];

    it('Should return null if badly formatted', () => {
      expect(safeJwtDecode(`break-${token}`)).toBeNull();
    });

    it('Should decode JWT using secp256k1', () => {
      expect(safeJwtDecode(token)).toEqual({
        header: es256kHeader,
        payload: claims,
      });
    });
  });

  describe('Verify JWT', () => {
    const [highSFixture] = jose5Fixtures;
    for (const {
      name,
      highS,
      token,
      publicJwk,
      payload: claims,
      key = publicJwk,
    } of [
      ...jose5Fixtures,
      {
        ...highSFixture,
        name: 'high-S with an unusable private JWK member',
        key: { ...highSFixture.publicJwk, d: 'AA' },
      },
    ]) {
      it(`should verify the jose 5 fixture as JWT and JWS (${name})`, async () => {
        expect(hasHighS(token)).toEqual(highS);
        const expected = { header: es256kHeader, payload: claims };
        await expect(jwtVerify(token, key)).resolves.toEqual(expected);
        await expect(jwsVerify(token, key)).resolves.toEqual(expected);
      });
    }

    const rejectedCases = [
      [
        'exp at the default tolerance boundary',
        { exp: iat - 120 },
        {},
        errors.JWTExpired,
      ],
      [
        'nbf beyond the default tolerance',
        { nbf: iat + 121 },
        {},
        errors.JWTClaimValidationFailed,
      ],
      [
        'iss',
        { iss: 'issuer' },
        { issuer: 'another-issuer' },
        errors.JWTClaimValidationFailed,
      ],
      [
        'aud',
        { aud: ['holder'] },
        { audience: 'another-holder' },
        errors.JWTClaimValidationFailed,
      ],
      [
        'exp at the overridden tolerance boundary',
        { exp: iat - 10 },
        { clockTolerance: '10s' },
        errors.JWTExpired,
      ],
      [
        'algorithms excluding ES256K',
        {},
        { algorithms: ['ES256'] },
        errors.JOSEAlgNotAllowed,
      ],
      ['algorithms set to null', {}, { algorithms: null }, TypeError],
      ['algorithms set to a string', {}, { algorithms: 'ES256K' }, TypeError],
      [
        'algorithms set to a mixed array',
        {},
        { algorithms: ['ES256K', 1] },
        TypeError,
      ],
    ];

    rejectedCases.forEach(([label, claims, options, ErrorClass]) => {
      it(`should match jose 5's rejection of ${label}`, async () => {
        const token = await jwtSign(
          { ...payload, ...claims },
          secp256kKeyPair.privateKey,
          { iat },
        );
        const reference = await joseJwtVerify(
          token,
          createPublicKey({
            key: secp256kKeyPair.publicKey,
            format: 'jwk',
          }),
          { clockTolerance: '120s', currentDate, ...options },
        ).catch((error) => error);
        expect(reference).toBeInstanceOf(ErrorClass);
        const error = await jwtVerify(token, secp256kKeyPair.publicKey, {
          currentDate,
          ...options,
        }).catch((reason) => reason);
        expect({
          constructor: error.constructor,
          code: error.code,
          message: error.message,
        }).toEqual({
          constructor: ErrorClass,
          code: reference.code,
          message: reference.message,
        });
      });
    });

    it('should accept claims within the default 120-second tolerance', async () => {
      const claims = { exp: iat - 119, nbf: iat + 120, iat: iat + 90 };
      const token = await jwtSign(claims, secp256kKeyPair.privateKey, {
        iat: claims.iat,
      });
      await expect(
        jwtVerify(token, secp256kKeyPair.publicKey, { currentDate }),
      ).resolves.toEqual({
        header: es256kHeader,
        payload: claims,
      });
    });

    it('Should verify JWT using HS384', async () => {
      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: 'HS384', typ: 'JWT' })
        .sign(hs384JoseSecret);

      const verified = await jwtVerify(jwt, hs384Secret);

      expect(verified).toEqual({
        payload,
        header: { alg: 'HS384', typ: 'JWT' },
      });
    });
  });

  describe('Verify JWS', () => {
    it('Should pass expired JWS using ES256K', async () => {
      const claims = { ...payload, exp: iat - 1000, iat: iat + 90 };
      const token = await jwtSign(claims, secp256kKeyPair.privateKey, {
        iat: claims.iat,
      });
      await expect(
        jwsVerify(token, secp256kKeyPair.publicKey, { currentDate }),
      ).resolves.toEqual({
        header: es256kHeader,
        payload: claims,
      });
    });

    it('Should verify JWS using HS384', async () => {
      const jwt = await new SignJWT(payload)
        .setProtectedHeader({ alg: 'HS384', typ: 'JWT' })
        .sign(hs384JoseSecret);

      const verified = await jwsVerify(jwt, hs384Secret);

      expect(verified).toEqual({
        payload,
        header: { alg: 'HS384', typ: 'JWT' },
      });
    });
  });

  describe('ES256K with a string secret', () => {
    const { token } = jose5Fixtures[0];
    const secretPrefix = 'dummy-hmac-secret';
    const dummySecret = `${secretPrefix}-not-real-0123456789`;

    for (const [name, call] of [
      ['jwtVerify', () => jwtVerify(token, dummySecret)],
      ['jwsVerify', () => jwsVerify(token, dummySecret)],
      ['jwtSign', () => jwtSign({}, dummySecret, { alg: 'ES256K' })],
    ]) {
      it(`should reject in ${name} without exposing the secret`, async () => {
        await expect(call()).rejects.toHaveProperty(
          'message',
          expect.not.stringContaining(secretPrefix),
        );
      });
    }
  });

  describe('ES256K verification failures', () => {
    const { token, publicJwk } = jose5Fixtures[0];
    const [encodedHeader, encodedPayload] = token.split('.');
    const signatureError = {
      constructor: errors.JWSSignatureVerificationFailed,
      code: 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
      message: 'signature verification failed',
    };

    const invalidSignatures = [
      [
        'a tampered payload',
        tamperJwt(token, { sub: 'other-holder' }),
        publicJwk,
      ],
      ['the wrong key', token, jose5Fixtures[1].publicJwk],
      ['a short signature', `${encodedHeader}.${encodedPayload}.AQ`, publicJwk],
    ];

    for (const [label, invalidToken, key] of invalidSignatures) {
      it(`should reject ${label} with the jose signature error`, async () => {
        await expect(jwtVerify(invalidToken, key)).rejects.toMatchObject(
          signatureError,
        );
        await expect(jwsVerify(invalidToken, key)).rejects.toMatchObject(
          signatureError,
        );
      });
    }

    it('should reject a critical header even when marked as understood', async () => {
      const options = { crit: { example: true } };
      const signingInput = [{ ...es256kHeader, ...criticalHeader }, payload]
        .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
        .join('.');
      const signature = sign('sha256', Buffer.from(signingInput), {
        key: createPrivateKey({
          key: secp256kKeyPair.privateKey,
          format: 'jwk',
        }),
        dsaEncoding: 'ieee-p1363',
      });
      const criticalToken = `${signingInput}.${signature.toString('base64url')}`;
      await expect(
        jwtVerify(criticalToken, secp256kKeyPair.publicKey, options),
      ).rejects.toBeInstanceOf(errors.JOSENotSupported);
      await expect(
        jwsVerify(criticalToken, secp256kKeyPair.publicKey, options),
      ).rejects.toBeInstanceOf(errors.JOSENotSupported);
    });

    for (const [name, getKeyPair] of [
      ['P-256', () => es256KeyPair],
      ['RSA', () => rs256KeyPair],
    ]) {
      it(`should refuse ${name} keys for ES256K`, async () => {
        const { privateKey, publicKey } = getKeyPair();
        await expect(
          jwtSign(payload, privateKey, { alg: 'ES256K', iat }),
        ).rejects.toBeInstanceOf(TypeError);
        await expect(jwtVerify(token, publicKey)).rejects.toBeInstanceOf(
          TypeError,
        );
        await expect(jwsVerify(token, publicKey)).rejects.toBeInstanceOf(
          TypeError,
        );
      });
    }
  });

  describe('Parse key', () => {
    for (const [alg, getKeyPair] of [
      ['ES256K', () => secp256kKeyPair],
      ['ES256', () => es256KeyPair],
      ['RS256', () => rs256KeyPair],
    ]) {
      it(`should sign and verify ${alg} with a private JWK that omits alg`, async () => {
        const { privateKey } = getKeyPair();
        const jwt = await jwtSign(payload, privateKey, { alg, iat });
        await expect(jwtVerify(jwt, privateKey)).resolves.toEqual({
          header: { alg, typ: 'JWT' },
          payload: { ...payload, iat },
        });
      });
    }

    it('should verify ES256 with WebCrypto JWKs whose key_ops only allow signing', async () => {
      const { privateKey } = await webcrypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify'],
      );
      const privateJwk = await webcrypto.subtle.exportKey('jwk', privateKey);
      const publicJwk = publicJwkFromPrivateJwk(privateJwk);
      expect(publicJwk.key_ops).toEqual(['sign']);
      const jwt = await jwtSign(payload, privateJwk, { alg: 'ES256', iat });
      const expected = {
        header: { alg: 'ES256', typ: 'JWT' },
        payload: { ...payload, iat },
      };
      await expect(jwtVerify(jwt, privateJwk)).resolves.toEqual(expected);
      await expect(jwtVerify(jwt, publicJwk)).resolves.toEqual(expected);
      await expect(jwsVerify(jwt, publicJwk)).resolves.toEqual(expected);
    });
  });

  describe('jwk / base64url conversions', () => {
    it('should convert from ec jwk to base64url & back', () => {
      const { publicKey, privateKey } = generateKeyPair({
        format: 'jwk',
        type: 'ec',
        curve: 'secp256k1',
      });
      expect(jwkToPublicBase64Url(publicKey)).toMatch(URLSAFE_BASE64_FORMAT);
      expect(jwkToPublicBase64Url(privateKey)).toMatch(URLSAFE_BASE64_FORMAT);
      expect(base64UrlToJwk(jwkToPublicBase64Url(publicKey))).toEqual(
        publicKey,
      );
      expect(base64UrlToJwk(jwkToPublicBase64Url(privateKey))).toEqual(
        privateKey,
      );
    });
    it('should convert from rsa jwk to base64url & back', () => {
      const { publicKey, privateKey } = generateKeyPair({
        format: 'jwk',
        type: 'rsa',
        modulusLength: 2048,
      });
      expect(jwkToPublicBase64Url(publicKey)).toMatch(URLSAFE_BASE64_FORMAT);
      expect(jwkToPublicBase64Url(privateKey)).toMatch(URLSAFE_BASE64_FORMAT);
      expect(base64UrlToJwk(jwkToPublicBase64Url(publicKey))).toEqual(
        publicKey,
      );
      expect(base64UrlToJwk(jwkToPublicBase64Url(privateKey))).toEqual(
        privateKey,
      );
    });
  });

  describe('deriveJwk', () => {
    it('should derive a JWK from the JWT header', async () => {
      const { privateKey, publicKey } = generateKeyPair({ format: 'jwk' });
      const jwt = await jwtSign({ foo: 'bar' }, privateKey, {
        jwk: publicKey,
      });
      const derivedJwk = deriveJwk(jwt);
      expect(derivedJwk).toEqual(publicKey);
    });
    it('should return an explicitly passed JWK', async () => {
      const { privateKey, publicKey } = generateKeyPair({ format: 'jwk' });
      const jwt = await jwtSign({ foo: 'bar' }, privateKey);
      const derivedJwk = deriveJwk(jwt, publicKey);
      expect(derivedJwk).toEqual(publicKey);
    });
    it('should return an explicitly passed RSA JWK', async () => {
      const rsaPublicKey = { e: 'AQAB', kty: 'RSA', n: 'modulus' };
      expect(deriveJwk('unused.jwt.value', rsaPublicKey)).toEqual(rsaPublicKey);
    });
    it('should derive a JWK from deprecated hex input and warn', async () => {
      const emitWarning = mock.method(process, 'emitWarning', () => {});
      const { privateKey, publicKey } = generateKeyPair();
      const privateKeyJwk = jwkFromSecp256k1Key(privateKey, true);
      const publicKeyJwk = jwkFromSecp256k1Key(privateKey, false);
      const jwt = await jwtSign({ foo: 'bar' }, privateKeyJwk);
      const derivedJwk = deriveJwk(jwt, publicKey);
      expect(derivedJwk).toEqual(publicKeyJwk);
      expect(emitWarning.mock.calls).toHaveLength(1);
      expect(emitWarning.mock.calls[0].arguments).toEqual([
        'Passing a hex key to deriveJwk is deprecated. Pass a JWK instead.',
        {
          code: 'VERII_JWT_DEP001',
          type: 'DeprecationWarning',
        },
      ]);
    });
  });
});
