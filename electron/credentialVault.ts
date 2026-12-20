import fs from 'node:fs';
import path from 'node:path';
import { isServerProviderId, SERVER_PROVIDER_IDS, type ServerProviderId } from '../server/types.ts';
import type { CredentialStorageMode } from './desktopTypes.ts';

/**
 * Abstraction for OS-backed credential encryption/storage.
 *
 * Current implementation uses Electron `safeStorage` (backed by Windows DPAPI
 * when running on Windows) to store encrypted credential blobs in app userData.
 * To migrate to native Windows Credential Manager (e.g., via `keytar` or a
 * native N-API addon), implement this interface and inject it into
 * `createDesktopCredentialVault`.
 */
export interface OsEncryptionProvider {
  isAvailable(): boolean;
  encrypt(plaintext: string): Buffer;
  decrypt(ciphertext: Buffer): string;
}

interface EncryptedVaultFile {
  version: 1;
  algorithm: 'electron-safe-storage';
  entries: Partial<Record<ServerProviderId, string>>;
}

export interface DesktopCredentialVault {
  getStorageMode(): CredentialStorageMode;
  loadAll(): Partial<Record<ServerProviderId, string>>;
  setKey(providerId: ServerProviderId, apiKey: string): void;
  deleteKey(providerId: ServerProviderId): void;
  clearAll(): void;
}

function readVaultFile(filePath: string): EncryptedVaultFile {
  try {
    if (!fs.existsSync(filePath)) {
      return { version: 1, algorithm: 'electron-safe-storage', entries: {} };
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<EncryptedVaultFile>;
    if (
      parsed.version !== 1 ||
      parsed.algorithm !== 'electron-safe-storage' ||
      typeof parsed.entries !== 'object' ||
      parsed.entries === null
    ) {
      return { version: 1, algorithm: 'electron-safe-storage', entries: {} };
    }
    const sanitizedEntries: Partial<Record<ServerProviderId, string>> = {};
    for (const providerId of SERVER_PROVIDER_IDS) {
      const value = parsed.entries[providerId];
      if (typeof value === 'string' && value.length > 0 && value.length < 16_384) {
        sanitizedEntries[providerId] = value;
      }
    }
    return {
      version: 1,
      algorithm: 'electron-safe-storage',
      entries: sanitizedEntries,
    };
  } catch {
    return { version: 1, algorithm: 'electron-safe-storage', entries: {} };
  }
}

function writeVaultFileAtomic(filePath: string, vault: EncryptedVaultFile): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(vault, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup failure after write error.
    }
    throw error;
  }
}

export function createDesktopCredentialVault(options: {
  vaultFilePath: string;
  encryption: OsEncryptionProvider;
}): DesktopCredentialVault {
  const { vaultFilePath, encryption } = options;

  function canEncrypt(): boolean {
    try {
      return encryption.isAvailable();
    } catch {
      return false;
    }
  }

  return {
    getStorageMode(): CredentialStorageMode {
      return canEncrypt() ? 'os-encrypted' : 'session-memory';
    },

    loadAll(): Partial<Record<ServerProviderId, string>> {
      if (!canEncrypt()) {
        return {};
      }
      const vault = readVaultFile(vaultFilePath);
      const result: Partial<Record<ServerProviderId, string>> = {};

      for (const providerId of SERVER_PROVIDER_IDS) {
        const encoded = vault.entries[providerId];
        if (!encoded) {
          continue;
        }
        try {
          const decrypted = encryption.decrypt(Buffer.from(encoded, 'base64')).trim();
          if (decrypted.length > 0) {
            result[providerId] = decrypted;
          }
        } catch {
          // Skip unreadable entries (e.g. rotated Windows profile key) without crashing.
        }
      }

      return result;
    },

    setKey(providerId: ServerProviderId, apiKey: string): void {
      if (!isServerProviderId(providerId)) {
        return;
      }
      // Never write plaintext API keys to disk when OS encryption is unavailable.
      if (!canEncrypt()) {
        return;
      }
      const trimmed = apiKey.trim();
      if (!trimmed) {
        return;
      }
      const vault = readVaultFile(vaultFilePath);
      const encrypted = encryption.encrypt(trimmed);
      vault.entries[providerId] = encrypted.toString('base64');
      writeVaultFileAtomic(vaultFilePath, vault);
    },

    deleteKey(providerId: ServerProviderId): void {
      if (!isServerProviderId(providerId)) {
        return;
      }
      if (!fs.existsSync(vaultFilePath)) {
        return;
      }
      const vault = readVaultFile(vaultFilePath);
      if (!(providerId in vault.entries)) {
        return;
      }
      delete vault.entries[providerId];
      writeVaultFileAtomic(vaultFilePath, vault);
    },

    clearAll(): void {
      try {
        if (fs.existsSync(vaultFilePath)) {
          fs.unlinkSync(vaultFilePath);
        }
      } catch {
        // Ignore cleanup errors during uninstall/reset.
      }
    },
  };
}
