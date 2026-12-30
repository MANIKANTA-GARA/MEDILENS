import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';

const SECTIONS = [
  {
    title: '1. What Data Is Processed',
    body: 'MediLens processes your account email, display name, language and accessibility preferences, and the text extracted from medical documents or medicine packaging photos you choose to upload.',
  },
  {
    title: '2. Why Medical Documents Are Processed',
    body: 'Document contents are processed strictly to classify the document type, extract laboratory measurements or radiology text, translate plain language explanations into your selected language, and answer follow up questions about that report.',
  },
  {
    title: '3. How Uploads Are Handled',
    body: 'Uploaded PDFs and photographs are validated in temporary server storage and deleted immediately after text extraction completes, including when an error occurs.',
  },
  {
    title: '4. Data Retention',
    body: 'Original uploaded medical files are not permanently stored by default. Only if you explicitly opt in to saving Report History does MediLens store structured extracted metadata, summaries, and consultation questions inside your private database records.',
  },
  {
    title: '5. Deletion Rights',
    body: 'You can permanently delete any saved report record and its associated lab values, chat messages, and doctor questions at any time from History, or permanently delete your entire account from your Profile settings.',
  },
  {
    title: '6. AI Processing',
    body: 'Text extraction and multilingual explanation generation run through server side API calls. Uploaded text is isolated as untrusted data and is never exposed in application logs or browser API keys.',
  },
  {
    title: '7. Third Party Providers',
    body: 'MediLens relies on Supabase for authenticated PostgreSQL storage with Row Level Security, Google Gemini AI through secure backend endpoints for structured medical explanation and translation, and configured OCR services when scanning images.',
  },
];

export function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-28 pb-16 space-y-8">
        <Link to="/" className="inline-flex items-center gap-2 body-5 text-teal-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to home</span>
        </Link>

        <div className="space-y-3">
          <h1 className="heading-2">Privacy Policy</h1>
          <p className="body-3 ml-text-secondary">
            How MediLens protects your personal health documents, enforces row level isolation, and
            keeps raw upload retention temporary by default.
          </p>
        </div>

        <div className="space-y-4">
          {SECTIONS.map((sec) => (
            <section
              key={sec.title}
              className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-2"
            >
              <h2 className="title-2 font-semibold">{sec.title}</h2>
              <p className="body-6 ml-text-secondary">{sec.body}</p>
            </section>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
