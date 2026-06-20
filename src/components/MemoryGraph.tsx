import { motion } from "framer-motion";
import { X, Brain, Lightbulb, Wrench, BookOpen } from "lucide-react";
import { trpc } from "@/providers/trpc";

const levelConfig = {
  episodic: { label: "Episodic", color: "text-blue-400", bg: "bg-blue-500/10", icon: BookOpen },
  semantic: { label: "Semantic", color: "text-emerald-400", bg: "bg-emerald-500/10", icon: Brain },
  procedural: { label: "Procedural", color: "text-amber-400", bg: "bg-amber-500/10", icon: Wrench },
  conceptual: { label: "Conceptual", color: "text-violet-400", bg: "bg-violet-500/10", icon: Lightbulb },
};

export function MemoryGraph({ onClose }: { onClose: () => void }) {
  const { data: memories } = trpc.agent.memories.useQuery();
  const { data: stats } = trpc.agent.memoryStats.useQuery();

  return (
    <motion.div
      initial={{ opacity: 0, x: 400 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 400 }}
      transition={{ type: "spring", damping: 25 }}
      className="fixed right-0 top-0 bottom-0 w-[440px] bg-slate-900/95 backdrop-blur-xl border-l border-slate-800 z-50 flex flex-col"
    >
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-violet-400" />
          <h2 className="text-lg font-bold text-white">Memory Graph</h2>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg"><X className="w-4 h-4 text-slate-500" /></button>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(stats.byLevel).map(([level, count]) => {
              const cfg = levelConfig[level as keyof typeof levelConfig];
              return (
                <div key={level} className={`rounded-xl p-3 ${cfg.bg} border border-slate-800`}>
                  <cfg.icon className={`w-4 h-4 ${cfg.color} mb-1`} />
                  <p className="text-lg font-bold text-white">{count}</p>
                  <p className="text-[10px] text-slate-500">{cfg.label}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Pyramid Visualization */}
        <div className="flex flex-col items-center gap-1 py-4">
          {(["conceptual", "procedural", "semantic", "episodic"] as const).map((level, i) => {
            const cfg = levelConfig[level];
            const width = 100 - i * 20;
            return (
              <motion.div
                key={level}
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: `${width}%`, opacity: 1 }}
                transition={{ delay: i * 0.1, duration: 0.5 }}
                className={`${cfg.bg} border border-slate-700/50 rounded-lg p-2.5 flex items-center gap-2`}
              >
                <cfg.icon className={`w-3.5 h-3.5 ${cfg.color} shrink-0`} />
                <span className={`text-[11px] font-medium ${cfg.color}`}>{cfg.label}</span>
                <span className="text-[10px] text-slate-600 ml-auto">
                  {stats?.byLevel[level] || 0}
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Memory Nodes */}
        <div className="space-y-2">
          {memories?.map((mem) => {
            const cfg = levelConfig[mem.level as keyof typeof levelConfig];
            return (
              <div key={mem.id} className="rounded-lg bg-slate-800/40 border border-slate-800 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <cfg.icon className={`w-3 h-3 ${cfg.color}`} />
                  <span className={`text-[10px] font-medium ${cfg.color}`}>{cfg.label}</span>
                  <span className="text-[10px] text-slate-600 ml-auto">#{mem.accessCount} accesses</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{mem.content.substring(0, 150)}</p>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
