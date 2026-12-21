import { createPublicKey, KeyPairKeyObjectResult } from 'crypto';
import { describe, test } from 'node:test';
import { expect } from 'expect';

import VCLDidJwk from '../../src/api/entities/VCLDidJwk';
import { DidJwkMocks } from '../infrastructure/resources/valid/DidJwkMocks';

describe('VCLDidJwk', () => {
    let subject: VCLDidJwk;
    const expectedPayload = DidJwkMocks.DidJwkJson;
    const expectedDid = [
        'did:jwk:eyJjcnYiOiJQLTI1NiIsImt0eSI6IkVDIiwieCI6InI5ZnlhNTJJbG1U',
        'bzN5YlMwd19HZWZlUV9SWDJFSF9ISm1TV3FZWU8ySlkiLCJ5IjoicFFUUmE3',
        'R2txYzVrajZvZGVNcXBnVjVUNExqYlphNEY1S1R1MkpEclduYyJ9',
    ].join('');
    const expectedKid = `${expectedDid}#0`;
    const expectedKeyId = '6630f0a67b097c289711f583';
    const expectedPublicJwk = {
        kty: 'EC',
        crv: 'P-256',
        y: 'pQTRa7Gkqc5kj6odeMqpgV5T4LjbZa4F5KTu2JDrWnc',
        x: 'r9fya52IlmTo3ybS0w_GefeQ_RX2EH_HJmSWqYYO2JY',
    };

    test('creates a public JWK from a string', () => {
        subject = VCLDidJwk.fromString(DidJwkMocks.DidJwkStr);

        expect(subject.payload).toStrictEqual(expectedPayload);
        expect(subject.did).toEqual(expectedDid);
        expect(subject.kid).toEqual(expectedKid);
        expect(subject.keyId).toEqual(expectedKeyId);
        expect(subject.publicJwk.valueJson).toStrictEqual(expectedPublicJwk);
    });

    test('creates a public JWK from json', () => {
        subject = VCLDidJwk.fromJSON(DidJwkMocks.DidJwkJson);

        expect(subject.payload).toStrictEqual(expectedPayload);
        expect(subject.did).toEqual(expectedDid);
        expect(subject.kid).toEqual(expectedKid);
        expect(subject.keyId).toEqual(expectedKeyId);
        expect(subject.publicJwk.valueJson).toStrictEqual(expectedPublicJwk);
    });

    test('generates the did:jwk of a public key from its canonical JWK', async () => {
        const publicKey = createPublicKey({
            key: expectedPublicJwk,
            format: 'jwk',
        });

        const did = await VCLDidJwk.Utils.generateDidJwk({
            publicKey,
        } as KeyPairKeyObjectResult);

        expect(did).toEqual(expectedDid);
    });

    test('generates the kid of a public key from its did:jwk', async () => {
        const key = {
            publicKey: createPublicKey({
                key: expectedPublicJwk,
                format: 'jwk',
            }),
        } as KeyPairKeyObjectResult;

        const kid = await VCLDidJwk.Utils.generateKidFromDidJwk(key);
        const did = await VCLDidJwk.Utils.generateDidJwk(key);

        expect(kid).toEqual(expectedKid);
        expect(kid).toEqual(`${did}#0`);
    });
});
