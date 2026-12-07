import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Pq = typeof import("./pq");
let pq: Pq;

beforeAll(async () => {
  pq = await import("./pq");
  process.env.PQ_KEM_SEED = pq.generateSeedBase64();
});

const AAD = "user-1:openai";

describe("pq encryption", () => {
  it("round trips", () => {
    const rec = pq.encryptSecret("sk-secret-123", AAD);
    expect(rec.alg).toBe(pq.PQ_ALG);
    expect(rec.key_id).toBe("k1");
    expect(pq.decryptSecret(rec, AAD)).toBe("sk-secret-123");
  });

  it("fails with wrong AAD", () => {
    const rec = pq.encryptSecret("sk-secret-123", AAD);
    expect(() => pq.decryptSecret(rec, "user-2:openai")).toThrow();
  });

  it("fails on tampered ciphertext", () => {
    const rec = pq.encryptSecret("sk-secret-123", AAD);
    const buf = Buffer.from(rec.ciphertext, "base64");
    buf[0] ^= 1;
    expect(() => pq.decryptSecret({ ...rec, ciphertext: buf.toString("base64") }, AAD)).toThrow();
  });

  it("fails on tampered kem_ct", () => {
    const rec = pq.encryptSecret("sk-secret-123", AAD);
    const buf = Buffer.from(rec.kem_ct, "base64");
    buf[buf.length - 1] ^= 1;
    expect(() => pq.decryptSecret({ ...rec, kem_ct: buf.toString("base64") }, AAD)).toThrow();
  });

  it("rejects unknown alg", () => {
    const rec = pq.encryptSecret("x", AAD);
    expect(() => pq.decryptSecret({ ...rec, alg: "nope" }, AAD)).toThrow(/Unsupported/);
  });

  it("produces different outputs for the same plaintext", () => {
    const a = pq.encryptSecret("same", AAD);
    const b = pq.encryptSecret("same", AAD);
    expect(a.kem_ct).not.toBe(b.kem_ct);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });
});
