import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquarePlus, PanelLeftClose, PanelLeftOpen, Bot, LogOut,
  Send, Loader2, User, Trash2, Cpu, Hash, Wrench, Sparkles,
  Zap, Code, Terminal, FileText, Search, ChevronRight,
  Eye, Brain, FolderGit2,
  Flame, GitBranch, Rocket, RefreshCw, BookOpen
} from "lucide-react";
import { LiveActionsPanel } from "@/components/LiveActionsPanel";
import { MemoryGraph } from "@/components/MemoryGraph";
import { ProjectManager } from "@/components/ProjectManager";
import { ModelManager } from "@/components/ModelManager";

// ── Types ──────────────────────────────────────────────────
interface ChatMessage {
  id: number; role: string; content: string;
  model?: string; latencyMs?: number;
  toolCalls?: Array<{ name: string; output?: string; success: boolean; latencyMs?: number }>;
}

// ── Particle Canvas ────────────────────────────────────────
function ParticleCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d"); if (!ctx) return;
    let w = c.width = window.innerWidth, h = c.height = window.innerHeight;
    const P = Array.from({ length: 80 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
      s: Math.random() * 2 + 0.5, o: Math.random() * 0.6 + 0.1,
    }));
    let id: number;
    const loop = () => {
      ctx.clearRect(0, 0, w, h);
      P.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(6,182,212,${p.o})`; ctx.fill();
      });
      for (let i = 0; i < P.length; i++)
        for (let j = i + 1; j < P.length; j++) {
          const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < 180) { ctx.beginPath(); ctx.moveTo(P[i].x, P[i].y); ctx.lineTo(P[j].x, P[j].y);
            ctx.strokeStyle = `rgba(6,182,212,${0.06 * (1 - d / 180)})`; ctx.stroke(); }
        }
      id = requestAnimationFrame(loop);
    };
    loop();
    const onResize = () => { w = c.width = window.innerWidth; h = c.height = window.innerHeight; };
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", onResize); };
  }, []);
  return <canvas ref={ref} className="fixed inset-0 pointer-events-none" style={{ zIndex: 0 }} />;
}

// ── Message Bubble ─────────────────────────────────────────
function MsgBubble({ msg }: { msg: ChatMessage }) {
  const [exTool, setExTool] = useState<number | null>(null);
  const isU = msg.role === "user";
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`flex gap-3 ${isU ? "flex-row-reverse" : ""}`}>
      <motion.div whileHover={{ scale: 1.08 }} className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${
        isU ? "bg-gradient-to-br from-cyan-500 to-blue-600" : "bg-gradient-to-br from-violet-500 to-fuchsia-600"
      }`}>
        {isU ? <User className="w-4 h-4 text-white" /> : <Bot className="w-4 h-4 text-white" />}
      </motion.div>
      <div className={`flex-1 ${isU ? "text-right" : ""} max-w-[82%]`}>
        <div className={`inline-block rounded-2xl px-5 py-3.5 text-[13px] leading-relaxed shadow-lg ${
          isU ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white" : "bg-slate-800/70 backdrop-blur border border-slate-700/50 text-slate-200"
        }`}>
          <p className="whitespace-pre-wrap">{msg.content}</p>
          {msg.toolCalls && msg.toolCalls.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {msg.toolCalls.map((tc, i) => (
                <div key={i} className="rounded-lg overflow-hidden">
                  <button onClick={() => setExTool(exTool === i ? null : i)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-[10px] font-mono ${
                      tc.success ? "bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20" : "bg-red-500/10 text-red-400 hover:bg-red-500/20"
                    }`}>
                    <Wrench className="w-2.5 h-2.5" />
                    <span className="flex-1 text-left">{tc.name}</span>
                    {tc.success ? <Zap className="w-2.5 h-2.5" /> : <RefreshCw className="w-2.5 h-2.5" />}
                    <ChevronRight className={`w-2.5 h-2.5 transition-transform ${exTool === i ? "rotate-90" : ""}`} />
                  </button>
                  <AnimatePresence>
                    {exTool === i && tc.output && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        className="bg-slate-950/60 px-3 py-2 border-t border-slate-700/30">
                        <pre className="text-[10px] text-emerald-400/70 font-mono whitespace-pre-wrap overflow-x-auto">{tc.output}</pre>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          )}
        </div>
        {!isU && (msg.model || msg.latencyMs) && (
          <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-600">
            {msg.model && <span className="font-mono">{msg.model}</span>}
            {msg.latencyMs && <span className="flex items-center gap-0.5"><Zap className="w-2.5 h-2.5" />{msg.latencyMs}ms</span>}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN HOME PAGE
// ═══════════════════════════════════════════════════════════
export default function Home() {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeConv, setActiveConv] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [model] = useState("openai/gpt-4o-mini");
  const [tab, setTab] = useState<"chat" | "agents">("chat");
  const [panel, setPanel] = useState<"none" | "actions" | "memory" | "projects" | "models">("none");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const msgsEndRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();

  const { data: convs } = trpc.agent.conversations.useQuery(undefined, { enabled: isAuthenticated, staleTime: 30000 });
  const { data: agentsList } = trpc.agent.agents.useQuery(undefined, { enabled: isAuthenticated, staleTime: 30000 });
  const { data: conv } = trpc.agent.conversationById.useQuery({ id: activeConv! }, { enabled: !!activeConv, staleTime: 10000 });

  const createConv = trpc.agent.createConversation.useMutation({
    onSuccess: (d) => { utils.agent.conversations.invalidate(); setActiveConv(d.id); setMsgs([]); },
  });
  const delConv = trpc.agent.deleteConversation.useMutation({
    onSuccess: () => { utils.agent.conversations.invalidate(); setActiveConv(null); setMsgs([]); },
  });
  const chatMut = trpc.agent.chat.useMutation({
    onMutate: () => setSending(true), onSettled: () => setSending(false),
    onSuccess: (d) => {
      setMsgs(p => [...p, { id: Date.now(), role: "assistant", content: d.content, model: d.model, latencyMs: d.latencyMs, toolCalls: d.toolCalls } as ChatMessage]);
      utils.agent.conversationById.invalidate({ id: activeConv! });
      utils.agent.liveActions.invalidate();
    },
  });

  useEffect(() => {
    if (textareaRef.current) { textareaRef.current.style.height = "auto"; textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px"; }
  }, [message]);

  useEffect(() => {
    if (conv?.messages) setMsgs(conv.messages.map(m => ({ id: m.id, role: m.role, content: m.content, model: m.model || undefined, latencyMs: m.latencyMs || undefined })));
  }, [conv]);

  useEffect(() => { msgsEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const send = useCallback(() => {
    if (!message.trim() || sending) return;
    const m = message.trim();
    if (!activeConv) {
      createConv.mutate({ title: m.substring(0, 50) }, {
        onSuccess: (d) => { setMsgs([{ id: Date.now(), role: "user", content: m }]); setMessage(""); setTimeout(() => chatMut.mutate({ conversationId: d.id, message: m, model }), 100); },
      });
    } else {
      setMsgs(p => [...p, { id: Date.now(), role: "user", content: m }]);
      chatMut.mutate({ conversationId: activeConv, message: m, model }); setMessage("");
    }
  }, [message, sending, activeConv, model]);

  const onKeyDown = (e: React.KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };

  if (authLoading) return <div className="h-screen flex items-center justify-center bg-slate-950"><motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Loader2 className="w-10 h-10 text-cyan-500" /></motion.div></div>;

  // ══ LANDING PAGE ═══════════════════════════════════════
  if (!isAuthenticated) {
    return (
      <div className="relative h-screen overflow-hidden bg-slate-950">
        <ParticleCanvas />
        <div className="relative z-10 h-full flex flex-col items-center justify-center px-4">
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1 }} className="text-center space-y-8 max-w-2xl">
            <motion.div animate={{ scale: [1, 1.05, 1] }} transition={{ duration: 4, repeat: Infinity }}
              className="w-24 h-24 mx-auto rounded-3xl bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-600 flex items-center justify-center shadow-2xl shadow-cyan-500/30">
              <Bot className="w-12 h-12 text-white" />
            </motion.div>
            <div>
              <h1 className="text-6xl font-black text-white mb-4 tracking-tight">Nexus <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400">AI</span></h1>
              <p className="text-lg text-slate-400 leading-relaxed">Enterprise autonomous AI agent with hierarchical memory, multi-agent orchestration, self-learning, and real-time visual actions.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {[{ i: Search, l: "Web Search", c: "from-cyan-500 to-blue-500" }, { i: Code, l: "Code Runner", c: "from-violet-500 to-purple-500" },
                { i: FileText, l: "File Ops", c: "from-emerald-500 to-green-500" }, { i: Terminal, l: "Shell", c: "from-amber-500 to-orange-500" },
                { i: Brain, l: "Hierarchical Memory", c: "from-pink-500 to-rose-500" }, { i: Rocket, l: "Multi-Agent", c: "from-indigo-500 to-blue-500" }].map((f, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.08 }}
                  className="flex items-center gap-2 px-4 py-2.5 bg-slate-800/40 border border-slate-700/40 rounded-xl backdrop-blur">
                  <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${f.c} flex items-center justify-center`}><f.i className="w-3.5 h-3.5 text-white" /></div>
                  <span className="text-[11px] text-slate-400">{f.l}</span>
                </motion.div>
              ))}
            </div>
            <motion.a href="/login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-3 px-10 py-4 bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 hover:from-cyan-400 hover:via-blue-400 hover:to-violet-400 text-white rounded-2xl font-bold text-lg shadow-2xl shadow-blue-500/25 transition-all">
              <Sparkles className="w-5 h-5" /> Launch Nexus AI
            </motion.a>
          </motion.div>
        </div>
      </div>
    );
  }

  // ══ MAIN APP ════════════════════════════════════════════
  return (
    <div className="h-screen flex bg-slate-950 text-slate-200 overflow-hidden">
      <ParticleCanvas />

      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }} animate={{ width: 280, opacity: 1 }} exit={{ width: 0, opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="bg-slate-900/80 backdrop-blur-xl border-r border-slate-800/60 flex flex-col overflow-hidden shrink-0 relative z-10"
          >
            <div className="p-3.5 border-b border-slate-800/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center"><Bot className="w-4 h-4 text-white" /></div>
              <div><h1 className="font-bold text-white text-sm">Nexus AI</h1><p className="text-[9px] text-slate-500">Enterprise v3.0</p></div>
            </div>

            <div className="p-2.5">
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                onClick={() => { setActiveConv(null); setMsgs([]); setTab("chat"); }}
                className="w-full flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-600/15 to-blue-600/15 hover:from-cyan-600/25 hover:to-blue-600/25 text-cyan-400 border border-cyan-600/15 rounded-xl text-xs font-medium transition-all">
                <Flame className="w-3.5 h-3.5" /> New Chat
              </motion.button>
            </div>

            {/* Tabs */}
            <div className="px-2.5 mb-1.5 flex gap-1">
              {(["chat", "agents"] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} className={`flex-1 px-3 py-1.5 rounded-lg text-[11px] font-medium capitalize transition-all ${tab === t ? "bg-slate-800 text-white" : "text-slate-500 hover:text-slate-300"}`}>{t}</button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 space-y-0.5">
              {tab === "chat" ? (
                <>
                  <p className="text-[9px] uppercase tracking-wider text-slate-600 font-semibold px-2.5 py-2">Conversations</p>
                  {convs?.filter(c => c.status === "active").map(c => (
                    <motion.div key={c.id} whileHover={{ x: 4 }} onClick={() => setActiveConv(c.id)}
                      className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer text-xs transition-all ${activeConv === c.id ? "bg-cyan-500/8 text-cyan-400 border border-cyan-500/15" : "text-slate-400 hover:bg-slate-800/40"}`}>
                      <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
                      <span className="flex-1 truncate">{c.title}</span>
                      <button onClick={e => { e.stopPropagation(); delConv.mutate({ id: c.id }); }} className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-red-400 p-0.5"><Trash2 className="w-3 h-3" /></button>
                    </motion.div>
                  )) || <p className="text-[11px] text-slate-600 px-3 py-3 text-center">No conversations</p>}
                </>
              ) : (
                <>
                  <p className="text-[9px] uppercase tracking-wider text-slate-600 font-semibold px-2.5 py-2">Active Agents</p>
                  {agentsList?.map(a => (
                    <div key={a.id} className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-400 hover:bg-slate-800/40 transition-all">
                      <div className={`w-2 h-2 rounded-full ${a.status === "working" ? "bg-amber-400 animate-pulse" : a.status === "active" ? "bg-emerald-400" : "bg-slate-600"}`} />
                      <span className="flex-1 truncate">{a.name}</span>
                      <span className="text-[9px] text-slate-600 uppercase">{a.role}</span>
                    </div>
                  )) || <p className="text-[11px] text-slate-600 px-3 py-3 text-center">No agents</p>}
                </>
              )}
            </div>

            {/* Bottom Nav */}
            <div className="p-2 border-t border-slate-800/60 space-y-0.5">
              {[{ k: "actions" as const, i: Eye, l: "Live Actions" }, { k: "memory" as const, i: Brain, l: "Memory Graph" },
                { k: "projects" as const, i: FolderGit2, l: "Projects" }, { k: "models" as const, i: Cpu, l: "Models" }].map(item => (
                <button key={item.k} onClick={() => setPanel(p => p === item.k ? "none" : item.k)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all ${panel === item.k ? "bg-cyan-500/8 text-cyan-400" : "text-slate-500 hover:text-slate-300 hover:bg-slate-800/30"}`}>
                  <item.i className="w-3.5 h-3.5" />{item.l}
                </button>
              ))}
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-800/40 mt-1">
                {user?.avatar ? <img src={user.avatar} alt="" className="w-7 h-7 rounded-full" /> : <div className="w-7 h-7 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center"><User className="w-3.5 h-3.5 text-white" /></div>}
                <div className="flex-1 min-w-0"><p className="text-[11px] font-medium text-slate-200 truncate">{user?.name || "User"}</p><p className="text-[9px] text-slate-600">Enterprise</p></div>
                <button onClick={logout} className="p-1 text-slate-600 hover:text-red-400"><LogOut className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Header */}
        <header className="h-12 border-b border-slate-800/50 bg-slate-900/40 backdrop-blur-md flex items-center justify-between px-4 shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 hover:bg-slate-800/50 rounded-lg transition-all">
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4 text-slate-500" /> : <PanelLeftOpen className="w-4 h-4 text-slate-500" />}
            </button>
            {conv && <div><h2 className="text-sm font-medium text-white">{conv.title}</h2><div className="flex items-center gap-2 text-[9px] text-slate-500"><Hash className="w-2.5 h-2.5" />{msgs.length} <Cpu className="w-2.5 h-2.5 ml-1" />{model}</div></div>}
          </div>
          <div className="flex items-center gap-2">
            <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 2, repeat: Infinity }} className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span className="text-[9px] text-emerald-400 font-medium">ONLINE</span>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
          {msgs.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex items-center justify-center min-h-[400px]">
              <div className="text-center space-y-6 max-w-lg">
                <motion.div animate={{ y: [0, -12, 0] }} transition={{ duration: 5, repeat: Infinity }}
                  className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-500 flex items-center justify-center shadow-2xl shadow-blue-500/20">
                  <Bot className="w-8 h-8 text-white" />
                </motion.div>
                <div>
                  <h2 className="text-2xl font-bold text-white">Nexus <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-violet-400">AI</span></h2>
                  <p className="text-[13px] text-slate-500 mt-2">Hierarchical memory · Multi-agent · Self-learning · Real-time visual actions</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[{ i: Search, t: "Search the web for information", c: "from-cyan-500 to-blue-500" }, { i: Code, t: "Write and execute code", c: "from-violet-500 to-purple-500" },
                    { i: FileText, t: "Read and write files", c: "from-emerald-500 to-green-500" }, { i: Terminal, t: "Run shell commands", c: "from-amber-500 to-orange-500" },
                    { i: GitBranch, t: "Git commit and push", c: "from-pink-500 to-rose-500" }, { i: BookOpen, t: "Learn from conversations", c: "from-indigo-500 to-blue-500" }].map((s, i) => (
                    <motion.button key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i }}
                      whileHover={{ scale: 1.02, y: -2 }} onClick={() => setMessage(s.t)}
                      className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-800/30 border border-slate-800 hover:border-slate-700 transition-all text-left group">
                      <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${s.c} flex items-center justify-center shrink-0`}><s.i className="w-4 h-4 text-white" /></div>
                      <span className="text-[11px] text-slate-400 group-hover:text-slate-300">{s.t}</span>
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          <AnimatePresence>{msgs.map(m => <MsgBubble key={m.id} msg={m} />)}</AnimatePresence>

          {sending && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center"><Bot className="w-4 h-4 text-white" /></div>
              <div className="flex items-center gap-2 text-[13px] text-slate-500">
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Loader2 className="w-4 h-4" /></motion.div>
                <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.5, repeat: Infinity }}>Processing...</motion.span>
              </div>
            </motion.div>
          )}
          <div ref={msgsEndRef} />
        </div>

        {/* Input */}
        <div className="shrink-0 p-3 bg-slate-900/40 backdrop-blur-md border-t border-slate-800/50">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 bg-slate-800/50 border border-slate-700/40 rounded-2xl p-2 backdrop-blur shadow-xl">
              <textarea ref={textareaRef} value={message} onChange={e => setMessage(e.target.value)} onKeyDown={onKeyDown}
                placeholder="Ask Nexus AI anything..." rows={1}
                className="flex-1 bg-transparent text-slate-200 placeholder:text-slate-600 px-4 py-2.5 text-[13px] resize-none focus:outline-none max-h-[200px]"
                disabled={sending} />
              <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={send}
                disabled={!message.trim() || sending}
                className="p-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-30 text-white rounded-xl transition-all shrink-0 shadow-lg shadow-cyan-500/20">
                {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </motion.button>
            </div>
            <p className="text-[9px] text-slate-700 text-center mt-1.5">Nexus AI v3.0 Enterprise · Multi-Agent · Hierarchical Memory · Self-Learning</p>
          </div>
        </div>
      </main>

      {/* Overlays */}
      <AnimatePresence>
        {panel === "actions" && <LiveActionsPanel onClose={() => setPanel("none")} />}
        {panel === "memory" && <MemoryGraph onClose={() => setPanel("none")} />}
        {panel === "projects" && <ProjectManager onClose={() => setPanel("none")} />}
        {panel === "models" && <ModelManager onClose={() => setPanel("none")} />}
      </AnimatePresence>
    </div>
  );
}
