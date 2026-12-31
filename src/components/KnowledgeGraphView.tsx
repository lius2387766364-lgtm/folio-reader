import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Code2,
  Package,
  Tag,
  Clock,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ExternalLink,
  X,
  GitMerge,
  BookOpen,
  History,
} from 'lucide-react';
import {
  buildKnowledgeGraph,
  formatRelativeTime,
  type ConceptKind,
  type GraphConceptNode,
  type GraphDocNode,
  type GraphEdge,
  type GraphNode,
  type OpenDocSummary,
} from '../utils/knowledgeGraph';
import type { NoteItem, ReadingProgress, RecentFile } from '../types';

interface KnowledgeGraphViewProps {
  notesMap: Record<string, NoteItem[]>;
  recentFiles: RecentFile[];
  progressMap: Record<string, ReadingProgress>;
  openDocs?: OpenDocSummary[];
  query: string;
  onJumpToSource: (filePath: string, page?: number) => void;
  onBackToReader: () => void;
}

interface PositionedNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  data: GraphNode;
}

const CANVAS_W = 1000;
const CANVAS_H = 620;

const CONCEPT_META: Record<ConceptKind, { label: string; color: string; bg: string }> = {
  code: {
    label: '函数/符号',
    color: 'var(--note-code)',
    bg: 'color-mix(in srgb, var(--note-code) 14%, var(--sheet))',
  },
  module: {
    label: '模块/文件',
    color: 'var(--note-translate)',
    bg: 'color-mix(in srgb, var(--note-translate) 14%, var(--sheet))',
  },
  term: {
    label: '术语概念',
    color: 'var(--note-explain)',
    bg: 'color-mix(in srgb, var(--note-explain) 14%, var(--sheet))',
  },
};

function computeForceLayout(
  docs: GraphDocNode[],
  concepts: GraphConceptNode[],
  edges: GraphEdge[]
): Record<string, { x: number; y: number }> {
  const nodes: PositionedNode[] = [];
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;

  // Seed docs on an outer ring, concepts on an inner ring for stable readable results
  const docRadius = Math.min(CANVAS_W, CANVAS_H) * 0.36;
  docs.forEach((d, i) => {
    const angle = (i / Math.max(docs.length, 1)) * Math.PI * 2 - Math.PI / 2;
    nodes.push({
      id: d.id,
      x: cx + Math.cos(angle) * docRadius,
      y: cy + Math.sin(angle) * docRadius,
      vx: 0,
      vy: 0,
      data: d,
    });
  });

  const conceptRadius = Math.min(CANVAS_W, CANVAS_H) * 0.19;
  concepts.forEach((c, i) => {
    const angle = (i / Math.max(concepts.length, 1)) * Math.PI * 2;
    const jitter = (i % 2 === 0 ? 1 : -1) * 28;
    nodes.push({
      id: c.id,
      x: cx + Math.cos(angle) * (conceptRadius + jitter),
      y: cy + Math.sin(angle) * (conceptRadius + jitter),
      vx: 0,
      vy: 0,
      data: c,
    });
  });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // Run lightweight deterministic force simulation
  const ticks = 110;
  for (let t = 0; t < ticks; t++) {
    const cooling = 1 - t / ticks;

    // Pairwise repulsion
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 1;
        const dist = Math.sqrt(distSq);
        const minDist = a.data.kind === 'doc' && b.data.kind === 'doc' ? 150 : 92;
        const force = (minDist * minDist * 0.35) / distSq;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    // Spring attraction along edges
    for (const e of edges) {
      const a = nodeById.get(e.source);
      const b = nodeById.get(e.target);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetDist = 148;
      const pull = (dist - targetDist) * 0.035;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // Center gravity & velocity damping
    for (const n of nodes) {
      n.vx += (cx - n.x) * 0.008;
      n.vy += (cy - n.y) * 0.008;
      n.vx *= 0.78;
      n.vy *= 0.78;
      const step = 0.4 + 0.6 * cooling;
      n.x += Math.max(-18, Math.min(18, n.vx * step));
      n.y += Math.max(-18, Math.min(18, n.vy * step));
      n.x = Math.max(85, Math.min(CANVAS_W - 85, n.x));
      n.y = Math.max(55, Math.min(CANVAS_H - 55, n.y));
    }
  }

  const pos: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) pos[n.id] = { x: n.x, y: n.y };
  return pos;
}

