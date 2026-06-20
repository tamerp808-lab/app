import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, FolderGit2, Github, Gitlab, Plus, Play,
  Pause, CheckCircle2, FolderOpen
} from "lucide-react";
import { trpc } from "@/providers/trpc";

export function ProjectManager({ onClose }: { onClose: () => void }) {
  const { data: projects } = trpc.agent.projects.useQuery();
  const utils = trpc.useUtils();
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("software");

  const createProject = trpc.agent.createProject.useMutation({
    onSuccess: () => { utils.agent.projects.invalidate(); setShowNew(false); setName(""); },
  });

  const statusConfig: Record<string, { color: string; icon: typeof Play }> = {
    planning: { color: "text-slate-400", icon: FolderOpen },
    in_progress: { color: "text-cyan-400", icon: Play },
    paused: { color: "text-amber-400", icon: Pause },
    completed: { color: "text-emerald-400", icon: CheckCircle2 },
    archived: { color: "text-slate-600", icon: FolderGit2 },
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 400 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 400 }}
      transition={{ type: "spring", damping: 25 }}
      className="fixed right-0 top-0 bottom-0 w-[480px] bg-slate-900/95 backdrop-blur-xl border-l border-slate-800 z-50 flex flex-col"
    >
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderGit2 className="w-5 h-5 text-emerald-400" />
          <h2 className="text-lg font-bold text-white">Projects</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowNew(!showNew)}
            className="p-2 bg-emerald-600/20 text-emerald-400 rounded-lg hover:bg-emerald-600/30 transition-all"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg"><X className="w-4 h-4 text-slate-500" /></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* New Project Form */}
        <AnimatePresence>
          {showNew && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3">
                <input
                  value={name} onChange={e => setName(e.target.value)}
                  placeholder="Project name..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <select
                  value={type} onChange={e => setType(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
                >
                  {["software", "webapp", "game", "cli", "library", "other"].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <button
                  onClick={() => name.trim() && createProject.mutate({ name, type: type as "software" | "webapp" | "game" | "cli" | "library" | "other" })}
                  disabled={!name.trim() || createProject.isPending}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-all"
                >
                  {createProject.isPending ? "Creating..." : "Create Project"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Projects List */}
        {projects?.map((project) => {
          const cfg = statusConfig[project.status] || statusConfig.planning;
          const allMeta = project.metadata as Record<string, unknown> | null;
          const checkpoints: Array<{ description: string; timestamp: number }> =
            allMeta && Array.isArray(allMeta.checkpoints)
              ? (allMeta.checkpoints as Array<{ description: string; timestamp: number }>)
              : [];

          return (
            <motion.div
              key={project.id}
              whileHover={{ scale: 1.01 }}
              className="rounded-xl bg-slate-800/40 border border-slate-800 p-4 space-y-2"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg bg-slate-700/50 flex items-center justify-center`}>
                  <cfg.icon className={`w-5 h-5 ${cfg.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-medium text-white truncate">{project.name}</h3>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span className={`${cfg.color}`}>{project.status}</span>
                    <span>|</span>
                    <span>{project.type}</span>
                    {project.gitProvider !== "none" && (
                      <>
                        <span>|</span>
                        {project.gitProvider === "github" ? <Github className="w-3 h-3" /> : <Gitlab className="w-3 h-3" />}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {project.description && (
                <p className="text-[11px] text-slate-500">{project.description}</p>
              )}

              {checkpoints.length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[10px] text-slate-600 font-medium">Checkpoints ({checkpoints.length})</p>
                </div>
              )}

              {/* Tech Stack */}
              {(() => {
                const ts = allMeta?.techStack;
                return ts && Array.isArray(ts) ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(ts as string[]).map((tech, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-slate-700/50 text-[10px] text-slate-400">{tech}</span>
                    ))}
                  </div>
                ) : null;
              })()}
            </motion.div>
          );
        })}

        {(!projects || projects.length === 0) && (
          <div className="text-center py-12">
            <FolderGit2 className="w-8 h-8 text-slate-700 mx-auto mb-2" />
            <p className="text-xs text-slate-600">No projects yet. Create one to get started.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
