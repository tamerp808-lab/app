import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Cpu, Plus, Key, Globe, Trash2, ExternalLink
} from "lucide-react";
import { trpc } from "@/providers/trpc";

export function ModelManager({ onClose }: { onClose: () => void }) {
  const { data: models } = trpc.agent.customModels.useQuery();
  const utils = trpc.useUtils();
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: "", provider: "", apiUrl: "", apiKey: "", modelId: "" });

  const addModel = trpc.agent.addCustomModel.useMutation({
    onSuccess: () => { utils.agent.customModels.invalidate(); setShowNew(false); setForm({ name: "", provider: "", apiUrl: "", apiKey: "", modelId: "" }); },
  });
  const deleteModel = trpc.agent.deleteCustomModel.useMutation({
    onSuccess: () => utils.agent.customModels.invalidate(),
  });

  return (
    <motion.div
      initial={{ opacity: 0, x: 400 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 400 }}
      transition={{ type: "spring", damping: 25 }}
      className="fixed right-0 top-0 bottom-0 w-[440px] bg-slate-900/95 backdrop-blur-xl border-l border-slate-800 z-50 flex flex-col"
    >
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg font-bold text-white">Models</h2>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowNew(!showNew)} className="p-2 bg-amber-600/20 text-amber-400 rounded-lg hover:bg-amber-600/30">
            <Plus className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg"><X className="w-4 h-4 text-slate-500" /></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <AnimatePresence>
          {showNew && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-2">
                <input placeholder="Model Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
                <input placeholder="Provider (e.g., OpenAI, Anthropic)" value={form.provider} onChange={e => setForm({ ...form, provider: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
                <input placeholder="API URL" value={form.apiUrl} onChange={e => setForm({ ...form, apiUrl: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
                <input placeholder="Model ID (e.g., gpt-4o)" value={form.modelId} onChange={e => setForm({ ...form, modelId: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
                <input type="password" placeholder="API Key" value={form.apiKey} onChange={e => setForm({ ...form, apiKey: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none" />
                <button
                  onClick={() => form.name && form.apiUrl && form.apiKey && form.modelId && addModel.mutate(form)}
                  disabled={addModel.isPending}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-all"
                >
                  {addModel.isPending ? "Adding..." : "Add Model"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {models?.map((m) => (
          <div key={m.id} className="rounded-xl bg-slate-800/40 border border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-medium text-white">{m.name}</span>
                {m.isDefault === "true" && <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">Default</span>}
              </div>
              <button onClick={() => deleteModel.mutate({ id: m.id })} className="p-1 text-slate-600 hover:text-red-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1 text-[11px] text-slate-500">
              <div className="flex items-center gap-2"><Globe className="w-3 h-3" />{m.provider}</div>
              <div className="flex items-center gap-2"><ExternalLink className="w-3 h-3" />{m.apiUrl}</div>
              <div className="flex items-center gap-2"><Key className="w-3 h-3" />{m.modelId}</div>
            </div>
          </div>
        ))}

        {(!models || models.length === 0) && (
          <div className="text-center py-12">
            <Cpu className="w-8 h-8 text-slate-700 mx-auto mb-2" />
            <p className="text-xs text-slate-600">No custom models. Add your own LLM API.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
