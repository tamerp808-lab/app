/**
 * Live Actions Panel — Visual real-time action display
 * Shows exactly what the agent is doing: drawing plans, editing files, searching, etc.
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, FilePlus, FileEdit, FileX, Search, Terminal,
  Code, GitCommit, GitBranch, Play, RotateCcw, Eye,
  CheckCircle2, XCircle, Clock, Loader2, FolderTree
} from "lucide-react";
import { trpc } from "@/providers/trpc";

const actionIcons: Record<string, typeof FilePlus> = {
  plan_draw: FolderTree, file_create: FilePlus, file_edit: FileEdit,
  file_delete: FileX, code_write: Code, search_web: Search,
  search_files: Search, shell_exec: Terminal, git_commit: GitCommit,
  git_push: GitBranch, test_run: Play, build: Play,
};

const actionColors: Record<string, string> = {
  plan_draw: "text-blue-400 bg-blue-500/10",
  file_create: "text-emerald-400 bg-emerald-500/10",
  file_edit: "text-amber-400 bg-amber-500/10",
  file_delete: "text-red-400 bg-red-500/10",
  code_write: "text-violet-400 bg-violet-500/10",
  search_web: "text-cyan-400 bg-cyan-500/10",
  search_files: "text-cyan-400 bg-cyan-500/10",
  shell_exec: "text-orange-400 bg-orange-500/10",
  git_commit: "text-purple-400 bg-purple-500/10",
  git_push: "text-pink-400 bg-pink-500/10",
  test_run: "text-green-400 bg-green-500/10",
  build: "text-yellow-400 bg-yellow-500/10",
};

const statusIcons = {
  pending: Clock, running: Loader2, completed: CheckCircle2,
  failed: XCircle, rolled_back: RotateCcw,
};

export function LiveActionsPanel({ onClose }: { onClose: () => void }) {
  const { data: actions } = trpc.agent.liveActions.useQuery();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <motion.div
      initial={{ opacity: 0, x: 400 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 400 }}
      transition={{ type: "spring", damping: 25 }}
      className="fixed right-0 top-0 bottom-0 w-[480px] bg-slate-900/95 backdrop-blur-xl border-l border-slate-800 z-50 flex flex-col"
    >
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Eye className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg font-bold text-white">Live Actions</h2>
          <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 text-[10px] font-medium">
            {actions?.length || 0}
          </span>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg"><X className="w-4 h-4 text-slate-500" /></button>
      </div>

      {/* Actions */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <AnimatePresence>
          {actions?.map((action) => {
            const Icon = actionIcons[action.type] || Terminal;
            const colorClass = actionColors[action.type] || "text-slate-400 bg-slate-500/10";
            const StatusIcon = statusIcons[action.status as keyof typeof statusIcons] || Clock;
            const isExpanded = expandedId === action.id;

            return (
              <motion.div
                key={action.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-slate-800 overflow-hidden"
              >
                <button
                  onClick={() => setExpandedId(isExpanded ? null : action.id)}
                  className="w-full flex items-center gap-3 p-3 hover:bg-slate-800/50 transition-all text-left"
                >
                  <div className={`w-9 h-9 rounded-lg ${colorClass} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">{action.title}</p>
                    <p className="text-[10px] text-slate-500">{action.type}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusIcon className={`w-4 h-4 ${
                      action.status === "running" ? "text-amber-400 animate-spin" :
                      action.status === "completed" ? "text-emerald-400" :
                      action.status === "failed" ? "text-red-400" : "text-slate-600"
                    }`} />
                  </div>
                </button>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-800"
                    >
                      {action.description && (
                        <div className="p-3 text-[11px] text-slate-400 font-mono whitespace-pre-wrap">
                          {action.description}
                        </div>
                      )}
                      {action.visualData && (() => {
                        const vd = action.visualData as Record<string, string | number | string[] | { added: number; removed: number }>;
                        return (
                          <div className="p-3 space-y-2">
                            {vd.code && typeof vd.code === "string" && (
                              <div className="bg-slate-950 rounded-lg p-3 border border-slate-800">
                                <p className="text-[10px] text-slate-600 mb-1 font-mono">CODE</p>
                                <pre className="text-[10px] text-emerald-400 font-mono overflow-x-auto">{vd.code}</pre>
                              </div>
                            )}
                            {vd.diff && typeof vd.diff === "object" && (() => {
                              const d = vd.diff as { added: number; removed: number };
                              return (
                                <div className="flex gap-2">
                                  <span className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">+{d.added}</span>
                                  <span className="px-2 py-1 rounded bg-red-500/10 text-red-400 text-[10px]">-{d.removed}</span>
                                </div>
                              );
                            })()}
                            {vd.fileTree && Array.isArray(vd.fileTree) && (
                              <div className="bg-slate-950 rounded-lg p-3 border border-slate-800">
                                <p className="text-[10px] text-slate-600 mb-1 font-mono">FILES</p>
                                {vd.fileTree.map((f, i) => (
                                  <p key={i} className="text-[10px] text-slate-400 font-mono">{f}</p>
                                ))}
                              </div>
                            )}
                            {vd.diagram && typeof vd.diagram === "string" && (
                              <div className="bg-slate-950 rounded-lg p-3 border border-slate-800">
                                <p className="text-[10px] text-slate-600 mb-1 font-mono">DIAGRAM</p>
                                <pre className="text-[10px] text-cyan-400 font-mono overflow-x-auto">{vd.diagram}</pre>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {(!actions || actions.length === 0) && (
          <div className="text-center py-12">
            <Eye className="w-8 h-8 text-slate-700 mx-auto mb-2" />
            <p className="text-xs text-slate-600">No actions yet. Start a conversation to see live actions.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
