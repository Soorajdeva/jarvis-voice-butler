import { cookies, headers } from 'next/headers';
import { App } from '@/components/app/app';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { hasAdminAccount } from '@/lib/auth-db';
import { getAppConfig } from '@/lib/utils';

export default async function Page() {
  const hdrs = await headers();
  const cookieStore = await cookies();
  const appConfig = await getAppConfig(hdrs);

  const isSetupRequired = !hasAdminAccount();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  const user = sessionCookie?.value ? await verifySessionToken(sessionCookie.value) : null;
  const initialAuthenticated = Boolean(user) && !isSetupRequired;

  return (
    <App
      appConfig={appConfig}
      initialAuthenticated={initialAuthenticated}
      initialSetupRequired={isSetupRequired}
      initialUser={user}
    />
  );
}
