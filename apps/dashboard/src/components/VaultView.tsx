import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share2, RefreshCw, X } from 'lucide-react';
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
  spec: '#8b5cf6',
  plan: '#3b82f6',
  step: '#22d3ee',
  run: '#10b981',
  gate: '#f59e0b',
  qa: '#f472b6',
  file: '#94a3b8',
  decision: '#a3e635',
};

const FILTERS = ['all', 'project', 'spec', 'plan', 'step', 'run', 'gate', 'qa', 'file'] as const;
type Filter = (typeof FILTERS)[number];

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

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const g = await api.getVault(projectId);
      const degree = new Map<string, number>();
      for (const e of g.edges) {
        degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
        degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
      }
      const cx = 400;
      const cy = 300;
      nodesRef.current = g.nodes.map((n, i) => ({
        ...n,
        x: cx + Math.cos((i / Math.max(1, g.nodes.length)) * Math.PI * 2) * (120 + Math.random() * 160),
        y: cy + Math.sin((i / Math.max(1, g.nodes.length)) * Math.PI * 2) * (120 + Math.random() * 160),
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
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const neighbors = useMemo(() => {
    if (!selected || !graph) return [];
    return graph.edges
      .filter((e) => e.from === selected.id || e.to === selected.id)
      .map((e) => (e.from === selected.id ? e.to : e.from));
  }, [selected, graph]);

  // ── Simulación + render en canvas ──────────────────────────────────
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

      // repulsión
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
      // resortes
      const byId = new Map(nodes.map((n) => [n.id, n]));
      for (const e of edges) {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
        const target = 110;
        const f = (d - target) * 0.012;
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
      // centrado + amortiguación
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

      // draw
      ctx.clearRect(0, 0, w, h);
      for (const e of edges) {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b || !visible(a) || !visible(b)) continue;
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const n of nodes) {
        if (!visible(n)) continue;
        const r = 4 + Math.min(10, n.degree * 1.6);
        ctx.beginPath();
        ctx.fillStyle = TYPE_COLOR[n.type] ?? '#94a3b8';
        ctx.globalAlpha = selected && selected.id !== n.id ? 0.85 : 1;
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (n.degree >= 2 || selected?.id === n.id) {
          ctx.fillStyle = 'rgba(228,228,231,0.85)';
          ctx.font = '10px Inter, sans-serif';
          ctx.fillText(n.label.slice(0, 26), n.x + r + 3, n.y + 3);
        }
      }
      if (selected) {
        const sel = byId.get(selected.id);
        if (sel) {
          ctx.beginPath();
          ctx.strokeStyle = '#8b5cf6';
          ctx.lineWidth = 2;
          ctx.arc(sel.x, sel.y, 4 + Math.min(10, sel.degree * 1.6) + 4, 0, Math.PI * 2);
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
      const r = 4 + Math.min(10, n.degree * 1.6) + 4;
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
    } else {
      setSelected(null);
    }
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
    <div className="absolute inset-0 flex flex-col bg-[#141418] overflow-hidden">
      <div className="h-9 px-3.5 flex items-center justify-between hairline-b bg-brand-surface/50 text-xs">
        <div className="flex items-center space-x-2 text-zinc-300 font-medium">
          <Share2 className="w-3.5 h-3.5 text-purple-400" />
          <span>Obsidian Knowledge Vault & Graphiti</span>
          <span className="text-[10px] font-mono text-zinc-500">{graph ? `${graph.nodes.length} nodos · ${graph.edges.length} enlaces` : '—'}</span>
        </div>
        <div className="flex items-center space-x-1 font-mono text-[10px]">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-2 py-0.5 rounded ${filter === f ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
            >
              {f}
            </button>
          ))}
          <button onClick={() => void load()} className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white">
            <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex-1 relative">
        <canvas
          ref={canvasRef}
          className="w-full h-full block cursor-grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        />

        {graph && graph.nodes.length === 0 && (
          <div className="absolute inset-0 grid place-items-center text-sm text-zinc-500">
            Sin nodos. Ejecuta una entrevista/plan/build para poblar el grafo.
          </div>
        )}

        {selected && (
          <div className="absolute bottom-6 left-6 w-80 p-4 rounded-2xl bg-brand-surface/95 hairline shadow-2xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-purple-400 uppercase font-semibold">{selected.type}</span>
              <button onClick={() => setSelected(null)} className="p-1 rounded hover:bg-zinc-800 text-zinc-400">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <h4 className="text-sm font-semibold text-white tracking-tight break-words">{selected.label}</h4>
            {selected.subtitle && <p className="text-xs text-zinc-400 leading-relaxed break-words">{selected.subtitle}</p>}
            <div className="flex flex-wrap gap-1">
              {selected.tags.map((t) => (
                <span key={t} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-950/50 text-purple-300 border border-purple-800/30">
                  #{t}
                </span>
              ))}
            </div>
            <div className="text-[11px] text-zinc-500">
              <span className="text-zinc-300 font-medium">{neighbors.length}</span> enlaces relacionales
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
