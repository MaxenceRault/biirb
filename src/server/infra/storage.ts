import "server-only";
import { Storage, type Bucket } from "@google-cloud/storage";
import { isE2eMode } from "@/server/config";

// Même identité IAM que la base : aucune clé dans l'app.

const globalForStorage = globalThis as unknown as { storage?: Storage };

// Tests de bout en bout : bucket simulé, rien n'est envoyé (les photos ont une adresse, jamais de fichier).
const fakeBucket = { file: () => ({ save: async () => {}, delete: async () => {} }) } as unknown as Bucket;

export function getBucket(name: string) {
  if (isE2eMode()) return fakeBucket;
  globalForStorage.storage ??= new Storage();
  return globalForStorage.storage.bucket(name);
}

export function publicUrl(bucket: string, path: string) {
  return `https://storage.googleapis.com/${bucket}/${path}`;
}
