import { connection } from 'next/server'

// Render the form with this request's plan and return path, not a static spinner.
export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  await connection()
  return children
}
