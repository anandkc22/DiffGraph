import { useState } from "react";
import { X } from "lucide-react";

interface PasteDiffModalProps {
  isOpen: boolean;
  isLoading: boolean;
  onClose: () => void;
  onSubmit: (rawDiff: string) => void;
}

export function PasteDiffModal({ isOpen, isLoading, onClose, onSubmit }: PasteDiffModalProps) {
  const [rawDiff, setRawDiff] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawDiff.trim()) return;
    onSubmit(rawDiff);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1020]/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-2xl rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Analyze Unified Diff
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Paste a git unified diff targeting the sample e-commerce repository.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            rows={12}
            value={rawDiff}
            onChange={(e) => setRawDiff(e.target.value)}
            placeholder={`diff --git a/backend/services/payment_service.py b/backend/services/payment_service.py\n...`}
            className="w-full rounded-xl bg-[#0B1020] border border-slate-700/80 p-3 font-mono text-xs text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#38BDF8]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3.5 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !rawDiff.trim()}
              className="rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B1020] hover:bg-[#7DD3FC] transition-colors disabled:opacity-50"
            >
              {isLoading ? "Analyzing..." : "Run Impact Analysis"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
