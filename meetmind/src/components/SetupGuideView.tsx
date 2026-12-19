import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { HealthStatus, ToastVariant } from '../types/meeting';

interface SetupGuideViewProps {
  health: HealthStatus | null;
  loadingHealth: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  onNotify: (title: string, description?: string, variant?: ToastVariant) => void;
}

const ENV_TEMPLATE = `GROQ_API_KEY="gsk_..."
GROQ_MODEL="llama-3.3-70b-versatile"
HINDSIGHT_API_KEY="hs_..."
HINDSIGHT_BASE_URL="https://api.hindsight.vectorize.io"
HINDSIGHT_BANK_ID="meetmind-workspace"`;

export function SetupGuideView({
  health,
  loadingHealth,
  healthError,
  onRefreshHealth,
  onNotify,
}: SetupGuideViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopied(true);
      onNotify('Copied .env template', 'Set your private keys on the server.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard unavailable', 'Unable to copy template.', 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Settings & Integrations
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Verify live connectivity to your Python FastAPI backend, Hindsight Cloud memory bank,
            and Groq inference engine. All API keys remain strictly on the server.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={loadingHealth}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
          {loadingHealth ? 'Checking...' : 'Verify Connection'}
        </button>
      </div>

      {healthError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
          <div className="text-sm">
            <div className="font-medium text-rose-200">Backend health check failed</div>
            <p className="text-rose-300/80 mt-0.5">{healthError}</p>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Live Integration Status</h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
            Server-side credentials only
          </span>
        </div>

        {loadingHealth && !health ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 bg-white/[0.04] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-white">Python FastAPI Backend</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Orchestrates memory retention, semantic recall, and AI synthesis
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0">
                {health?.status === 'ok' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Healthy</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span className="text-rose-300">Unavailable</span>
                  </>
                )}
              </div>
            </div>

            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Hindsight Cloud SDK (
                  <span className="font-mono text-xs text-indigo-300">HINDSIGHT_API_KEY</span>)
                </div>
                <div className="text-xs text-slate-400 mt-0.5 font-mono">
                  {health?.hindsight_base_url || 'https://api.hindsight.vectorize.io'} · Bank:{' '}
                  {health?.bank_id || 'meetmind-workspace'}
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0">
                {health?.hindsight_configured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Connected</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300">Missing Key</span>
                  </>
                )}
              </div>
            </div>

            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-white">
                  Groq API (<span className="font-mono text-xs text-indigo-300">GROQ_API_KEY</span>)
                </div>
                <div className="text-xs text-slate-400 mt-0.5 font-mono">
                  Model: {health?.groq_model || 'llama-3.3-70b-versatile'}
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0">
                {health?.groq_configured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Connected</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300">Missing Key</span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-white">
            Server Environment Configuration
          </h2>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy Template'}
          </button>
        </div>

        <pre className="p-4 rounded-xl bg-[#090B10] border border-white/[0.08] text-slate-200 font-mono text-xs overflow-x-auto leading-relaxed">
          {ENV_TEMPLATE}
        </pre>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1 text-sm text-slate-400">
          <div className="space-y-1.5">
            <h3 className="font-semibold text-white">01. Hindsight Cloud Setup</h3>
            <p className="leading-relaxed">
              Generate an API token in Hindsight Cloud and configure{' '}
              <span className="font-mono text-xs text-slate-200">HINDSIGHT_API_KEY</span> in
              backend secrets or <span className="font-mono text-xs text-slate-200">.env</span>.
              MeetMind persists notes via <span className="font-mono text-xs">aretain()</span> and
              retrieves context via <span className="font-mono text-xs">arecall()</span>.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-semibold text-white">02. Groq API Setup</h3>
            <p className="leading-relaxed">
              Create an API key in the Groq Console and set{' '}
              <span className="font-mono text-xs text-slate-200">GROQ_API_KEY</span>. Both
              Preparation Briefs and the AI Assistant run through{' '}
              <span className="font-mono text-xs text-slate-200">AsyncGroq</span> on FastAPI.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
