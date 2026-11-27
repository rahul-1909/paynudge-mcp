import { redirect } from 'next/navigation'

// Root → redirect to dashboard (middleware will push to /login if not authed)
export default function RootPage() {
  redirect('/dashboard')
}
