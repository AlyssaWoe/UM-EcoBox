import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from '../lib/session';

export function DashboardLink() {
  const { user } = useSession();
  if (!user) return null;
  return <Link to={user.homePath} className="btn btn-ghost mb-6 !min-h-[42px] !px-4 text-[14px]"><ChevronLeft size={17} aria-hidden="true" /> Back to dashboard</Link>;
}
