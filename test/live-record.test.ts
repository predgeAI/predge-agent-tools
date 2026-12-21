import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
    PREDGE_ATTESTATION_PUBLIC_KEY,
    PREDGE_RETIRED_KEYS,
    PREDGE_REVOKED_KEYS,
    canonicalJson,
    verifyBodySignature,
    verifyPredgeRecord,
} from "../shared/verify";

const text = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
const header = (f: string) => text(f).match(/^x-predge-body-signature: (.*)$/im)![1].trim();
const raw2 = text("settlement-risk-v2.json"); // GET /v1/settlement-risk/2169995, 2026-12-21
const raw1 = text("settlement-risk-v1-retired-key.json"); // signed 2026-10-22 by kid 3b6551a6439b9bda
const v2 = JSON.parse(raw2).attestation;
const v1 = JSON.parse(raw1).attestation;

describe("live records under the default keys", () => {
    it("pins what the published key list says", () => {
        // biome-ignore lint/suspicious/noExplicitAny: key list JSON
        const keys = JSON.parse(text("predge-keys.json")).keys.filter((k: any) => k.role === "attestation");
        // biome-ignore lint/suspicious/noExplicitAny: key list JSON
        const by = (s: string) => keys.filter((k: any) => k.status === s).map((k: any) => k.public_key);
        expect([PREDGE_ATTESTATION_PUBLIC_KEY]).toEqual(by("active"));
        expect(PREDGE_RETIRED_KEYS).toEqual(by("retired"));
        expect(PREDGE_REVOKED_KEYS).toEqual(by("revoked"));
    });
    it("verifies a v2 record and its v2 body signature", () => {
        expect(v2.version).toBe("predge-attest-v2");
        expect(verifyPredgeRecord(JSON.parse(raw2))).toMatchObject({
            valid: true,
            kid: "998912866a4361a5",
            checks: { trustedKey: true, signature: true, payloadMatchesCanonical: true, contentHash: true, envelopeSignature: true },
        });
        const h = header("headers-v2.txt");
        expect(verifyBodySignature(raw2, h)).toBe(true);
        expect(verifyBodySignature(`${raw2} `, h)).toBe(false);
        expect(verifyBodySignature(raw2, h.replace(" v=2;", ""))).toBe(false);
        expect(verifyBodySignature(raw2, h.replace("v=2", "v=3"))).toBe(false);
    });
    it("still verifies a v1 record signed by the retired key", () => {
        expect(verifyPredgeRecord(JSON.parse(raw1)).valid).toBe(true);
        expect(verifyBodySignature(raw1, header("headers-v1.txt"))).toBe(true);
    });
    it("never lets one version pass as the other, and rejects unknown versions", () => {
        expect(verifyPredgeRecord({ ...v2, version: "predge-attest-v1" }).valid).toBe(false);
        expect(verifyPredgeRecord({ ...v2, version: undefined }).valid).toBe(false);
        expect(verifyPredgeRecord({ ...v1, version: "predge-attest-v2" }).valid).toBe(false);
        for (const version of ["predge-attest-v3", "", null]) {
            const r = verifyPredgeRecord({ ...v2, version });
            expect(r.valid).toBe(false);
            expect(r.error).toMatch(/Unknown signature version/);
        }
    });
    it("rejects a tampered v2 record", () => {
        const payload = { ...v2.payload, dispute_count: "0" };
        expect(verifyPredgeRecord({ ...v2, payload }).valid).toBe(false);
        expect(verifyPredgeRecord({ ...v2, payload, canonical: canonicalJson(payload), content_hash: undefined }).checks.signature).toBe(false);
    });
    it("rejects the revoked key and an unknown key", () => {
        expect(verifyPredgeRecord({ ...v2, public_key: PREDGE_REVOKED_KEYS[0] }).error).toMatch(/revoked/);
        expect(verifyPredgeRecord(v2, [PREDGE_RETIRED_KEYS[0]]).checks.trustedKey).toBe(false);
    });
});
