# File privacy and migration

## Access

The agent can read bundled references for calculations. They are outside the public directory. The workspace omits document provenance and only records consulted uploads as chat sources. The browser receives tool activity without private reasoning. Convex also filters older turns on read.

Downloads and previews use the authenticated artifact route. Convex resolves the account from the active session, checks file ownership and returns a scoped identifier. Only the server retrieves storage references. Every conversation mounts its owner's ready files, attached to it or not: the 50 most recently updated, plus any attached in that conversation. Another account's conversation never mounts them. The names of mounted files go to the model at the start of each conversation, and a file's contents go to it when the agent reads that file. Deletion revokes access to the file, while previous answers can retain derived information.

## Encryption

Set `ARTIFACT_ENCRYPTION_KEY` on the Next server to an independent random 32-byte key encoded as 64 hexadecimal characters. Generate it once per environment with `openssl rand -hex 32`. Keep it in a secret manager with a backup. All instances serving the same database need the same value. Changing or losing this key without re-encrypting the objects makes them unreadable.

For each direct upload the server issues fresh encryption material scoped to the authenticated owner. The browser encrypts the original before sending it to UploadThing. The server encrypts the text view separately. Each object uses AES-256-GCM with a random 12-byte IV and a key derived by HKDF-SHA256 from the master key, a random salt, owner and object type. Storage references encode the version, salt and provider key. The provider can serve the encrypted bytes by link.

This is application encryption. The server decrypts content for conversion, authenticated downloads and agent use. Content used for inference may reach the configured model provider. File names, status, chat messages and model history are outside this file encryption layer.

## Existing installations

1. Back up the encryption key and set it alongside the matching UploadThing and Convex configuration. Confirm the target deployment. Pause file changes during the migration and let conversions finish.
2. Deploy the Convex functions and Next routes together. Refresh open clients. Reads reject legacy objects until migrated.
3. Run `bun --conditions=react-server scripts/encrypt-artifacts.ts` with the matching server environment to count outstanding files. Add `--apply` to migrate. The script compares decrypted copies byte for byte before switching references. It reopens the stored copies before retiring old objects. Existing public links must be treated as exposed until cleanup succeeds.
4. Rerun the check. Resolve any skipped conversions or deletions and repeat until both pending and skipped counts are zero. Verify owner download and preview. This covers objects referenced by Convex. Review orphaned objects separately. Prior downloads and cached copies cannot be revoked.
