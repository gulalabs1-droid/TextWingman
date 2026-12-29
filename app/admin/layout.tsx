import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { AdminSidebar } from '@/components/admin/sidebar';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { isAdmin } = await requireAdmin();

  if (!isAdmin) {
    return <main className="mx-auto max-w-md p-8 text-white">
      <h1 className="text-xl font-bold">Administrator access required</h1>
      <p className="my-4">This session does not have admin access. Sign out in Account and sign in with your administrator email.</p>
      <Link href="/app" className="underline">Return to Coach</Link>
    </main>;
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0f]">
      <AdminSidebar />
      <main className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
