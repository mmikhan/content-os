import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";

const readKey = (encoded: string) => {
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new Error("The encryption key must be 32 bytes, encoded as base64");
  }
  return key;
};

/**
 * `owner` is bound into the ciphertext, so a value copied onto another
 * workspace's row can't be decrypted there.
 */
export const encryptSecret = (
  secret: string,
  { encryptionKey, owner }: { encryptionKey: string; owner: string }
) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, readKey(encryptionKey), iv);
  cipher.setAAD(Buffer.from(owner));
  const data = Buffer.concat([cipher.update(secret, "utf-8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) =>
      typeof part === "string" ? part : part.toString("base64url")
    )
    .join(".");
};

export const decryptSecret = (
  encrypted: string,
  { encryptionKey, owner }: { encryptionKey: string; owner: string }
) => {
  const [version, iv, tag, data] = encrypted.split(".");
  if (version !== VERSION || !iv || !tag || !data) {
    throw new Error("Unknown secret format");
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    readKey(encryptionKey),
    Buffer.from(iv, "base64url"),
    { authTagLength: 16 }
  );
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf-8");
};
