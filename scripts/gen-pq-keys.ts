import { randomBytes } from "node:crypto";
import { ml_kem768_x25519 } from "@noble/post-quantum/hybrid.js";

const len = ml_kem768_x25519.lengths.seed ?? 32;
console.log(`PQ_KEM_SEED=${randomBytes(len).toString("base64")}`);
console.log("PQ_KEM_KEY_ID=k1");
console.error("WARNING: store this seed in a secret manager; losing it makes all stored API keys undecryptable, leaking it exposes them.");
