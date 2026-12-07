import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { ml_kem768_x25519 as kem } from "@noble/post-quantum/hybrid.js";

export const PQ_ALG = "xwing-hkdf-sha256-aes256gcm/v1";

export interface EncryptedSecret {
  alg: string;
  key_id: string;
  kem_ct: string;
  nonce: string;
  ciphertext: string;
}

const SEED_LEN = kem.lengths.seed ?? 32;
const INFO_PREFIX = "boomscrollai/api-key/v1|";
const TAG_LEN = 16;

let cached: { publicKey: Uint8Array; secretKey: Uint8Array } | null = null;

function serverKeys() {
  if (cached) return cached;
  const b64 = process.env.PQ_KEM_SEED;
  if (!b64) throw new Error("Missing env var PQ_KEM_SEED (generate one with `npx tsx scripts/gen-pq-keys.ts`)");
  const seed = Buffer.from(b64, "base64");
  if (seed.length !== SEED_LEN) {
    throw new Error(`PQ_KEM_SEED must be base64 of exactly ${SEED_LEN} bytes (got ${seed.length})`);
  }
  const { publicKey, secretKey } = kem.keygen(new Uint8Array(seed));
  seed.fill(0);
  cached = { publicKey, secretKey };
  return cached;
}

function keyId(): string {
  return process.env.PQ_KEM_KEY_ID || "k1";
}

function deriveKey(sharedSecret: Uint8Array, kemCt: Uint8Array, aad: string): Buffer {
  const okm = hkdfSync("sha256", sharedSecret, kemCt.subarray(0, 32), INFO_PREFIX + aad, 32);
  return Buffer.from(okm);
}

export function generateSeedBase64(): string {
  return randomBytes(SEED_LEN).toString("base64");
}

export function encryptSecret(plaintext: string, aad: string): EncryptedSecret {
  const { publicKey } = serverKeys();
  const { cipherText, sharedSecret } = kem.encapsulate(publicKey);
  const key = deriveKey(sharedSecret, cipherText, aad);
  try {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(Buffer.from(aad, "utf8"));
    const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      alg: PQ_ALG,
      key_id: keyId(),
      kem_ct: Buffer.from(cipherText).toString("base64"),
      nonce: nonce.toString("base64"),
      ciphertext: Buffer.concat([enc, tag]).toString("base64"),
    };
  } finally {
    key.fill(0);
    sharedSecret.fill(0);
  }
}

export function decryptSecret(rec: EncryptedSecret, aad: string): string {
  if (rec.alg !== PQ_ALG) throw new Error(`Unsupported encryption algorithm: ${rec.alg}`);
  const { secretKey } = serverKeys();
  const kemCt = new Uint8Array(Buffer.from(rec.kem_ct, "base64"));
  const sharedSecret = kem.decapsulate(kemCt, secretKey);
  const key = deriveKey(sharedSecret, kemCt, aad);
  try {
    const nonce = Buffer.from(rec.nonce, "base64");
    const all = Buffer.from(rec.ciphertext, "base64");
    if (nonce.length !== 12 || all.length < TAG_LEN) throw new Error("Malformed encrypted secret");
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(all.subarray(all.length - TAG_LEN));
    const dec = Buffer.concat([decipher.update(all.subarray(0, all.length - TAG_LEN)), decipher.final()]);
    return dec.toString("utf8");
  } finally {
    key.fill(0);
    sharedSecret.fill(0);
  }
}
