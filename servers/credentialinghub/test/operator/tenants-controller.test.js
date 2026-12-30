/*
 * Copyright 2024 Velocity Team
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

const { after, before, beforeEach, describe, it, mock } = require('node:test');
const { expect } = require('expect');

const mockLookupPrimary = mock.fn();
const mockContractPermissionsModule = {
  initPermissions: mock.fn(() => ({ lookupPrimary: mockLookupPrimary })),
};
const {
  mockHttpClientJsonRoute,
  mockHttpClientModule,
} = require('../helpers/mock-http-client');

mock.module('@verii/contract-permissions', {
  namedExports: mockContractPermissionsModule,
});

mock.module('@verii/http-client', { namedExports: mockHttpClientModule });

const { mongoDb } = require('@spencejs/spence-mongo-repos');
const { ObjectId } = require('mongodb');
const { first, map, omit, pick, toLower } = require('lodash/fp');
const {
  ISO_DATETIME_FORMAT,
  OBJECT_ID_FORMAT,
} = require('@verii/test-regexes');
const { errorResponseMatcher, mongoify } = require('@verii/tests-helpers');
const {
  generateJWAKeyPair,
  generateKeyPair,
  hexFromJwk,
  KeyPurposes,
  KeyEncodings,
  publicKeyFromPrivateKey,
} = require('@verii/crypto');
const { toEthereumAddress } = require('@verii/blockchain-functions');
const { jwtVerify } = require('@verii/jwt');

const { applyOverrides } = require('@verii/common-functions');
const createTestFastify = require('../helpers/create-test-fastify');
const {
  createTestCaoSecurityProvider,
} = require('../helpers/create-test-cao-security-provider');
const { buildIssuerDidDoc } = require('../helpers/build-issuer-did-doc');
const { initTenantFactory } = require('../../src/entities/tenants');
const {
  initIssuerServiceFactory,
} = require('../../src/entities/issuer-services');
const { CihKeyPurposes, initKeyFactory } = require('../../src/entities/keys');
const OPERATOR_CAO_DID = 'did:example:operator-cao';
const OTHER_CAO_DID = 'did:example:other-cao';

const operatorPrincipal = {
  caoDid: OPERATOR_CAO_DID,
  subject: 'test-operator',
  subjectType: 'client',
  authenticationMethod: 'test',
};
const caoSecurityProvider = createTestCaoSecurityProvider(operatorPrincipal);

describe('Tenants management test suite', () => {
  let fastify;
  let newTenant;
  let persistTenant;
  let persistKey;
  let persistIssuerService;
  let orgDoc;
  let orgKeys;

  before(async () => {
    fastify = createTestFastify();
    await fastify.ready();

    ({ persistTenant, newTenant } = initTenantFactory(fastify));
    ({ persistKey } = initKeyFactory(fastify));
    ({ persistIssuerService } = initIssuerServiceFactory(fastify));
    ({ didDoc: orgDoc, keys: orgKeys } = buildIssuerDidDoc());
  });

  beforeEach(async () => {
    fastify.resetOverrides();
    await mongoDb().collection('tenants').deleteMany({});
    await mongoDb().collection('keys').deleteMany({});
  });

  after(async () => {
    await fastify.close();
  });

  describe('Tenant Creation Tests', () => {
    const createUrl = '/operator/tenants/create';
    const newTenantMinimalPayload = async (overrides) =>
      pick(['did', 'name', 'logo'], await newTenant(overrides));

    it('should 404 when DID document is empty', async () => {
      const { didDoc, keys } = buildIssuerDidDoc();
      setupCreateTenantRegistrarMocks(didDoc.id, {});

      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'did_document_not_found',
          message: 'did_document_not_found',
          statusCode: 400,
        }),
      );
    });

    it('should 404 when registrar returns 404', async () => {
      const { didDoc, keys } = buildIssuerDidDoc();
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'did_document_not_found',
          message: 'did_document_not_found',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when no key purpose is provided', async () => {
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), purposes: [] }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message: 'body/keys/0/purposes must NOT have fewer than 1 items',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a key purpose is not recognized', async () => {
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), purposes: ['unrecognized-purpose'] }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message:
            'body/keys/0/purposes/0 must be equal to one of the allowed values',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a key purpose is duplicated', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: orgKeys.concat(orgKeys),
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_purposes_not_unique',
          message: 'key_purposes_not_unique',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a key algorithm is not recognized', async () => {
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [
          {
            purposes: ['DLT_TRANSACTIONS'],
            algorithm: 'unrecognized-algorithm',
            encoding: 'hex',
            kidFragment: first(orgDoc.assertionMethod),
            key: orgKeys,
          },
        ],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message:
            'body/keys/0/algorithm must be equal to one of the allowed values',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a key encoding is not recognized', async () => {
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), encoding: 'unrecognized-encoding' }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message:
            'body/keys/0/encoding must be equal to one of the allowed values',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a kid fragment is duplicated', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [
          { ...first(orgKeys), purposes: ['DLT_TRANSACTIONS'] },
          { ...first(orgKeys), purposes: ['ISSUING_METADATA'] },
        ],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_kidFragment_not_unique',
          message: 'key_kidFragment_not_unique',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and not create tenant or keys when a key service is not found on document', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), kidFragment: '#not-found-kid' }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_kidFragment_not_found',
          message: 'key_kidFragment_not_found',
          statusCode: 400,
        }),
      );
    });

    describe('Tenant JWK metadata compatibility', () => {
      it('should import a P-256 exchange key with string key_ops and sign metadata', async () => {
        const { didDoc, keys } = buildIssuerDidDoc({ keyPerPurpose: true });
        const [dltKey, exchangesKey] = keys;
        const { privateKey, publicKey } = generateJWAKeyPair('ES256');
        const verificationMethod = didDoc.verificationMethod.map((method) =>
          method.id === exchangesKey.kidFragment
            ? { ...method, publicKeyJwk: publicKey }
            : method,
        );
        setupCreateTenantRegistrarMocks(didDoc.id, {
          ...didDoc,
          verificationMethod,
        });
        mockLookupPrimary.mock.mockImplementation(async () =>
          toEthereumAddress(dltKey.jwk),
        );

        const response = await fastify.injectJson({
          method: 'POST',
          url: createUrl,
          payload: {
            tenant: await newTenantMinimalPayload({ did: didDoc.id }),
            keys: [
              dltKey,
              {
                ...exchangesKey,
                jwk: { ...privateKey, alg: 'ES256', key_ops: 'sign' },
              },
            ],
          },
        });

        expect(response).toMatchObject({
          statusCode: 200,
          json: { tenant: { did: didDoc.id } },
        });
        const metadata = await fastify.injectJson({
          method: 'GET',
          url: `/.well-known/oauth-authorization-server/r/${response.json.tenant.id}`,
        });
        expect(metadata.statusCode).toEqual(200);
        await expect(
          jwtVerify(metadata.json.signed_metadata, publicKey),
        ).resolves.toMatchObject({
          header: {
            alg: 'ES256',
            kid: `${didDoc.id}${exchangesKey.kidFragment}`,
          },
          payload: { iss: didDoc.id },
        });
      });
    });

    it("should 400 and not create tenant or keys when a jwk's x and y do not match its d", async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const orgKey = first(orgKeys);
      const otherPrivateJwk = generateKeyPair({ format: 'jwk' }).privateKey;

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...orgKey, jwk: { ...orgKey.jwk, d: otherPrivateJwk.d } }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_invalid',
          message: 'key_invalid',
          statusCode: 400,
        }),
      );
      expect(await mongoDb().collection('tenants').countDocuments()).toEqual(0);
      expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
    });

    it("should 400 and not create tenant or keys when a jwk has the DID document's x and y but no d", async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const orgKey = first(orgKeys);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...orgKey, jwk: omit(['d'], orgKey.jwk) }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_invalid',
          message: 'key_invalid',
          statusCode: 400,
        }),
      );
      expect(await mongoDb().collection('tenants').countDocuments()).toEqual(0);
      expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
    });

    it("should 400 and not create tenant or keys when a jwk has the DID document's x and y but is not secp256k1", async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const orgKey = first(orgKeys);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...orgKey, jwk: { ...orgKey.jwk, crv: 'P-256' } }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_invalid',
          message: 'key_invalid',
          statusCode: 400,
        }),
      );
      expect(await mongoDb().collection('tenants').countDocuments()).toEqual(0);
      expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
    });

    it('should 400 and not create tenant or keys when a jwk has d but no x or y', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const orgKey = first(orgKeys);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...orgKey, jwk: omit(['x', 'y'], orgKey.jwk) }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_invalid',
          message: 'key_invalid',
          statusCode: 400,
        }),
      );
      expect(await mongoDb().collection('tenants').countDocuments()).toEqual(0);
      expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
    });

    it('should 400 and if no keys set', async () => {
      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message: 'body/keys must NOT have fewer than 1 items',
          statusCode: 400,
        }),
      );
    });

    it('should 400 and if key with DLT_TRANSACTION does not exist', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), purposes: [KeyPurposes.EXCHANGES] }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'dlt_transaction_key_required',
          message: 'dlt_transaction_key_required',
          statusCode: 400,
        }),
      );
    });

    it('should 400 if key with EXCHANGES does not exist', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: [{ ...first(orgKeys), purposes: [KeyPurposes.DLT_TRANSACTIONS] }],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'exchanges_key_required',
          message: 'exchanges_key_required',
          statusCode: 400,
        }),
      );
    });

    it('should 400 when name is missing', async () => {
      const tenantPayload = omit(['name'], await newTenantMinimalPayload());
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys,
      };
      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          message: "body/tenant must have required property 'name'",
          errorCode: 'request_validation_failed',
        }),
      );
    });

    it('should 400 when logo is missing', async () => {
      const tenantPayload = omit(['logo'], await newTenantMinimalPayload());
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys,
      };
      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          message: "body/tenant must have required property 'logo'",
          errorCode: 'request_validation_failed',
        }),
      );
    });

    it('should 400 when logo is invalid', async () => {
      const tenantPayload = await newTenantMinimalPayload({ logo: 'fooLogo' });
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys,
      };
      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          message: 'body/tenant/logo must match format "uri"',
          errorCode: 'request_validation_failed',
        }),
      );
    });

    ['SECP256K1', 'ES256', 'RS256'].forEach((credentialSigningAlgorithm) => {
      it(`should create and read back a tenant configured for ${credentialSigningAlgorithm} credential signing`, async () => {
        const primaryAccount = toEthereumAddress(
          generateKeyPair({ format: 'jwk' }).publicKey,
        );
        mockLookupPrimary.mock.mockImplementation(() =>
          Promise.resolve(primaryAccount),
        );
        setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
        const payload = {
          tenant: {
            ...(await newTenantMinimalPayload({ did: orgDoc.id })),
            credentialSigningAlgorithm,
          },
          keys: orgKeys,
        };

        const createResponse = await fastify.injectJson({
          method: 'POST',
          url: createUrl,
          payload,
        });

        expect(createResponse.statusCode).toEqual(200);
        expect(createResponse.json.tenant).toEqual(
          expectedTenant(payload.tenant, { primaryAccount }),
        );
        await expect(
          loadDbTenant(createResponse.json.tenant.id),
        ).resolves.toEqual(
          expect.objectContaining({ credentialSigningAlgorithm }),
        );

        const getResponse = await fastify.injectJson({
          method: 'GET',
          url: `/operator/tenants/get?tenantId=${createResponse.json.tenant.id}`,
        });
        expect(getResponse.statusCode).toEqual(200);
        expect(getResponse.json.tenants).toEqual([
          expect.objectContaining({ credentialSigningAlgorithm }),
        ]);
      });
    });

    ['es256', 'EdDSA', 'RS512'].forEach((credentialSigningAlgorithm) => {
      const testName =
        'should reject unsupported or case-mismatched credential signing ' +
        `algorithm ${credentialSigningAlgorithm} before creating resources`;
      it(testName, async () => {
        const payload = {
          tenant: {
            ...(await newTenantMinimalPayload({ did: orgDoc.id })),
            credentialSigningAlgorithm,
          },
          keys: orgKeys,
        };

        const response = await fastify.injectJson({
          method: 'POST',
          url: createUrl,
          payload,
        });

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            errorCode: 'request_validation_failed',
            message:
              'body/tenant/credentialSigningAlgorithm must be equal to one of the allowed values',
          }),
        );
        await expect(
          mongoDb().collection('tenants').countDocuments(),
        ).resolves.toEqual(0);
        await expect(
          mongoDb().collection('keys').countDocuments(),
        ).resolves.toEqual(0);
      });
    });

    it('should reject a null credential signing algorithm on create', async () => {
      const payload = {
        tenant: {
          ...(await newTenantMinimalPayload({ did: orgDoc.id })),
          credentialSigningAlgorithm: null,
        },
        keys: orgKeys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          errorCode: 'request_validation_failed',
          message: 'body/tenant/credentialSigningAlgorithm must be string',
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
      await expect(
        mongoDb().collection('keys').countDocuments(),
      ).resolves.toEqual(0);
    });

    it('should 400 when name does not match profile', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const tenantPayload = await newTenantMinimalPayload({
        did: orgDoc.id,
        name: 'barName',
      });
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys,
      };
      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          message: 'name_must_match_profile',
          errorCode: 'name_must_match_profile',
        }),
      );
    });

    it('should 400 when logo does not match profile', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const tenantPayload = await newTenantMinimalPayload({
        did: orgDoc.id,
        logo: 'https://localhost.test/barlogo.png',
      });
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys,
      };
      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          message: 'logo_must_match_profile',
          errorCode: 'logo_must_match_profile',
        }),
      );
    });

    it('should 400 and not create duplicate tenant', async () => {
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);

      await persistTenant({
        did: orgDoc.id,
      });

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: orgKeys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          statusCode: 400,
          error: 'Bad Request',
          message: 'tenant_must_be_unique',
          errorCode: 'tenant_must_be_unique',
        }),
      );
      const tenantDocumentsCount = await mongoDb()
        .collection('tenants')
        .countDocuments();
      expect(tenantDocumentsCount).toEqual(1);
    });

    it('should 400 and not create tenant or keys when a key does not match the DID document', async () => {
      const { didDoc, keys } = buildIssuerDidDoc({ keyPerPurpose: true });
      const { keys: otherKeys } = buildIssuerDidDoc({ keyPerPurpose: true });
      setupCreateTenantRegistrarMocks(didDoc.id, didDoc);
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys: [keys[0], otherKeys[1], keys[2]],
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_does_not_match_did_doc',
          message: 'key_does_not_match_did_doc',
          statusCode: 400,
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
      await expect(
        mongoDb().collection('keys').countDocuments(),
      ).resolves.toEqual(0);
    });

    it("should 400 and not create tenant or keys when the DID document's key is relabelled to another curve", async () => {
      const { didDoc, keys } = buildIssuerDidDoc();
      const [verificationMethod] = didDoc.verificationMethod;
      setupCreateTenantRegistrarMocks(didDoc.id, {
        ...didDoc,
        verificationMethod: [
          {
            ...verificationMethod,
            publicKeyJwk: { ...verificationMethod.publicKeyJwk, crv: 'P-256' },
          },
        ],
      });
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_does_not_match_did_doc',
          message: 'key_does_not_match_did_doc',
          statusCode: 400,
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
      await expect(
        mongoDb().collection('keys').countDocuments(),
      ).resolves.toEqual(0);
    });

    it('should 400 and not create tenant or keys when the DID document key has an unsupported encoding', async () => {
      const { didDoc, keys } = buildIssuerDidDoc();
      const [verificationMethod] = didDoc.verificationMethod;
      setupCreateTenantRegistrarMocks(didDoc.id, {
        ...didDoc,
        verificationMethod: [
          {
            ...omit(['publicKeyJwk'], verificationMethod),
            type: 'Multikey',
            publicKeyMultibase:
              'zQ3shokFTS3brHcDQrn82RUDfCZESWL1ZdCEJwekUDPQiYBme',
          },
        ],
      });
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_does_not_match_did_doc',
          message: 'key_does_not_match_did_doc',
          statusCode: 400,
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
    });

    it('should 200 when the DID document publishes the key as publicKeyHex', async () => {
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(
          toEthereumAddress(generateKeyPair({ format: 'jwk' }).publicKey),
        ),
      );
      const { didDoc, keys } = buildIssuerDidDoc();
      const [verificationMethod] = didDoc.verificationMethod;
      setupCreateTenantRegistrarMocks(didDoc.id, {
        ...didDoc,
        verificationMethod: [
          {
            ...omit(['publicKeyJwk'], verificationMethod),
            type: 'EcdsaSecp256k1VerificationKey2019',
            publicKeyHex: hexFromJwk(verificationMethod.publicKeyJwk, false),
          },
        ],
      });
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(200);
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(1);
    });

    it('should 400 and not create tenant or keys when the DID document publishes the private key as publicKeyHex', async () => {
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(
          toEthereumAddress(generateKeyPair({ format: 'jwk' }).publicKey),
        ),
      );
      const { didDoc, keys } = buildIssuerDidDoc();
      const [verificationMethod] = didDoc.verificationMethod;
      setupCreateTenantRegistrarMocks(didDoc.id, {
        ...didDoc,
        verificationMethod: [
          {
            ...omit(['publicKeyJwk'], verificationMethod),
            type: 'EcdsaSecp256k1VerificationKey2019',
            publicKeyHex: hexFromJwk(keys[0].jwk),
          },
        ],
      });
      const payload = {
        tenant: await newTenantMinimalPayload({ did: didDoc.id }),
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'key_does_not_match_did_doc',
          message: 'key_does_not_match_did_doc',
          statusCode: 400,
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
      await expect(
        mongoDb().collection('keys').countDocuments(),
      ).resolves.toEqual(0);
    });

    it('should 400 and not create tenant or keys when primaryAccount does not match the chain', async () => {
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(
          toEthereumAddress(generateKeyPair({ format: 'jwk' }).publicKey),
        ),
      );
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);
      const payload = {
        tenant: {
          ...(await newTenantMinimalPayload({ did: orgDoc.id })),
          primaryAccount: toEthereumAddress(
            generateKeyPair({ format: 'jwk' }).publicKey,
          ),
        },
        keys: orgKeys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'primary_account_must_match_chain',
          message: 'primary_account_must_match_chain',
          statusCode: 400,
        }),
      );
      await expect(
        mongoDb().collection('tenants').countDocuments(),
      ).resolves.toEqual(0);
      await expect(
        mongoDb().collection('keys').countDocuments(),
      ).resolves.toEqual(0);
    });

    it('should 200 and create tenant, key entities with 1 purpose & defaults, name and logo matching profile root', async () => {
      const primaryAccount = toEthereumAddress(
        generateKeyPair({ format: 'jwk' }).publicKey,
      );
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(primaryAccount),
      );
      setupCreateTenantRegistrarMocks(orgDoc.id, orgDoc);

      const payload = {
        tenant: await newTenantMinimalPayload({ did: orgDoc.id }),
        keys: orgKeys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenant: expectedTenant(payload.tenant, { primaryAccount }),
        keyMetadatas: expectedKeyMetadatas(payload.keys),
        requestId: expect.any(String),
      });
      expect(
        mockContractPermissionsModule.initPermissions.mock.calls.map(
          (call) => call.arguments,
        ),
      ).toContainEqual([
        expect.objectContaining({
          privateKey: payload.keys[0].jwk,
          contractAddress: fastify.config.permissionsContractAddress,
          rpcProvider: expect.any(Object),
        }),
        expect.any(Object),
      ]);

      const tenantFromDb = await loadDbTenant(response.json.tenant.id);

      expect(tenantFromDb).toEqual({
        _id: new ObjectId(response.json.tenant.id),
        did: orgDoc.id,
        primaryAccount,
        caoDid: 'did:ion:e89fYWr0Lkfd_pa18fdk',
        hostUrl: 'https://localhost.test',
        keysByPurpose: {
          [KeyPurposes.DLT_TRANSACTIONS]: expectedTenantKeyByPurpose(
            orgKeys[0],
          ),
          [KeyPurposes.EXCHANGES]: expectedTenantKeyByPurpose(orgKeys[0]),
          [KeyPurposes.ISSUING_METADATA]: expectedTenantKeyByPurpose(
            orgKeys[0],
          ),
          [CihKeyPurposes.HOLDER_ACCESS_TOKENS]: expectedTenantKeyByPurpose({
            encoding: KeyEncodings.BASE64URL,
          }),
        },
        logo: 'https://localhost.test/logo.png',
        name: 'fooName',
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });

      const dbKeys = await loadDbKeys(response.json.tenant.id);
      expect(dbKeys).toEqual(
        expect.arrayContaining([
          {
            _id: new ObjectId(response.json.keyMetadatas[0].id),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            publicJwk: publicKeyFromPrivateKey(payload.keys[0].jwk),
            encryptedJwk: expect.any(String),
            ...omit(['jwk'], payload.keys[0]),
          },
          {
            _id: expect.any(ObjectId),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            encryptedSecret: expect.any(String),
            encoding: KeyEncodings.BASE64URL,
            purposes: [CihKeyPurposes.HOLDER_ACCESS_TOKENS],
          },
        ]),
      );
    });

    it('should 200 and create tenant with multiple keys and allowed field overrides', async () => {
      const { didDoc: orgDoc2, keys: orgKeys2 } = buildIssuerDidDoc({
        keyPerPurpose: true,
      });
      const primaryAccount = toEthereumAddress(
        generateKeyPair({ format: 'jwk' }).publicKey,
      );
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(primaryAccount),
      );
      setupCreateTenantRegistrarMocks(orgDoc2.id, orgDoc2, {
        commercialEntities: [
          {
            name: 'barName',
            logo: 'https://localhost.test/bar.png',
          },
        ],
      });

      const tenantPayload = {
        ...(await newTenantMinimalPayload({
          did: orgDoc2.id,
          name: 'barName',
          logo: 'https://localhost.test/bar.png',
        })),
        primaryAccount: toLower(primaryAccount),
        hostUrl: 'https://example.com',
      };
      const payload = {
        tenant: tenantPayload,
        keys: orgKeys2,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenant: expectedTenant(payload.tenant, { primaryAccount }),
        keyMetadatas: expectedKeyMetadatas(payload.keys),
        requestId: expect.any(String),
      });

      const tenantFromDb = await loadDbTenant(response.json.tenant.id);

      expect(tenantFromDb).toEqual({
        _id: new ObjectId(response.json.tenant.id),
        caoDid: 'did:ion:e89fYWr0Lkfd_pa18fdk',
        hostUrl: 'https://localhost.test',
        ...payload.tenant,
        primaryAccount,
        keysByPurpose: {
          [KeyPurposes.DLT_TRANSACTIONS]: expectedTenantKeyByPurpose(
            orgKeys2[0],
          ),
          [KeyPurposes.EXCHANGES]: expectedTenantKeyByPurpose(orgKeys2[1]),
          [KeyPurposes.ISSUING_METADATA]: expectedTenantKeyByPurpose(
            orgKeys2[2],
          ),
          [CihKeyPurposes.HOLDER_ACCESS_TOKENS]: expectedTenantKeyByPurpose({
            encoding: KeyEncodings.BASE64URL,
          }),
        },
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });

      const dbKeys = await loadDbKeys(response.json.tenant.id);
      expect(dbKeys).toEqual(
        expect.arrayContaining([
          {
            _id: new ObjectId(response.json.keyMetadatas[0].id),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            publicJwk: publicKeyFromPrivateKey(payload.keys[0].jwk),
            encryptedJwk: expect.any(String),
            ...omit(['jwk'], payload.keys[0]),
          },
          {
            _id: expect.any(ObjectId),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            encryptedSecret: expect.any(String),
            encoding: KeyEncodings.BASE64URL,
            purposes: [CihKeyPurposes.HOLDER_ACCESS_TOKENS],
          },
        ]),
      );
    });

    describe('keys forwarded from a create_tenant message', () => {
      // A secure key webhook receiver forwards create_tenant keys unchanged.
      const dualKey = (key) => ({
        ...key,
        encoding: KeyEncodings.HEX,
        key: hexFromJwk(key.jwk),
        publicKey: hexFromJwk(key.jwk, false),
        publicJwk: publicKeyFromPrivateKey(key.jwk),
      });

      const createTenant = async (did, keys) =>
        fastify.injectJson({
          method: 'POST',
          url: createUrl,
          payload: {
            tenant: await newTenantMinimalPayload({ did }),
            keys,
          },
        });

      it('should 200 and import the JWK of a key sent as hex and as JWKs', async () => {
        const { didDoc, keys } = buildIssuerDidDoc();
        const primaryAccount = toEthereumAddress(
          publicKeyFromPrivateKey(keys[0].jwk),
        );
        mockLookupPrimary.mock.mockImplementation(() =>
          Promise.resolve(primaryAccount),
        );
        setupCreateTenantRegistrarMocks(didDoc.id, didDoc);

        // hexKey is the agent's alias for key, so the hub must not store it either.
        const response = await createTenant(didDoc.id, [
          { ...dualKey(keys[0]), hexKey: hexFromJwk(keys[0].jwk) },
        ]);

        expect(response.statusCode).toEqual(200);
        expect(response.json.keyMetadatas).toEqual(expectedKeyMetadatas(keys));
        // A JWK made from the hex would carry `use`, which the sent JWK doesn't.
        expect(
          mockContractPermissionsModule.initPermissions.mock.calls.map(
            (call) => call.arguments[0].privateKey,
          ),
        ).toContainEqual(keys[0].jwk);
        expect(await loadDbKeys(response.json.tenant.id)).toEqual(
          expect.arrayContaining([
            {
              _id: new ObjectId(response.json.keyMetadatas[0].id),
              createdAt: expect.any(Date),
              updatedAt: expect.any(Date),
              tenantId: new ObjectId(response.json.tenant.id),
              purposes: keys[0].purposes,
              algorithm: keys[0].algorithm,
              encoding: KeyEncodings.JWK,
              kidFragment: keys[0].kidFragment,
              publicJwk: publicKeyFromPrivateKey(keys[0].jwk),
              encryptedJwk: expect.any(String),
            },
          ]),
        );
      });

      it('should 400 and not create tenant or keys when the hex and the JWK are different keys', async () => {
        const { didDoc, keys } = buildIssuerDidDoc();
        setupCreateTenantRegistrarMocks(didDoc.id, didDoc);
        const otherJwk = generateKeyPair({ format: 'jwk' }).privateKey;

        const response = await createTenant(didDoc.id, [
          { ...dualKey(keys[0]), key: hexFromJwk(otherJwk) },
        ]);

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            error: 'Bad Request',
            errorCode: 'key_formats_mismatch',
            message: 'key_formats_mismatch',
            statusCode: 400,
          }),
        );
        expect(await mongoDb().collection('tenants').countDocuments()).toEqual(
          0,
        );
        expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
      });

      it('should 400 and not create tenant or keys when the private key is sent only as hexKey', async () => {
        const { didDoc, keys } = buildIssuerDidDoc();
        setupCreateTenantRegistrarMocks(didDoc.id, didDoc);

        const response = await createTenant(didDoc.id, [
          {
            ...omit(['jwk'], keys[0]),
            encoding: KeyEncodings.HEX,
            key: '',
            hexKey: hexFromJwk(keys[0].jwk),
          },
        ]);

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            error: 'Bad Request',
            errorCode: 'key_invalid',
            message: 'key_invalid',
            statusCode: 400,
          }),
        );
        expect(await mongoDb().collection('tenants').countDocuments()).toEqual(
          0,
        );
        expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
      });

      it('should 400 and not create tenant or keys when the public key hex is a private key', async () => {
        const { didDoc, keys } = buildIssuerDidDoc();
        setupCreateTenantRegistrarMocks(didDoc.id, didDoc);

        const response = await createTenant(didDoc.id, [
          { ...keys[0], publicKey: hexFromJwk(keys[0].jwk) },
        ]);

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            error: 'Bad Request',
            errorCode: 'key_invalid',
            message: 'key_invalid',
            statusCode: 400,
          }),
        );
        expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
      });

      it('should 400 and not create tenant or keys when the public JWK is another key', async () => {
        const { didDoc, keys } = buildIssuerDidDoc();
        setupCreateTenantRegistrarMocks(didDoc.id, didDoc);
        const otherPublicJwk = generateKeyPair({ format: 'jwk' }).publicKey;

        const response = await createTenant(didDoc.id, [
          { ...keys[0], publicJwk: otherPublicJwk },
        ]);

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            error: 'Bad Request',
            errorCode: 'key_invalid',
            message: 'key_invalid',
            statusCode: 400,
          }),
        );
        expect(await mongoDb().collection('tenants').countDocuments()).toEqual(
          0,
        );
        expect(await mongoDb().collection('keys').countDocuments()).toEqual(0);
      });
    });

    it('should 200 if creating tenant with did:web', async () => {
      const primaryAccount = toEthereumAddress(
        generateKeyPair({ format: 'jwk' }).publicKey,
      );
      mockLookupPrimary.mock.mockImplementation(() =>
        Promise.resolve(primaryAccount),
      );

      const { didDoc, keys } = buildIssuerDidDoc({ didMethod: 'web' });
      setupCreateTenantRegistrarMocks(didDoc.id, didDoc);

      const tenantPayload = {
        ...(await newTenantMinimalPayload({
          did: didDoc.id,
        })),
        hostUrl: 'http://other.host',
      };
      const payload = {
        tenant: tenantPayload,
        keys,
      };

      const response = await fastify.injectJson({
        method: 'POST',
        url: createUrl,
        payload,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenant: expectedTenant(payload.tenant, { primaryAccount }),
        keyMetadatas: expectedKeyMetadatas(payload.keys),
        requestId: expect.any(String),
      });

      const tenantFromDb = await loadDbTenant(response.json.tenant.id);
      expect(tenantFromDb).toEqual({
        _id: new ObjectId(response.json.tenant.id),
        did: didDoc.id,
        primaryAccount,
        caoDid: 'did:ion:e89fYWr0Lkfd_pa18fdk',
        hostUrl: 'http://other.host',
        logo: 'https://localhost.test/logo.png',
        name: 'fooName',
        keysByPurpose: {
          [KeyPurposes.DLT_TRANSACTIONS]: expectedTenantKeyByPurpose(keys[0]),
          [KeyPurposes.EXCHANGES]: expectedTenantKeyByPurpose(keys[0]),
          [KeyPurposes.ISSUING_METADATA]: expectedTenantKeyByPurpose(keys[0]),
          [CihKeyPurposes.HOLDER_ACCESS_TOKENS]: expectedTenantKeyByPurpose({
            encoding: KeyEncodings.BASE64URL,
          }),
        },
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });

      const dbKeys = await loadDbKeys(response.json.tenant.id);
      expect(dbKeys).toEqual(
        expect.arrayContaining([
          {
            _id: new ObjectId(response.json.keyMetadatas[0].id),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            encryptedJwk: expect.any(String),
            publicJwk: publicKeyFromPrivateKey(payload.keys[0].jwk),
            ...omit(['jwk'], payload.keys[0]),
          },
          {
            _id: expect.any(ObjectId),
            createdAt: expect.any(Date),
            updatedAt: expect.any(Date),
            tenantId: new ObjectId(response.json.tenant.id),
            encryptedSecret: expect.any(String),
            encoding: KeyEncodings.BASE64URL,
            purposes: [CihKeyPurposes.HOLDER_ACCESS_TOKENS],
          },
        ]),
      );
    });
  });

  describe('Tenant Deletion Tests', () => {
    const deleteUrl = '/operator/tenants/delete';
    let tenants;
    let keys;
    beforeEach(async () => {
      tenants = await Promise.all([persistTenant(), persistTenant()]);
      keys = await Promise.all(
        map((tenant) => persistKey({ tenant }), tenants),
      );
    });
    it('should 400 when no tenantId sent', async () => {
      const payload = {};
      const response = await fastify.injectJson({
        method: 'POST',
        url: deleteUrl,
        payload,
      });
      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'request_validation_failed',
          message: "body must have required property 'tenantId'",
          statusCode: 400,
        }),
      );
    });
    it('should 404 when tenant not found', async () => {
      const payload = { tenantId: new ObjectId() };
      const response = await fastify.injectJson({
        method: 'POST',
        url: deleteUrl,
        payload,
      });
      expect(response.statusCode).toEqual(404);
    });
    it('should 400 when related issuer service still exists', async () => {
      const issuerService = await persistIssuerService({ tenant: tenants[0] });
      const payload = { tenantId: tenants[0]._id };
      const response = await fastify.injectJson({
        method: 'POST',
        url: deleteUrl,
        payload,
      });
      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Bad Request',
          errorCode: 'related_service_undeleted',
          message: `Issuer Service(s) ${issuerService._id} must be deleted before deleting tenant`,
          statusCode: 400,
        }),
      );
    });

    it('should 200 & delete tenant and cascade keys', async () => {
      const payload = { tenantId: tenants[0]._id };
      const response = await fastify.injectJson({
        method: 'POST',
        url: deleteUrl,
        payload,
      });
      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({ requestId: expect.any(String) });

      // delete tenant and keys removed
      await expect(loadDbTenant(tenants[0]._id)).resolves.toBeNull();

      await expect(loadDbKeys(tenants[0]._id)).resolves.toEqual([]);

      // not deleted tenant and keys exist
      await expect(loadDbTenant(tenants[1]._id)).resolves.toEqual(
        mongoify(tenants[1]),
      );

      await expect(loadDbKeys(tenants[1]._id)).resolves.toEqual([
        mongoify({ ...keys[1], encryptedJwk: expect.any(String) }),
      ]);
    });
  });

  describe('Get tenants tests', () => {
    const getUrl = '/operator/tenants/get';
    const didA = 'did:example:a';
    const didB = 'did:example:b';
    let tenants;
    beforeEach(async () => {
      tenants = await Promise.all([
        persistTenant({ did: didA }),
        persistTenant({ did: didB }),
        persistTenant(),
      ]);
    });

    it('should return empty array if there are no tenants', async () => {
      await mongoDb().collection('tenants').deleteMany({});

      const response = await fastify.injectJson({
        method: 'GET',
        url: getUrl,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenants: [],
        requestId: expect.any(String),
      });
    });

    it('should return empty array if tenantId doesnt exist', async () => {
      const response = await fastify.injectJson({
        method: 'GET',
        url: `${getUrl}?tenantId=${new ObjectId()}`,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenants: [],
        requestId: expect.any(String),
      });
    });

    it('should return one tenant', async () => {
      const response = await fastify.injectJson({
        method: 'GET',
        url: `${getUrl}?tenantId=${tenants[1]._id}`,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenants: [expectedTenant(tenants[1])],
        requestId: expect.any(String),
      });
    });

    const didCases = [
      ['one DID', `did=${didA}`, [didA]],
      ['repeated DIDs', `did=${didA}&did=${didB}`, [didA, didB]],
      ['an unknown DID', 'did=did:example:unknown', []],
    ];

    const checkDidFilter = (query, expectedDids) => async () => {
      const response = await fastify.injectJson({
        method: 'GET',
        url: `${getUrl}?${query}`,
      });

      expect({
        statusCode: response.statusCode,
        dids: response.json.tenants?.map(({ did }) => did).sort(),
      }).toEqual({ statusCode: 200, dids: expectedDids });
    };

    for (const [description, query, expectedDids] of didCases) {
      it(
        `filters tenants by ${description}`,
        checkDidFilter(query, expectedDids),
      );
    }

    it('requires tenants to match both DID and tenant ID filters', async () => {
      const [firstTenant, secondTenant, thirdTenant] = tenants;
      const query = [
        `did=${firstTenant.did}&did=${thirdTenant.did}`,
        `tenantId=${firstTenant._id}&tenantId=${secondTenant._id}`,
      ].join('&');

      const response = await fastify.injectJson({
        method: 'GET',
        url: `${getUrl}?${query}`,
      });

      expect(response).toMatchObject({
        statusCode: 200,
        json: { tenants: [expectedTenant(firstTenant)] },
      });
    });

    it('should return all tenants', async () => {
      const response = await fastify.injectJson({
        method: 'GET',
        url: getUrl,
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json).toEqual({
        tenants: expect.arrayContaining(map(expectedTenant, tenants)),
        requestId: expect.any(String),
      });
      expect(response.json.tenants).toHaveLength(3);
    });
  });

  describe('Tenant update tests', () => {
    const updateUrl = '/operator/tenants/update';

    it('should update and read back non-identity tenant properties', async () => {
      const tenant = await persistTenant();
      setupCreateTenantRegistrarMocks(tenant.did, orgDoc);
      const payload = {
        tenantId: tenant._id,
        tenant: {
          credentialSigningAlgorithm: 'ES256',
          hostUrl: 'https://updated.example.com',
          logo: tenant.logo,
          name: tenant.name,
        },
      };

      const updateResponse = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload,
      });

      expect(updateResponse.statusCode).toEqual(200);
      expect(updateResponse.json).toEqual({
        tenant: expectedTenant(tenant, {
          credentialSigningAlgorithm: 'ES256',
          hostUrl: 'https://updated.example.com',
          updatedAt: expect.stringMatching(ISO_DATETIME_FORMAT),
        }),
        requestId: expect.any(String),
      });
      await expect(loadDbTenant(tenant._id)).resolves.toEqual(
        expect.objectContaining({
          credentialSigningAlgorithm: 'ES256',
          hostUrl: 'https://updated.example.com',
          updatedAt: expect.any(Date),
        }),
      );

      const getResponse = await fastify.injectJson({
        method: 'GET',
        url: `/operator/tenants/get?tenantId=${tenant._id}`,
      });
      expect(getResponse.statusCode).toEqual(200);
      expect(getResponse.json.tenants).toEqual([
        expect.objectContaining({ credentialSigningAlgorithm: 'ES256' }),
      ]);
    });

    it('should reject a null signing algorithm', async () => {
      const tenant = await persistTenant({
        credentialSigningAlgorithm: 'RS256',
      });

      const response = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload: {
          tenantId: tenant._id,
          tenant: {
            credentialSigningAlgorithm: null,
            logo: tenant.logo,
            name: tenant.name,
          },
        },
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          errorCode: 'request_validation_failed',
          message: 'body/tenant/credentialSigningAlgorithm must be string',
        }),
      );
      await expect(loadDbTenant(tenant._id)).resolves.toEqual(
        expect.objectContaining({ credentialSigningAlgorithm: 'RS256' }),
      );
    });

    it('should validate updated name and logo against the tenant DID profile', async () => {
      const tenant = await persistTenant();
      setupCreateTenantRegistrarMocks(tenant.did, orgDoc, {
        commercialEntities: [
          {
            name: 'Updated Tenant',
            logo: 'https://updated.example.com/logo.png',
          },
        ],
      });

      const response = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload: {
          tenantId: tenant._id,
          tenant: {
            name: 'Updated Tenant',
            logo: 'https://updated.example.com/logo.png',
          },
        },
      });

      expect(response.statusCode).toEqual(200);
      expect(response.json.tenant).toEqual(
        expect.objectContaining({
          name: 'Updated Tenant',
          logo: 'https://updated.example.com/logo.png',
        }),
      );
    });

    it('should reject a name that does not match the tenant DID profile', async () => {
      const tenant = await persistTenant();
      setupCreateTenantRegistrarMocks(tenant.did, orgDoc);

      const response = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload: {
          tenantId: tenant._id,
          tenant: {
            logo: tenant.logo,
            name: 'Unrelated Tenant',
          },
        },
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          errorCode: 'name_must_match_profile',
          message: 'name_must_match_profile',
        }),
      );
    });

    ['es256', 'ES256K', 'EdDSA', 'RS512'].forEach(
      (credentialSigningAlgorithm) => {
        it(`should reject invalid update algorithm ${credentialSigningAlgorithm}`, async () => {
          const tenant = await persistTenant();

          const response = await fastify.injectJson({
            method: 'POST',
            url: updateUrl,
            payload: {
              tenantId: tenant._id,
              tenant: {
                credentialSigningAlgorithm,
                logo: tenant.logo,
                name: tenant.name,
              },
            },
          });

          expect(response.statusCode).toEqual(400);
          expect(response.json).toEqual(
            errorResponseMatcher({
              errorCode: 'request_validation_failed',
              message:
                'body/tenant/credentialSigningAlgorithm must be equal to one of the allowed values',
            }),
          );
        });
      },
    );

    [
      'did',
      'primaryAccount',
      'caoDid',
      'keys',
      'id',
      '_id',
      'createdAt',
      'updatedAt',
    ].forEach((property) => {
      it(`should reject the identity or scoping property ${property}`, async () => {
        const tenant = await persistTenant();

        const response = await fastify.injectJson({
          method: 'POST',
          url: updateUrl,
          payload: {
            tenantId: tenant._id,
            tenant: {
              [property]: 'not-allowed',
              logo: tenant.logo,
              name: tenant.name,
            },
          },
        });

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            errorCode: 'request_validation_failed',
            message: 'body/tenant must NOT have additional properties',
          }),
        );
      });
    });

    [
      ['logo', { name: 'fooName' }],
      ['name', { logo: 'https://localhost.test/logo.png' }],
    ].forEach(([property, tenantUpdate]) => {
      it(`should reject an update missing required mutable property ${property}`, async () => {
        const tenant = await persistTenant();

        const response = await fastify.injectJson({
          method: 'POST',
          url: updateUrl,
          payload: { tenantId: tenant._id, tenant: tenantUpdate },
        });

        expect(response.statusCode).toEqual(400);
        expect(response.json).toEqual(
          errorResponseMatcher({
            errorCode: 'request_validation_failed',
            message: `body/tenant must have required property '${property}'`,
          }),
        );
      });
    });

    it('should return the stable not-found contract for an unknown tenant', async () => {
      const response = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload: {
          tenantId: new ObjectId(),
          tenant: {
            credentialSigningAlgorithm: 'ES256',
            logo: 'https://localhost.test/logo.png',
            name: 'fooName',
          },
        },
      });

      expect(response.statusCode).toEqual(404);
      expect(response.json).toEqual(
        errorResponseMatcher({
          error: 'Not Found',
          errorCode: 'tenant_not_found',
          message: 'tenant_not_found',
          statusCode: 404,
        }),
      );
    });

    it('should reject a malformed tenant id before loading tenant state', async () => {
      const response = await fastify.injectJson({
        method: 'POST',
        url: updateUrl,
        payload: {
          tenantId: 'not-an-object-id',
          tenant: {
            credentialSigningAlgorithm: 'ES256',
            logo: 'https://localhost.test/logo.png',
            name: 'fooName',
          },
        },
      });

      expect(response.statusCode).toEqual(400);
      expect(response.json).toEqual(
        errorResponseMatcher({
          errorCode: 'request_validation_failed',
          message: 'body/tenantId must match pattern "^[0-9a-fA-F]{24}$"',
        }),
      );
    });
  });

  const loadDbTenant = (tenantId) =>
    mongoDb()
      .collection('tenants')
      .findOne({
        _id: new ObjectId(tenantId),
      });

  const loadDbKeys = (tenantId) =>
    mongoDb()
      .collection('keys')
      .find({
        tenantId: new ObjectId(tenantId),
      })
      .toArray();
});

describe('CAO-isolated tenant management', () => {
  let fastify;
  let newTenant;
  let persistTenant;
  let persistKey;
  let persistIssuerService;

  before(async () => {
    fastify = createTestFastify(
      { logSeverity: 'fatal' },
      { caoSecurityProvider },
    );
    await fastify.ready();
    ({ persistTenant, newTenant } = initTenantFactory(fastify));
    ({ persistKey } = initKeyFactory(fastify));
    ({ persistIssuerService } = initIssuerServiceFactory(fastify));
  });

  beforeEach(async () => {
    fastify.resetOverrides();
    operatorPrincipal.caoDid = OPERATOR_CAO_DID;
    await Promise.all([
      mongoDb().collection('tenants').deleteMany({}),
      mongoDb().collection('keys').deleteMany({}),
      mongoDb().collection('issuerServices').deleteMany({}),
    ]);
  });

  after(async () => {
    await fastify.close();
  });

  const buildCreatePayload = async (caoDid) => {
    const { didDoc, keys } = buildIssuerDidDoc();
    setupCreateTenantRegistrarMocks(didDoc.id, didDoc);
    const tenant = await newTenant({ did: didDoc.id });
    return {
      tenant: {
        ...pick(['did', 'name', 'logo'], tenant),
        ...(caoDid == null ? {} : { caoDid }),
      },
      keys,
    };
  };

  const comparableResponse = (response) => ({
    statusCode: response.statusCode,
    body: omit(['requestId'], response.json),
  });

  const loadTenant = (tenantId) =>
    mongoDb()
      .collection('tenants')
      .findOne({ _id: new ObjectId(tenantId) });

  const loadKeys = (tenantId) =>
    mongoDb()
      .collection('keys')
      .find({ tenantId: new ObjectId(tenantId) })
      .toArray();

  it('assigns the authenticated CAO when create omits caoDid', async () => {
    const payload = await buildCreatePayload();

    const response = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/create',
      payload,
    });

    expect(response.statusCode).toEqual(200);
    expect(response.json.tenant.caoDid).toEqual(OPERATOR_CAO_DID);
    await expect(loadTenant(response.json.tenant.id)).resolves.toEqual(
      expect.objectContaining({ caoDid: OPERATOR_CAO_DID }),
    );
  });

  it("creates an organization's tenant only for the CAO holding its keys", async () => {
    const payload = await buildCreatePayload();
    const { keys: otherCaoKeys } = buildIssuerDidDoc();

    operatorPrincipal.caoDid = OTHER_CAO_DID;
    const otherCaoResponse = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/create',
      payload: { ...payload, keys: otherCaoKeys },
    });

    expect(otherCaoResponse.statusCode).toEqual(400);
    expect(otherCaoResponse.json).toEqual(
      expect.objectContaining({
        errorCode: 'key_does_not_match_did_doc',
      }),
    );
    await expect(
      mongoDb().collection('tenants').countDocuments(),
    ).resolves.toEqual(0);
    await expect(
      mongoDb().collection('keys').countDocuments(),
    ).resolves.toEqual(0);

    operatorPrincipal.caoDid = OPERATOR_CAO_DID;
    const response = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/create',
      payload,
    });

    expect(response.statusCode).toEqual(200);
    expect(response.json.tenant.caoDid).toEqual(OPERATOR_CAO_DID);
  });

  it('rejects create when the request supplies caoDid', async () => {
    const payload = await buildCreatePayload(OPERATOR_CAO_DID);

    const response = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/create',
      payload,
    });

    expect(response.statusCode).toEqual(400);
    expect(response.json).toEqual(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        errorCode: 'request_validation_failed',
      }),
    );
    await expect(
      mongoDb().collection('tenants').countDocuments(),
    ).resolves.toEqual(0);
    await expect(
      mongoDb().collection('keys').countDocuments(),
    ).resolves.toEqual(0);
  });

  it("lists only the authenticated CAO's tenants", async () => {
    const [ownTenantA, ownTenantB] = await Promise.all([
      persistTenant({ caoDid: OPERATOR_CAO_DID }),
      persistTenant({ caoDid: OPERATOR_CAO_DID }),
      persistTenant({ caoDid: OTHER_CAO_DID }),
    ]);

    const response = await fastify.injectJson({
      method: 'GET',
      url: '/operator/tenants/get',
    });

    expect(response.statusCode).toEqual(200);
    expect(map('id', response.json.tenants).sort()).toEqual(
      [ownTenantA._id, ownTenantB._id].sort(),
    );
  });

  const checkScopedTenantFilter = (parameter, field) => async () => {
    const [ownTenant, foreignTenant] = await Promise.all([
      persistTenant({ caoDid: OPERATOR_CAO_DID }),
      persistTenant({ caoDid: OTHER_CAO_DID }),
      persistTenant({ caoDid: OPERATOR_CAO_DID }),
    ]);
    const query = `${parameter}=${ownTenant[field]}&${parameter}=${foreignTenant[field]}`;

    const response = await fastify.injectJson({
      method: 'GET',
      url: `/operator/tenants/get?${query}`,
    });

    expect(response.statusCode).toEqual(200);
    expect(map('id', response.json.tenants)).toEqual([ownTenant._id]);
  };

  for (const [parameter, field] of [
    ['tenantId', '_id'],
    ['did', 'did'],
  ]) {
    it(
      `scopes the ${parameter} filter to the authenticated CAO`,
      checkScopedTenantFilter(parameter, field),
    );
  }

  it('deletes a tenant owned by the authenticated CAO and its keys', async () => {
    const tenant = await persistTenant({ caoDid: OPERATOR_CAO_DID });
    await persistKey({ tenant });

    const response = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/delete',
      payload: { tenantId: tenant._id },
    });

    expect(response.statusCode).toEqual(200);
    await expect(loadTenant(tenant._id)).resolves.toBeNull();
    await expect(loadKeys(tenant._id)).resolves.toEqual([]);
  });

  it('conceals a foreign tenant before checking or removing related records', async () => {
    const foreignTenant = await persistTenant({ caoDid: OTHER_CAO_DID });
    const foreignKey = await persistKey({ tenant: foreignTenant });
    const foreignService = await persistIssuerService({
      tenant: foreignTenant,
    });
    const unknownResponse = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/delete',
      payload: { tenantId: new ObjectId() },
    });

    const foreignResponse = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/delete',
      payload: { tenantId: foreignTenant._id },
    });

    expect(comparableResponse(foreignResponse)).toEqual(
      comparableResponse(unknownResponse),
    );
    await expect(loadTenant(foreignTenant._id)).resolves.toEqual(
      expect.objectContaining({ caoDid: OTHER_CAO_DID }),
    );
    await expect(loadKeys(foreignTenant._id)).resolves.toEqual([
      expect.objectContaining({ _id: new ObjectId(foreignKey._id) }),
    ]);
    await expect(
      mongoDb()
        .collection('issuerServices')
        .findOne({ _id: new ObjectId(foreignService._id) }),
    ).resolves.toEqual(
      expect.objectContaining({ _id: new ObjectId(foreignService._id) }),
    );
  });

  it('conceals a foreign tenant from updates', async () => {
    const foreignTenant = await persistTenant({ caoDid: OTHER_CAO_DID });
    const unknownPayload = {
      tenantId: new ObjectId(),
      tenant: {
        credentialSigningAlgorithm: 'ES256',
        logo: foreignTenant.logo,
        name: foreignTenant.name,
      },
    };

    const unknownResponse = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/update',
      payload: unknownPayload,
    });
    const foreignResponse = await fastify.injectJson({
      method: 'POST',
      url: '/operator/tenants/update',
      payload: { ...unknownPayload, tenantId: foreignTenant._id },
    });

    expect(comparableResponse(foreignResponse)).toEqual(
      comparableResponse(unknownResponse),
    );
    await expect(loadTenant(foreignTenant._id)).resolves.toEqual(
      expect.objectContaining({
        caoDid: OTHER_CAO_DID,
      }),
    );
    await expect(loadTenant(foreignTenant._id)).resolves.not.toEqual(
      expect.objectContaining({ credentialSigningAlgorithm: 'ES256' }),
    );
  });
});

const expectedTenant = (tenant, overrides) =>
  applyOverrides(
    {
      id: tenant._id ?? expect.stringMatching(OBJECT_ID_FORMAT),
      createdAt: expect.stringMatching(ISO_DATETIME_FORMAT),
      updatedAt: expect.stringMatching(ISO_DATETIME_FORMAT),
      hostUrl: 'https://localhost.test',
      caoDid: 'did:ion:e89fYWr0Lkfd_pa18fdk',
      logo: 'https://localhost.test/logo.png',
      name: 'fooName',
      ...omit(['_id'], tenant),
    },
    overrides,
  );

const expectedKeyMetadatas = map((key) => ({
  id: expect.stringMatching(OBJECT_ID_FORMAT),
  createdAt: expect.stringMatching(ISO_DATETIME_FORMAT),
  ...omit(['jwk'], key),
}));

const expectedTenantKeyByPurpose = (key) => ({
  _id: expect.any(ObjectId),
  publicJwk: key.jwk ? publicKeyFromPrivateKey(key.jwk) : undefined,
  ...omit(['jwk', 'purposes'], key),
});

const setupCreateTenantRegistrarMocks = (did, didDoc, profileOverrides) => {
  const didParam = encodeURIComponent(did);
  mockHttpClientJsonRoute('get', `api/v0.6/resolve-did/${didParam}`, didDoc);
  mockHttpClientJsonRoute(
    'get',
    `api/v0.6/organizations/${didParam}/verified-profile`,
    {
      credentialSubject: {
        name: 'fooName',
        logo: 'https://localhost.test/logo.png',
        ...profileOverrides,
      },
    },
  );
};
