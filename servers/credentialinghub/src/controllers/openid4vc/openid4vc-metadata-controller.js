/*
 * Copyright 2025 Velocity Team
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

const cors = require('@fastify/cors');
const { KeyPurposes } = require('@verii/crypto');
const { toDidUrl } = require('@verii/did-doc');
const { algFromJwk, jwkThumbprint } = require('@verii/jwt');
const { pick } = require('lodash/fp');
const {
  getCredentialIssuerMetadata,
  getAuthorizationServerMetadata,
} = require('../../entities/openid4vci');

const APPLICATION_JWT_MEDIA_TYPE = 'application/jwt';
// The public key members of EC and RSA JWKs (RFC 7518 sections 6.2.1 and 6.3.1)
const PUBLIC_KEY_MEMBERS = ['kty', 'crv', 'x', 'y', 'n', 'e'];
const openid4vcMetadataController = async (fastify) => {
  fastify
    .register(cors, { origin: true })
    .autoSchemaPreset({ tags: ['OpenID4VCI'] })
    .get(
      '/.well-known/openid-credential-issuer/r/:tenantId',
      {
        schema: fastify.autoSchema({
          summary: 'Get OpenID4VCI credential issuer metadata',
          operationId: 'getOpenid4vciCredentialIssuerMetadata',
        }),
      },
      async (req, reply) => {
        const credentialIssuerMetadata = await getCredentialIssuerMetadata(req);
        if (req.headers.accept?.includes(APPLICATION_JWT_MEDIA_TYPE)) {
          reply.type(APPLICATION_JWT_MEDIA_TYPE);
          const exchangesKey = req.tenant.keysByPurpose[KeyPurposes.EXCHANGES];
          return req.kms.signJwt(credentialIssuerMetadata, exchangesKey._id, {
            issuer: req.tenant.did,
            subject: req.tenant.did,
            kid: toDidUrl(req.tenant.did, exchangesKey.kidFragment),
            expiresIn: '1w',
          });
        }
        return credentialIssuerMetadata;
      },
    )
    .get(
      '/.well-known/oauth-authorization-server/r/:tenantId',
      {
        schema: fastify.autoSchema({
          summary: 'Get OpenID4VCI authorization server metadata',
          operationId: 'getOpenid4vciAuthorizationServerMetadata',
        }),
      },
      async (req) => {
        const authorizationServerMetadata =
          await getAuthorizationServerMetadata(req);
        const exchangesKey = req.tenant.keysByPurpose[KeyPurposes.EXCHANGES];
        return {
          signed_metadata: await req.kms.signJwt(
            authorizationServerMetadata,
            exchangesKey._id,
            {
              issuer: req.tenant.did,
              subject: req.tenant.did,
              kid: toDidUrl(req.tenant.did, exchangesKey.kidFragment),
              expiresIn: '1w',
            },
          ),
        };
      },
    )
    .get(
      '/r/:tenantId/oauth/jwks.json',
      {
        schema: fastify.autoSchema({
          summary: 'Get the OpenID4VCI authorization server JWK Set',
          operationId: 'getOpenid4vciAuthorizationServerJwks',
        }),
      },
      async (req) => {
        const exchangesKey = req.tenant.keysByPurpose[KeyPurposes.EXCHANGES];
        return {
          keys: [
            {
              ...pick(PUBLIC_KEY_MEMBERS, exchangesKey.publicJwk),
              kid: await jwkThumbprint(exchangesKey.publicJwk),
              alg: algFromJwk(exchangesKey.publicJwk),
              use: 'sig',
            },
          ],
        };
      },
    );
};

module.exports = openid4vcMetadataController;
