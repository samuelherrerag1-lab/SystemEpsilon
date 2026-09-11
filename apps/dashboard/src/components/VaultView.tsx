import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share2, RefreshCw, X, Search, Clock, Network, Download } from 'lucide-react';
import type { VaultGraph, VaultNode } from '@epsilon/contracts';
import { api } from '../lib/api.js';

interface Props {
  projectId?: string;
}

interface SimNode extends VaultNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
}

const TYPE_COLOR: Record<string, string> = {
  project: '#6366f1',
  session: '#64748b',
  spec: '#a855f7',
  plan: '#8b5cf6',
  step: '#22d3ee',
  run: '#10b981',
  gate: '#f59e0b',
  qa: '#f472b6',
  file: '#38bdf8',
  decision: '#a3e635',
  episode: '#94a3b8',
  code: '#c084fc',
};

const FILTERS = ['all', 'project', 'session', 'episode', 'spec', 'plan', 'step', 'run', 'gate', 'qa', 'file', 'code'] as const;
type Filter = (typeof FILTERS)[number];

type Insights = 'none' | 'timeline' | 'communities';

export function VaultView({ projectId }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<VaultGraph['edges']>([]);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{ id: string | null; dx: number; dy: number }>({ id: null, dx: 0, dy: 0 });

  const [graph, setGraph] = useState<VaultGraph | null>(null);
  const [selected, setSelected] = useState<VaultNode | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'text' | 'semantic'>('text');
  const [includeCode, setIncludeCode] = useState(false);
  const [embedSource, setEmbedSource] = useState('');
  const [results, setResults] = useState<Array<{ node: VaultNode; score: number }>>([]);
  const [insights, setInsights] = useState<Insights>('none');
  const [timeline, setTimeline] = useState<Array<{ id: string; at: string; type: string; label: string }>>([]);
  const [communities, setCommunities] = useState<Array<{ id: string; label: string; size: number }>>([]);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const g = await api.getVault(projectId, includeCode);
      const degree = new Map<string, number>();
      for (const e of g.edges) {
        degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
        degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
      }
      const cx = 400;
      const cy = 300;
      nodesRef.current = g.nodes.map((n, i) => ({
        ...n,
        x: cx + Math.cos((i / Math.max(1, g.nodes.length)) * Math.PI * 2) * (120 + Math.random() * 180),
        y: cy + Math.sin((i / Math.max(1, g.nodes.length)) * Math.PI * 2) * (120 + Math.random() * 180),
        vx: 0,
        vy: 0,
        degree: degree.get(n.id) ?? 0,
      }));
      edgesRef.current = g.edges;
      setGraph(g);
    } catch {
      setGraph({ nodes: [], edges: [], generatedAt: '' });
    } finally {
      setBusy(false);
    }
  }, [projectId, includeCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const runSearch = useCallback(async () => {
    if (query.trim().length === 0) {
      setResults([]);
      return;
    }
    try {
      if (mode === 'semantic') {
        const res = await api.semanticVault(query.trim(), projectId);
        setEmbedSource(res.source);
        setResults(res.results.filter((r) => r.score > 0.05));
      } else {
        setEmbedSource('');
        setResults(await api.searchVault(query.trim(), projectId));
      }
    } catch {
      setResults([]);
    }
  }, [query, projectId, mode]);
  useEffect(() => {
    const t = setTimeout(() => void runSearch(), 250);
    return () => clearTimeout(t);
  }, [runSearch]);

  const openInsights = (kind: Insights) => {
    setInsights((prev) => (prev === kind ? 'none' : kind));
    if (kind === 'timeline') void api.vaultTimeline(projectId).then(setTimeline).catch(() => setTimeline([]));
    if (kind === 'communities') void api.vaultCommunities(projectId).then(setCommunities).catch(() => setCommunities([]));
  };

  const neighbors = useMemo(() => {
    if (!selected || !graph) return [];
    return graph.edges.filter((e) => e.from === selected.id || e.to === selected.id).map((e) => (e.from === selected.id ? e.to : e.from));
  }, [selected, graph]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const visible = (n: SimNode): boolean => filter === 'all' || n.type === filter;

    const tick = (): void => {
      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const a = nodes[i]!;
          const b = nodes[j]!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy + 0.01;
          const f = 2600 / d2;
          const d = Math.sqrt(d2);
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
      const byId = new Map(nodes.map((n) => [n.id, n]));
      for (const e of edges) {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
        const f = (d - 110) * 0.012;
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
      for (const n of nodes) {
        n.vx += (w / 2 - n.x) * 0.0015;
        n.vy += (h / 2 - n.y) * 0.0015;
        if (dragRef.current.id !== n.id) {
          n.x += n.vx;
          n.y += n.vy;
          n.vx *= 0.85;
          n.vy *= 0.85;
        }
        n.x = Math.max(20, Math.min(w - 20, n.x));
        n.y = Math.max(20, Math.min(h - 20, n.y));
      }

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let x = 0; x < w; x += 28) for (let y = 0; y < h; y += 28) ctx.fillRect(x, y, 1, 1);

      for (const e of edges) {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b || !visible(a) || !visible(b)) continue;
        const hot = selected && (selected.id === e.from || selected.id === e.to);
        ctx.strokeStyle = hot ? 'rgba(168,85,247,0.6)' : 'rgba(255,255,255,0.08)';
        ctx.lineWidth = hot ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const n of nodes) {
        if (!visible(n)) continue;
        const r = 4 + Math.min(11, n.degree * 1.5);
        ctx.beginPath();
        ctx.fillStyle = TYPE_COLOR[n.type] ?? '#94a3b8';
        ctx.globalAlpha = selected && selected.id !== n.id ? 0.8 : 1;
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#18181c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (n.degree >= 2 || selected?.id === n.id) {
          ctx.fillStyle = selected?.id === n.id ? '#ffffff' : 'rgba(154,154,165,0.9)';
          ctx.font = `${selected?.id === n.id ? '600' : '400'} 10px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(n.label.slice(0, 26), n.x, n.y + r + 12);
        }
      }
      if (selected) {
        const sel = byId.get(selected.id);
        if (sel) {
          ctx.beginPath();
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 2;
          ctx.arc(sel.x, sel.y, 4 + Math.min(11, sel.degree * 1.5) + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [filter, selected]);

  const nodeAt = (mx: number, my: number): SimNode | null => {
    for (const n of nodesRef.current) {
      const r = 4 + Math.min(11, n.degree * 1.5) + 4;
      if ((n.x - mx) ** 2 + (n.y - my) ** 2 <= r * r) return n;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    const n = nodeAt(e.clientX - rect.left, e.clientY - rect.top);
    if (n) {
      dragRef.current = { id: n.id, dx: n.x - (e.clientX - rect.left), dy: n.y - (e.clientY - rect.top) };
      setSelected(n);
    } else setSelected(null);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragRef.current.id) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const n = nodesRef.current.find((x) => x.id === dragRef.current.id);
    if (n) {
      n.x = e.clientX - rect.left - dragRef.current.dx;
      n.y = e.clientY - rect.top - dragRef.current.dy;
    }
  };
  const onPointerUp = (): void => {
    dragRef.current = { id: null, dx: 0, dy: 0 };
  };

  return (
    <div className="app-view view-enter absolute inset-0 flex flex-col bg-[#141418] overflow-hidden">
      <div className="h-12 px-4 md:px-6 flex items-center justify-between border-subtle-b bg-app-surface/60 text-xs z-10">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="flex items-center space-x-2 text-purple-300 font-semibold">
            <Share2 className="w-4 h-4 text-purple-400" />
            <span className="truncate">Obsidian Knowledge Vault & Graphiti</span>
          </div>
          <span className="hidden sm:inline text-[11px] font-mono text-app-muted shrink-0">
            {graph ? `${graph.nodes.length} Nodos • ${graph.edges.length} Conexiones` : '—'}
          </span>
        </div>

        <div className="flex items-center space-x-1.5 min-w-0">
          <div className="hidden sm:flex items-center space-x-1 bg-app-card border-subtle rounded-xl px-1.5 py-1">
            <Search className="w-3 h-3 text-app-subtle ml-0.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar nodo…"
              className="bg-transparent text-[11px] text-white placeholder-app-subtle outline-none w-28"
            />
            <button
              onClick={() => setMode((m) => (m === 'text' ? 'semantic' : 'text'))}
              className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${mode === 'semantic' ? 'bg-purple-900/50 text-purple-200' : 'text-app-subtle hover:text-white'}`}
              title="Alternar búsqueda semántica (embeddings locales)"
            >
              {mode === 'semantic' ? `sem:${embedSource || '…'}` : 'texto'}
            </button>
          </div>
          <button
            onClick={() => setIncludeCode((v) => !v)}
            className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${includeCode ? 'bg-indigo-900/50 text-indigo-200' : 'text-app-subtle hover:text-white'}`}
            title="Incluir nodos de código (símbolos del proyecto)"
          >
            código
          </button>
          <a
            href={api.exportVaultUrl(projectId)}
            download="epsilon-vault.md"
            className="p-1.5 rounded-lg text-app-muted hover:text-white transition"
            title="Exportar vault (Obsidian Markdown)"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
          <button onClick={() => openInsights('timeline')} className={`p-1.5 rounded-lg transition ${insights === 'timeline' ? 'bg-app-card text-white' : 'text-app-muted hover:text-white'}`} title="Timeline">
            <Clock className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => openInsights('communities')} className={`p-1.5 rounded-lg transition ${insights === 'communities' ? 'bg-app-card text-white' : 'text-app-muted hover:text-white'}`} title="Comunidades">
            <Network className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => void load()} className="p-1.5 rounded-lg text-app-muted hover:text-white" title="Recargar">
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="h-9 px-4 flex items-center space-x-1.5 font-mono text-[10px] border-subtle-b bg-app-surface/30 overflow-x-auto">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-2 py-0.5 rounded-full whitespace-nowrap ${filter === f ? 'bg-app-card text-white border-subtle' : 'text-app-muted hover:text-white'}`}>
            {f === 'all' ? 'todos' : `#${f}`}
          </button>
        ))}
      </div>

      <div className="flex-1 relative overflow-hidden cursor-crosshair">
        <canvas ref={canvasRef} className="w-full h-full block" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp} />

        {graph && graph.nodes.length === 0 && (
          <div className="absolute inset-0 grid place-items-center text-sm text-app-muted">Sin nodos. Ejecuta entrevista/plan/build para poblar el grafo.</div>
        )}

        {results.length > 0 && (
          <div className="absolute top-4 left-4 w-72 max-h-72 overflow-y-auto rounded-2xl bg-app-surface/95 hairline shadow-modal p-2 space-y-1">
            {results.map((r) => (
              <button
                key={r.node.id}
                onClick={() => {
                  setSelected(r.node);
                  setResults([]);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-app-card text-xs flex items-center justify-between"
              >
                <span className="truncate text-white">{r.node.label}</span>
                <span className="text-[10px] font-mono text-app-subtle">{r.node.type}</span>
              </button>
            ))}
          </div>
        )}

        {insights !== 'none' && (
          <div className="absolute top-4 right-4 w-72 max-h-[70%] overflow-y-auto rounded-2xl bg-app-surface/95 border-subtle shadow-apple p-3 space-y-2">
            <div className="text-[10px] font-mono text-purple-400 uppercase font-semibold">{insights === 'timeline' ? 'Timeline' : 'Comunidades'}</div>
            {insights === 'timeline' &&
              (timeline.length === 0 ? (
                <p className="text-[11px] text-app-subtle">Sin eventos temporales.</p>
              ) : (
                timeline.slice(0, 60).map((t) => (
                  <div key={t.id} className="text-[11px] flex items-start space-x-2">
                    <span className="text-app-subtle font-mono shrink-0">{new Date(t.at).toLocaleTimeString()}</span>
                    <span className="text-app-muted truncate">[{t.type}] {t.label}</span>
                  </div>
                ))
              ))}
            {insights === 'communities' &&
              (communities.length === 0 ? (
                <p className="text-[11px] text-app-subtle">Sin comunidades.</p>
              ) : (
                communities.map((c) => (
                  <div key={c.id} className="text-[11px] flex items-center justify-between text-app-muted">
                    <span className="truncate">{c.label}</span>
                    <span className="text-app-subtle font-mono">{c.size}</span>
                  </div>
                ))
              ))}
          </div>
        )}

        {selected && (
          <div className="absolute bottom-6 left-6 w-80 p-4 rounded-2xl bg-app-surface/95 border-subtle shadow-apple space-y-2.5 backdrop-blur-md">
            <div className="flex items-center justify-between border-subtle-b pb-2">
              <span className="font-mono text-[10px] text-purple-400 uppercase font-semibold">{selected.type}</span>
              <button onClick={() => setSelected(null)} className="p-1 rounded hover:bg-app-card text-app-muted">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <h4 className="text-sm font-semibold text-white tracking-tight break-words">{selected.label}</h4>
            {selected.subtitle && <p className="text-xs text-app-muted leading-relaxed break-words">{selected.subtitle}</p>}
            <div className="flex flex-wrap gap-1">
              {selected.tags.map((t) => (
                <span key={t} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-950/50 text-purple-300 border border-purple-800/30">
                  #{t}
                </span>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
              <span>{neighbors.length} enlaces</span>
              {selected.at && <span>{new Date(selected.at).toLocaleString()}</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
