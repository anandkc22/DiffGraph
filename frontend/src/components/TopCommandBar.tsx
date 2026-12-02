import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FileCode2, GitPullRequest, Loader2 } from "lucide-react";
import type { SamplePRInfo } from "../services/api";

interface TopCommandBarProps {
  samples?: SamplePRInfo[];
  activeSampleId?: string | null;
  isLoading?: boolean;
  onSelectSample?: (sampleId: string) => void;
  onOpenDiffModal?: () => void;
  onAnalyzeGithub?: (repoUrl: string, prNumber: number) => void;
}

export function TopCommandBar({
  samples = [],
  activeSampleId = null,
  isLoading = false,
  onSelectSample,
  onOpenDiffModal,
  onAnalyzeGithub,
}: TopCommandBarProps) {
  const location = useLocation();
  const isAnalyzer = location.pathname === "/analyzer";

  const [repoUrl, setRepoUrl] = useState("");
  const [prNumber, setPrNumber] = useState("");

  const handleGithubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPr = Number.parseInt(prNumber, 10);
    if (!repoUrl.trim() || Number.isNaN(parsedPr) || parsedPr < 1) return;
    onAnalyzeGithub?.(repoUrl.trim(), parsedPr);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-30 border-b border-slate-800/70 bg-[#0B1020]/80 backdrop-blur-md px-4 sm:px-8 py-3">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="text-[#38BDF8] transition-transform duration-200 group-hover:scale-105"
            aria-hidden="true"
          >
            <circle cx="5" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.75" />
            <circle cx="19" cy="6" r="2.5" stroke="currentColor" strokeWidth="1.75" />
            <circle cx="19" cy="18" r="2.5" stroke="currentColor" strokeWidth="1.75" />
            <path
              d="M7.5 11L16.5 7M7.5 13L16.5 17"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display text-base font-semibold tracking-tight text-[#F1F5F9]">
            DiffGraph
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          {[
            { to: "/", label: "Overview" },
            { to: "/analyzer", label: "Analyzer" },
            { to: "/evals", label: "Benchmarks" },
          ].map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30"
                    : "text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {isAnalyzer && (
        <div className="flex flex-wrap items-center gap-2.5">
          {samples.length > 0 && onSelectSample && (
            <select
              aria-label="Select a sample PR"
              value={activeSampleId ?? ""}
              disabled={isLoading}
              onChange={(e) => {
                if (e.target.value) onSelectSample(e.target.value);
              }}
              className="rounded-lg bg-[#0B1020]/90 border border-slate-700/80 px-3 py-1.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
            >
              <option value="" disabled>
                Select Sample PR...
              </option>
              {samples.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          {onOpenDiffModal && (
            <button
              type="button"
              onClick={onOpenDiffModal}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#11182C] border border-slate-700/80 px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#38BDF8]/60 hover:text-[#38BDF8] transition-colors disabled:opacity-50"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Paste Diff
            </button>
          )}

          {onAnalyzeGithub && (
            <form onSubmit={handleGithubSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="owner/repo or GitHub URL"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                disabled={isLoading}
                className="w-44 rounded-lg bg-[#0B1020]/90 border border-slate-700/80 px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#38BDF8]"
              />
              <input
                type="number"
                min={1}
                placeholder="PR #"
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                disabled={isLoading}
                className="w-16 rounded-lg bg-[#0B1020]/90 border border-slate-700/80 px-2 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] tabular-nums focus:outline-none focus:border-[#38BDF8]"
              />
              <button
                type="submit"
                disabled={isLoading || !repoUrl.trim() || !prNumber}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-[#0B1020] hover:bg-[#7DD3FC] transition-colors disabled:opacity-45"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitPullRequest className="h-3.5 w-3.5" />
                )}
                Analyze PR
              </button>
            </form>
          )}
        </div>
      )}
      </div>
    </header>
  );
}