export const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  notesMap,
  recentFiles,
  progressMap,
  openDocs = [],
  query,
  onJumpToSource,
  onBackToReader,
}) => {
  const [onlyCrossDoc, setOnlyCrossDoc] = useState(true);
  const [kindFilter, setKindFilter] = useState<'all' | ConceptKind>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    type: 'pan' | 'node';
    id?: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const rawGraph = useMemo(
    () =>
      buildKnowledgeGraph({
        notesMap,
        recentFiles,
        progress: progressMap,
        openDocs,
        minDocCount: onlyCrossDoc ? 2 : 1,
        maxConcepts: 42,
      }),
    [notesMap, recentFiles, progressMap, openDocs, onlyCrossDoc]
  );

  const graph = useMemo(() => {
    const concepts =
      kindFilter === 'all'
        ? rawGraph.concepts
        : rawGraph.concepts.filter((c) => c.conceptKind === kindFilter);
    const conceptIds = new Set(concepts.map((c) => c.id));
    const edges = rawGraph.edges.filter((e) => conceptIds.has(e.target));
    const docIdsWithEdges = new Set(edges.map((e) => e.source));
    const docs = rawGraph.docs.filter((d) => docIdsWithEdges.has(d.id) || (kindFilter === 'all' && d.noteCount > 0));
    return {
      docs,
      concepts,
      edges,
      crossDocConceptCount: rawGraph.crossDocConceptCount,
    };
  }, [rawGraph, kindFilter]);

  const layoutKey = useMemo(
    () =>
      `${onlyCrossDoc}:${kindFilter}:${graph.docs.map((d) => d.id).join(',')}|${graph.concepts
        .map((c) => c.id)
        .join(',')}`,
    [onlyCrossDoc, kindFilter, graph.docs, graph.concepts]
  );

  useEffect(() => {
    setNodePositions(computeForceLayout(graph.docs, graph.concepts, graph.edges));
  }, [layoutKey]);

  const allNodesMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const d of graph.docs) map.set(d.id, d);
    for (const c of graph.concepts) map.set(c.id, c);
    return map;
  }, [graph.docs, graph.concepts]);

  const focusId = hoveredId || selectedId;
  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusId) return set;
    set.add(focusId);
    for (const e of graph.edges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, graph.edges]);

  const queryLower = query.trim().toLowerCase();
  const matchesQuery = (node: GraphNode) => {
    if (!queryLower) return true;
    const label = node.kind === 'doc' ? node.name : node.label;
    return label.toLowerCase().includes(queryLower);
  };

  const selectedNode = selectedId ? allNodesMap.get(selectedId) || null : null;
  const selectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return graph.edges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .sort((a, b) => b.weight - a.weight);
  }, [selectedNode, graph.edges]);

  const sortedHistory = useMemo(() => {
    return [...recentFiles].sort((a, b) => b.lastOpened - a.lastOpened).slice(0, 30);
  }, [recentFiles]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    setSelectedId(null);
    dragRef.current = {
      type: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    const pos = nodePositions[nodeId] || { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    dragRef.current = {
      type: 'node',
      id: nodeId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
    setSelectedId(nodeId);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (drag.type === 'pan') {
      setPan({ x: drag.originX + dx, y: drag.originY + dy });
    } else if (drag.type === 'node' && drag.id) {
      const rect = svgRef.current?.getBoundingClientRect();
      const scaleX = rect ? CANVAS_W / (rect.width * zoom) : 1;
      const scaleY = rect ? CANVAS_H / (rect.height * zoom) : 1;
      setNodePositions((prev) => ({
        ...prev,
        [drag.id!]: {
          x: drag.originX + dx * scaleX,
          y: drag.originY + dy * scaleY,
        },
      }));
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setZoom((z) => Math.max(0.55, Math.min(2.4, Number((z * factor).toFixed(2)))));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setNodePositions(computeForceLayout(graph.docs, graph.concepts, graph.edges));
  };

  return (
    <div className="h-full w-full flex flex-col overflow-hidden relative z-10">
      {/* Sub-toolbar */}
      <div
        className="shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b text-xs"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--sheet) 82%, transparent)',
          borderColor: 'var(--border)',
          backdropFilter: 'blur(10px)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Scope toggle */}
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setOnlyCrossDoc(true)}
              className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
              style={{
                backgroundColor: onlyCrossDoc ? 'var(--sheet)' : 'transparent',
                color: onlyCrossDoc ? 'var(--accent)' : 'var(--ink-muted)',
                boxShadow: onlyCrossDoc ? 'var(--shadow-card)' : 'none',
              }}
            >
              <GitMerge className="w-3 h-3" />
              <span>仅跨文档 ({rawGraph.crossDocConceptCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyCrossDoc(false)}
              className="px-2.5 py-1 rounded-md cursor-pointer font-medium"
              style={{
                backgroundColor: !onlyCrossDoc ? 'var(--sheet)' : 'transparent',
                color: !onlyCrossDoc ? 'var(--ink)' : 'var(--ink-muted)',
                boxShadow: !onlyCrossDoc ? 'var(--shadow-card)' : 'none',
              }}
            >
              全部概念
            </button>
          </div>

          {/* Concept kind chips */}
          <div className="flex items-center gap-1">
            {([
              { id: 'all', label: '全部' },
              { id: 'code', label: '函数/符号' },
              { id: 'module', label: '模块/文件' },
              { id: 'term', label: '术语' },
            ] as const).map((item) => {
              const active = kindFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setKindFilter(item.id)}
                  className="px-2 py-1 rounded-md border cursor-pointer font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    borderColor: active ? 'var(--accent-border)' : 'var(--border)',
                    color: active ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="px-2.5 py-1 rounded-lg border cursor-pointer font-medium flex items-center gap-1"
            style={{
              backgroundColor: historyOpen ? 'var(--accent-soft)' : 'var(--sheet)',
              borderColor: historyOpen ? 'var(--accent-border)' : 'var(--border)',
              color: historyOpen ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <History className="w-3.5 h-3.5" />
            <span>阅读历史 ({sortedHistory.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z * 0.85).toFixed(2))))}
            title="缩小"
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono-code w-10 text-center" style={{ color: 'var(--ink-subtle)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z * 1.18).toFixed(2))))}
            title="放大"
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="重置布局"
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Canvas + Side Inspector / History */}
      <div className="flex-1 min-h-0 relative flex overflow-hidden">
        {graph.concepts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 max-w-md mx-auto">
            <div
              className="w-16 h-16 rounded-2xl border flex items-center justify-center mb-4"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow-sheet)',
                color: 'var(--accent)',
              }}
            >
              <GitMerge className="w-7 h-7" />
            </div>
            <h2 className="text-base font-bold mb-2" style={{ color: 'var(--ink)' }}>
              {onlyCrossDoc ? '暂未发现跨文档共同概念' : '还没有可关联的概念节点'}
            </h2>
            <p className="text-xs leading-relaxed mb-5" style={{ color: 'var(--ink-muted)' }}>
              {onlyCrossDoc && rawGraph.concepts.length === 0
                ? '你可以先切换为「全部概念」查看单文档内的术语、函数与模块；或者在不同文档里多摘录几张卡片，系统会自动把共同提到的概念连接成图谱。'
                : '在阅读文档或 DeepWiki 时多收录几张摘录卡片，系统会自动提取其中的术语、函数名与模块文件名，生成可交互的知识图谱。'}
            </p>
            <div className="flex items-center gap-2">
              {onlyCrossDoc && (
                <button
                  type="button"
                  onClick={() => setOnlyCrossDoc(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sheet)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink)',
                  }}
                >
                  显示全部概念
                </button>
              )}
              <button
                type="button"
                onClick={onBackToReader}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>返回阅读</span>
              </button>
            </div>
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            className="flex-1 w-full h-full cursor-grab active:cursor-grabbing select-none"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`} style={{ transformOrigin: 'center' }}>
              {/* Edges */}
              {graph.edges.map((e) => {
                const a = nodePositions[e.source];
                const b = nodePositions[e.target];
                if (!a || !b) return null;
                const isActive = focusId ? e.source === focusId || e.target === focusId : false;
                const dimmed = Boolean(focusId) && !isActive;
                return (
                  <line
                    key={e.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isActive ? 'var(--accent)' : 'var(--border-strong)'}
                    strokeWidth={isActive ? Math.min(3.2, 1.4 + e.weight * 0.4) : Math.min(2, 0.9 + e.weight * 0.25)}
                    strokeOpacity={dimmed ? 0.14 : isActive ? 0.9 : 0.55}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Concept Nodes */}
              {graph.concepts.map((c) => {
                const pos = nodePositions[c.id];
                if (!pos) return null;
                const meta = CONCEPT_META[c.conceptKind];
                const isSelected = selectedId === c.id;
                const isNeighbor = neighborIds.has(c.id);
                const isMatch = matchesQuery(c);
                const dimmed = (Boolean(focusId) && !isNeighbor) || !isMatch;
                const approxWidth = Math.max(72, Math.min(180, c.label.length * 10 + 26));
                const h = 28;
                return (
                  <g
                    key={c.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    style={{ cursor: 'pointer', opacity: dimmed ? 0.22 : 1, transition: 'opacity 140ms ease' }}
                    onPointerDown={(ev) => handleNodePointerDown(ev, c.id)}
                    onMouseEnter={() => setHoveredId(c.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <rect
                      x={-approxWidth / 2}
                      y={-h / 2}
                      width={approxWidth}
                      height={h}
                      rx={14}
                      fill={meta.bg}
                      stroke={isSelected ? 'var(--accent)' : meta.color}
                      strokeWidth={isSelected ? 2.2 : c.docCount >= 2 ? 1.6 : 1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="11.5"
                      fontWeight={c.docCount >= 2 ? 700 : 500}
                      fill={meta.color}
                      style={{
                        fontFamily: c.conceptKind === 'term' ? 'inherit' : 'var(--font-mono, monospace)',
                      }}
                    >
                      {c.label.length > 16 ? `${c.label.slice(0, 15)}…` : c.label}
                    </text>
                    {c.docCount >= 2 && (
                      <g transform={`translate(${approxWidth / 2 - 4}, ${-h / 2 + 2})`}>
                        <circle r={8} fill={meta.color} />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="9"
                          fontWeight={700}
                          fill="#fff"
                        >
                          {c.docCount}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Document Nodes */}
              {graph.docs.map((d) => {
                const pos = nodePositions[d.id];
                if (!pos) return null;
                const isSelected = selectedId === d.id;
                const isNeighbor = neighborIds.has(d.id);
                const isMatch = matchesQuery(d);
                const dimmed = (Boolean(focusId) && !isNeighbor) || !isMatch;
                const shortName = d.name.length > 18 ? `${d.name.slice(0, 17)}…` : d.name;
                const w = Math.max(108, Math.min(200, shortName.length * 8.2 + 34));
                const h = 38;
                return (
                  <g
                    key={d.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    style={{ cursor: 'pointer', opacity: dimmed ? 0.22 : 1, transition: 'opacity 140ms ease' }}
                    onPointerDown={(ev) => handleNodePointerDown(ev, d.id)}
                    onMouseEnter={() => setHoveredId(d.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <rect
                      x={-w / 2}
                      y={-h / 2}
                      width={w}
                      height={h}
                      rx={10}
                      fill="var(--sheet)"
                      stroke={isSelected ? 'var(--accent)' : 'var(--border-strong)'}
                      strokeWidth={isSelected ? 2.4 : 1.4}
                    />
                    <text
                      x={0}
                      y={-4}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="11.5"
                      fontWeight={700}
                      fill="var(--ink)"
                    >
                      {shortName}
                    </text>
                    <text
                      x={0}
                      y={10}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="9.5"
                      fill="var(--ink-subtle)"
                    >
                      {d.noteCount} 条摘录 · {d.conceptCount} 个概念
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Legend pill */}
        {graph.concepts.length > 0 && (
          <div
            className="absolute left-3 bottom-3 px-3 py-1.5 rounded-xl border flex flex-wrap items-center gap-3 text-[11px] pointer-events-none"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--sheet) 88%, transparent)',
              borderColor: 'var(--border)',
              color: 'var(--ink-muted)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <span className="flex items-center gap-1">
              <FileText className="w-3 h-3" style={{ color: 'var(--ink)' }} /> 文档
            </span>
            <span className="flex items-center gap-1">
              <Code2 className="w-3 h-3" style={{ color: 'var(--note-code)' }} /> 函数/符号
            </span>
            <span className="flex items-center gap-1">
              <Package className="w-3 h-3" style={{ color: 'var(--note-translate)' }} /> 模块/文件
            </span>
            <span className="flex items-center gap-1">
              <Tag className="w-3 h-3" style={{ color: 'var(--note-explain)' }} /> 术语概念
            </span>
          </div>
        )}

        {/* Node Inspector Panel */}
        {selectedNode && !historyOpen && (
          <aside
            className="w-80 shrink-0 border-l flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--sheet) 94%, transparent)',
              borderColor: 'var(--border)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <div className="px-4 py-3 border-b flex items-start justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: 'var(--ink-subtle)' }}>
                  {selectedNode.kind === 'doc' ? '文档节点' : CONCEPT_META[selectedNode.conceptKind].label}
                </div>
                <h3 className="text-sm font-bold break-all leading-snug" style={{ color: 'var(--ink)' }}>
                  {selectedNode.kind === 'doc' ? selectedNode.name : selectedNode.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1 rounded-md cursor-pointer shrink-0"
                style={{ color: 'var(--ink-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {selectedNode.kind === 'doc' ? (
                <>
                  <div className="flex flex-wrap gap-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>摘录：{selectedNode.noteCount} 条</span>
                    <span>·</span>
                    <span>关联概念：{selectedNode.conceptCount} 个</span>
                    {selectedNode.lastOpened > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatRelativeTime(selectedNode.lastOpened)}</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onJumpToSource(selectedNode.path, selectedNode.page)}
                    className="w-full py-2 rounded-lg font-semibold text-white cursor-pointer flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>打开此文档阅读</span>
                  </button>
                  <div className="pt-2">
                    <div className="text-[11px] font-semibold mb-2" style={{ color: 'var(--ink-subtle)' }}>
                      关联概念
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedEdges.map((edge) => {
                        const target = allNodesMap.get(edge.target);
                        if (!target || target.kind !== 'concept') return null;
                        const meta = CONCEPT_META[target.conceptKind];
                        return (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => setSelectedId(target.id)}
                            className="px-2 py-1 rounded-md border cursor-pointer text-[11px] font-medium"
                            style={{
                              backgroundColor: meta.bg,
                              borderColor: meta.color,
                              color: meta.color,
                            }}
                          >
                            {target.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    出现在 <strong>{selectedNode.docCount}</strong> 篇文档 · 共提及 <strong>{selectedNode.totalHits}</strong> 次
                  </div>
                  <div className="space-y-2.5">
                    {selectedEdges.map((edge) => {
                      const docNode = allNodesMap.get(edge.source);
                      if (!docNode || docNode.kind !== 'doc') return null;
                      return (
                        <div
                          key={edge.id}
                          className="p-2.5 rounded-xl border space-y-1.5"
                          style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                              {docNode.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => onJumpToSource(docNode.path, edge.snippets[0]?.page)}
                              className="shrink-0 text-[11px] font-medium cursor-pointer flex items-center gap-0.5"
                              style={{ color: 'var(--accent)' }}
                            >
                              跳转 <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                          {edge.snippets.map((s, idx) => (
                            <p
                              key={idx}
                              className="text-[11px] leading-relaxed pl-2 border-l-2"
                              style={{ color: 'var(--ink-muted)', borderColor: 'var(--border-strong)' }}
                            >
                              {s.text}
                            </p>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}

        {/* Reading History Drawer */}
        {historyOpen && (
          <aside
            className="w-80 shrink-0 border-l flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--sheet) 94%, transparent)',
              borderColor: 'var(--border)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 text-sm font-bold" style={{ color: 'var(--ink)' }}>
                <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span>阅读历史</span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-1 rounded-md cursor-pointer"
                style={{ color: 'var(--ink-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
              {sortedHistory.length === 0 ? (
                <div className="text-center py-10" style={{ color: 'var(--ink-subtle)' }}>
                  暂无阅读历史
                </div>
              ) : (
                sortedHistory.map((item) => {
                  const noteCount = (notesMap[item.path] || []).length;
                  const prog = progressMap[item.path];
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => onJumpToSource(item.path, prog?.page)}
                      className="w-full text-left p-2.5 rounded-xl border cursor-pointer transition-colors hover:opacity-95"
                      style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                    >
                      <div className="font-semibold truncate mb-1" style={{ color: 'var(--ink)' }}>
                        {item.name}
                      </div>
                      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                        <span>{formatRelativeTime(item.lastOpened)}</span>
                        <span>
                          {prog?.page ? `第 ${prog.page} 页 · ` : ''}
                          {noteCount} 条摘录
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
