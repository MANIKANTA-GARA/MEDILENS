import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="flex flex-1 flex-col items-center justify-center px-4 pt-28 pb-16 text-center space-y-5">
        <p className="font-mono caption-1 font-semibold text-teal-700">Error 404</p>
        <h1 className="heading-2">Page not found</h1>
        <p className="body-3 ml-text-secondary max-w-md">
          The page you requested does not exist or may have moved. Return to the MediLens home
          page or your dashboard.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="ml-btn-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
          <Link to="/dashboard" className="ml-btn-secondary">
            <span>Go to dashboard</span>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
