import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { isOrganiser } from '@/lib/session';

export default async function LoginPage() {
  if (await isOrganiser()) redirect('/admin');
  return <LoginForm />;
}
