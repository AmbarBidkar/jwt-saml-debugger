import { Debugger } from "@/components/Debugger";

export default function Page() {
  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">JWT and SAML debugger</h1>
          <p className="mt-2 text-dim">Paste a token or a SAML response to see who issued it, who it is for and whether it is still valid.</p>
        </div>
        <p className="flex items-center gap-2 rounded-lg border border-accent px-3 py-2 text-sm font-medium text-accent">
          <svg viewBox="0 0 20 20" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="4" y="9" width="12" height="8" rx="1.5" />
            <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
          </svg>
          100% client-side: nothing leaves your browser
        </p>
      </header>
      <Debugger />
      <footer className="max-w-3xl text-sm text-dim">
        This page&rsquo;s security policy blocks every outgoing connection, so scripts cannot send your token anywhere. To check, open the Network tab in your browser&rsquo;s developer tools and paste something. Signatures are shown, not verified.
      </footer>
    </main>
  );
}
