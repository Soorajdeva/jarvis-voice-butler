import { type NextRequest, NextResponse } from 'next/server';
import { createAdminAccount, hasAdminAccount, validatePasswordStrength } from '@/lib/auth-db';

export async function GET() {
  const isConfigured = hasAdminAccount();
  return NextResponse.json({
    setupRequired: !isConfigured,
  });
}

export async function POST(req: NextRequest) {
  try {
    // 1. Ensure initial setup can only ever be completed once
    if (hasAdminAccount()) {
      return NextResponse.json(
        {
          error: 'Administrator setup has already been completed. Unauthorized to repeat setup.',
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!username) {
      return NextResponse.json({ error: 'Administrator username is required.' }, { status: 400 });
    }

    if (username.length < 3) {
      return NextResponse.json(
        { error: 'Username must be at least 3 characters long.' },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json({ error: 'Password is required.' }, { status: 400 });
    }

    if (password !== confirmPassword) {
      return NextResponse.json({ error: 'Passwords do not match.' }, { status: 400 });
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return NextResponse.json(
        { error: strength.message || 'Password does not meet security requirements.' },
        { status: 400 }
      );
    }

    // 2. Securely create administrator account with bcrypt hash
    const result = await createAdminAccount(username, password);
    if (!result.success || !result.username) {
      return NextResponse.json(
        { error: result.error || 'Failed to create administrator account.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Administrator account configured successfully. You may now log in.',
      user: { username: result.username },
    });
  } catch (error) {
    console.error('Setup error:', error);
    return NextResponse.json(
      { error: 'Internal server error during administrator setup.' },
      { status: 500 }
    );
  }
}
