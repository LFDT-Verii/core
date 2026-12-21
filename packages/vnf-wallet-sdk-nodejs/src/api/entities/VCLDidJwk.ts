/* eslint-disable max-classes-per-file */
import { KeyPairKeyObjectResult } from 'crypto';
import VCLPublicJwk from './VCLPublicJwk';
import { Dictionary } from '../VCLTypes';

export default class VCLDidJwk {
    private constructor(
        public readonly payload: Dictionary<any>,
        public readonly did: string,
        public readonly publicJwk: VCLPublicJwk,
        public readonly kid: string,
        public readonly keyId: string,
    ) {}

    // companion object
    static readonly DidJwkPrefix = 'did:jwk:';

    static readonly DidJwkSuffix = '#0';

    static readonly KeyDid = 'did';

    static readonly KeyKid = 'kid';

    static readonly KeyKeyId = 'keyId';

    static readonly KeyPublicJwk = 'publicJwk';

    static Utils = class {
        static generateDidJwk = async (ecKey: KeyPairKeyObjectResult) => {
            // canonicalize is ESM-only; a static import compiles to require() under module Node16
            const { default: canonicalize } = await import('canonicalize');
            const publicJwk = ecKey.publicKey.export({ format: 'jwk' });
            return `${VCLDidJwk.DidJwkPrefix}${Buffer.from(
                canonicalize(publicJwk)!,
            ).toString('base64url')}`;
        };

        static generateKidFromDidJwk = async (
            ecKey: KeyPairKeyObjectResult,
        ): Promise<string> => {
            return `${await VCLDidJwk.Utils.generateDidJwk(ecKey)}${VCLDidJwk.DidJwkSuffix}`;
        };
    };

    public static fromString(didJwkStr: string): VCLDidJwk {
        return VCLDidJwk.fromJSON(JSON.parse(didJwkStr));
    }

    public static fromJSON(didJwkJson: Dictionary<any>): VCLDidJwk {
        return new VCLDidJwk(
            didJwkJson,
            didJwkJson[VCLDidJwk.KeyDid],
            VCLPublicJwk.fromJSON(didJwkJson[VCLDidJwk.KeyPublicJwk]),
            didJwkJson[VCLDidJwk.KeyKid],
            didJwkJson[VCLDidJwk.KeyKeyId],
        );
    }
}
