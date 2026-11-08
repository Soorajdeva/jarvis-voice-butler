import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

export interface AdminAccount {
  username: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

function getDatabaseFilePath(): string {
  if (process.env.JARVIS_AUTH_DB_PATH) {
    return path.resolve(process.env.JARVIS_AUTH_DB_PATH);
  }

  // Persistent storage directory within project data or LOCALAPPDATA
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    return path.join(localAppData, 'jarvis_voice_butler', 'admin_account.json');
  }

  return path.join(process.cwd(), 'data', 'admin_account.json');
}

function readAccountFile(): AdminAccount | null {
  const filePath = getDatabaseFilePath();
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as AdminAccount;
    if (parsed && typeof parsed.username === 'string' && typeof parsed.passwordHash === 'string') {
      return parsed;
    }
    return null;
  } catch (err) {
    console.error('Failed reading admin account file:', err);
    return null;
  }
}

function writeAccountFile(account: AdminAccount): void {
  const filePath = getDatabaseFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Atomic write via temporary file
  const tempPath = `${filePath}.tmp.${Date.now()}`;
  fs.writeFileSync(tempPath, JSON.stringify(account, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

export function hasAdminAccount(): boolean {
  const account = readAccountFile();
  return account !== null && Boolean(account.username) && Boolean(account.passwordHash);
}

export function getAdminUsername(): string | null {
  const account = readAccountFile();
  return account ? account.username : null;
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  if (!password || password.length < 8) {
    return {
      valid: false,
      message: 'Password must be at least 8 characters long.',
    };
  }

  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);

  if (!hasLetter || !hasNumberOrSymbol) {
    return {
      valid: false,
      message: 'Password must contain both letters and numbers or symbols.',
    };
  }

  return { valid: true };
}

export async function createAdminAccount(
  username: string,
  password: string
): Promise<{ success: boolean; error?: string; username?: string }> {
  // Prevent unauthorized users from repeating the initial setup process
  if (hasAdminAccount()) {
    return {
      success: false,
      error: 'Administrator account is already configured. Initial setup cannot be repeated.',
    };
  }

  const trimmedUser = username.trim();
  if (trimmedUser.length < 3) {
    return {
      success: false,
      error: 'Username must be at least 3 characters long.',
    };
  }

  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    return {
      success: false,
      error: strength.message,
    };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date().toISOString();

  const newAccount: AdminAccount = {
    username: trimmedUser,
    passwordHash,
    createdAt: now,
    updatedAt: now,
  };

  writeAccountFile(newAccount);

  return {
    success: true,
    username: trimmedUser,
  };
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<{ success: boolean; username?: string; error?: string }> {
  const account = readAccountFile();
  if (!account) {
    return {
      success: false,
      error: 'No administrator account configured. Please complete initial setup first.',
    };
  }

  const trimmedUser = username.trim();
  const isUserMatch = account.username.toLowerCase() === trimmedUser.toLowerCase();
  if (!isUserMatch) {
    return { success: false, error: 'Invalid credentials.' };
  }

  const isPasswordMatch = await bcrypt.compare(password, account.passwordHash);
  if (!isPasswordMatch) {
    return { success: false, error: 'Invalid credentials.' };
  }

  return { success: true, username: account.username };
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const account = readAccountFile();
  if (!account) {
    return { success: false, error: 'Administrator account not found.' };
  }

  const isCurrentMatch = await bcrypt.compare(currentPassword, account.passwordHash);
  if (!isCurrentMatch) {
    return { success: false, error: 'Current password is incorrect.' };
  }

  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) {
    return { success: false, error: strength.message };
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  account.passwordHash = newHash;
  account.updatedAt = new Date().toISOString();

  writeAccountFile(account);
  return { success: true };
}

/**
 * Reset admin account file for fresh testing if needed
 */
export function removeAdminAccount(): void {
  const filePath = getDatabaseFilePath();
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      console.error('Failed deleting admin account file:', err);
    }
  }
}
