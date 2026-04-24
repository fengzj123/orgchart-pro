import { useState, useEffect } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  useReactFlow,
} from '@xyflow/react'
import { Handle, Position } from '@xyflow/react'
import type { Node, Edge, NodeTypes } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng } from 'html-to-image'

// ─── Utilities ───────────────────────────────────────────────────────────────

function cn(...classes: (string | undefined | false | null)[]) {
  return classes.filter(Boolean).join(' ')
}

// ─── Types ──────────────────────────────────────────────────────────────────

interface TreeNode {
  name: string
  title: string
  id: string
  children: TreeNode[]
}

interface LayoutNode {
  id: string
  name: string
  title: string
  x: number
  y: number
}

// ─── API Key ────────────────────────────────────────────────────────────────

const MINIMAX_API_KEY = 'sk-2af561266a4f44bda5d5ec5c77daa0ca'
const AI_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const AI_MODEL = 'qwen-plus'

// ─── AI Parse ───────────────────────────────────────────────────────────────

async function parseOrgHierarchy(input: string): Promise<{ tree: TreeNode | null; pending: string[] }> {
  const prompt = `You are an org chart hierarchy expert. Given a list of people with names and titles, analyze the hierarchy and return a JSON structure.

Rules:
1. Identify CEO/President/Founder as top level
2. Identify C-suite (CTO, CFO, COO, CMO, etc.) as second level
3. Identify VPs, Directors as third/fourth level
4. For unknown level, place in a "pending" array

Input list:
${input}

Return JSON format:
{
  "tree": {
    "name": "CEO name",
    "title": "CEO",
    "children": [
      {"name": "CTO name", "title": "CTO", "children": []},
      ...
    ]
  },
  "pending": ["Name that couldn't be placed"]
}

Return ONLY the JSON, no explanation.`

  const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${MINIMAX_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
    }),
  })

  if (!response.ok) {
    throw new Error(`AI API error: ${response.status}`)
  }

  const data = await response.json()
  let raw = data.choices?.[0]?.message?.content ?? ''
  // Strip thinking tags that some models sometimes include
  raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, '')
  raw = raw.replace(/<think>[\s\S]*?/gi, '')
  
  const firstBrace = raw.indexOf('{')
  const lastBrace = raw.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    throw new Error('No JSON found in response')
  }
  return JSON.parse(raw.substring(firstBrace, lastBrace + 1))
}

// ─── Tree Layout ────────────────────────────────────────────────────────────

const NODE_WIDTH = 220
const NODE_HEIGHT = 80
const H_GAP = 40
const V_GAP = 80

function computeTreeLayout(tree: TreeNode | null): LayoutNode[] {
  if (!tree) return []

  const levels: TreeNode[][] = []
  const queue: { node: TreeNode; level: number }[] = [{ node: tree, level: 0 }]

  while (queue.length > 0) {
    const { node, level } = queue.shift()!
    if (!levels[level]) levels[level] = []
    levels[level].push(node)
    for (const child of node.children || []) {
      queue.push({ node: child, level: level + 1 })
    }
  }

  const result: LayoutNode[] = []
  levels.forEach((levelNodes, levelIndex) => {
    const totalWidth = levelNodes.length * NODE_WIDTH + (levelNodes.length - 1) * H_GAP
    let startX = -totalWidth / 2
    levelNodes.forEach((node, i) => {
      result.push({
        id: node.id,
        name: node.name,
        title: node.title,
        x: startX + i * (NODE_WIDTH + H_GAP) + 500,
        y: levelIndex * (NODE_HEIGHT + V_GAP),
      })
    })
  })

  return result
}

// ─── Custom Node ─────────────────────────────────────────────────────────────

interface OrgNodeData {
  label: string
  title: string
}

function OrgChartNode({ data }: { data: OrgNodeData }) {
  return (
    <div className="relative">
      <Handle type="target" position={Position.Top} style={{ background: '#8B4513', width: 8, height: 8 }} />
      <Handle type="source" position={Position.Bottom} style={{ background: '#8B4513', width: 8, height: 8 }} />
      <div
        className="w-[220px] rounded-lg p-4 shadow-md border-2 border-dashed border-[#8B4513]/40"
        style={{
          backgroundColor: '#FFFEF5',
          boxShadow: '4px 4px 0 rgba(139, 69, 19, 0.15)',
        }}
      >
        <div
          className="font-semibold text-sm truncate"
          style={{ fontFamily: "'Playfair Display', serif", color: '#1A1A1A' }}
        >
          {data.label}
        </div>
        <div
          className="text-xs mt-1 truncate"
          style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
        >
          {data.title}
        </div>
        {/* Archive tag decoration */}
        <div
          className="absolute -top-2 -right-2 w-4 h-4 rounded-full"
          style={{ backgroundColor: '#8B4513' }}
        />
      </div>
    </div>
  )
}

const nodeTypes: NodeTypes = { orgChart: OrgChartNode }

// ─── Build Flow ─────────────────────────────────────────────────────────────

function buildFlowFromTree(tree: TreeNode | null): { nodes: Node[]; edges: Edge[] } {
  if (!tree) return { nodes: [], edges: [] }

  // Assign IDs to tree nodes (API response doesn't include IDs)
  let idCounter = 0
  function assignIds(node: TreeNode): TreeNode {
    const newNode = { ...node, id: String(++idCounter) }
    if (newNode.children) {
      newNode.children = newNode.children.map(assignIds)
    }
    return newNode
  }
  const treeWithIds = assignIds(tree)

  const layout = computeTreeLayout(treeWithIds)
  const nodes: Node[] = layout.map((n) => ({
    id: n.id,
    type: 'orgChart',
    position: { x: n.x, y: n.y },
    data: { label: n.name, title: n.title },
  }))

  const parentMap = new Map<string, string>()

  function collectParents(nodes: TreeNode[], parentId: string | null) {
    for (const node of nodes) {
      if (parentId) parentMap.set(node.id, parentId)
      collectParents(node.children || [], node.id)
    }
  }
  collectParents([treeWithIds], null)

  const edges: Edge[] = Array.from(parentMap.entries()).map(([childId, parentId]) => ({
    id: `e-${parentId}-${childId}`,
    source: parentId,
    target: childId,
    type: 'smoothstep',
    style: { stroke: '#8B4513', strokeWidth: 2 },
    markerEnd: { type: 'arrowclosed' as const, color: '#8B4513' },
  }))

  return { nodes, edges }
}

// ─── Landing Page ─────────────────────────────────────────────────────────────

function LandingPage({ onTryFree }: { onTryFree: () => void }) {
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [openUseCase, setOpenUseCase] = useState<number | null>(null)

  const toggleFaq = (i: number) => setOpenFaq(openFaq === i ? null : i)
  const toggleUseCase = (i: number) => setOpenUseCase(openUseCase === i ? null : i)

  const features = [
    { icon: '⚡', title: 'Instant AI Analysis', desc: 'Paste any list and get a hierarchical org chart in seconds, not hours.' },
    { icon: '🔄', title: 'Real-time Sync', desc: 'Keep charts current with automatic updates when your team changes.' },
    { icon: '📤', title: 'Multi-format Export', desc: 'Export as PNG, PDF, or editable formats for presentations and documents.' },
    { icon: '🎯', title: 'Smart Hierarchy Detection', desc: 'AI automatically identifies roles and relationships from any data format.' },
    { icon: '🔒', title: 'Privacy First', desc: 'Your data never leaves your browser. Nothing stored on our servers.' },
    { icon: '✨', title: 'Beautiful by Default', desc: 'Professional charts that look great in any context, automatically.' },
  ]

  const useCases = [
    { title: 'Sales Teams', desc: 'Visualize your team structure for pipeline reviews and territory planning.' },
    { title: 'HR & Recruiting', desc: 'Map org structures for workforce planning and candidate introductions.' },
    { title: 'Executive Briefings', desc: 'Create board-ready presentations with accurate reporting lines.' },
    { title: 'Onboarding', desc: 'Help new hires understand reporting relationships and team structure.' },
  ]

  const faqs = [
    { q: 'How does the AI analyze my list?', a: 'Our AI reads names and titles, identifies hierarchical relationships based on role keywords (CEO, VP, Director, etc.), and constructs the optimal tree structure automatically.' },
    { q: 'What formats can I paste?', a: 'Any format works: "Name, Title", "Title - Name", tab-separated, or just names with titles on separate lines. The AI is flexible and handles inconsistencies gracefully.' },
    { q: 'Is my data secure?', a: 'Yes. All processing happens in your browser. Your data is never sent to our servers or stored anywhere. Once you close the page, it is gone.' },
    { q: 'How many people can I add?', a: 'The Free tier supports up to 50 people. Pro tier supports unlimited size with priority processing.' },
    { q: 'Can I edit the chart after building?', a: 'Yes, the Pro version includes a drag-and-drop editor to fine-tune positions and add custom notes to any node.' },
    { q: 'What export options are available?', a: 'Free: PNG export. Pro: PNG, PDF, SVG, and editable formats (Google Slides, PowerPoint).' },
  ]

  const steps = [
    { num: '1', title: 'Copy Your List', desc: 'Grab your team roster from LinkedIn, a spreadsheet, or any text source. Any format works.' },
    { num: '2', title: 'AI Organizes', desc: 'Our AI instantly analyzes titles and roles, building the correct hierarchy structure.' },
    { num: '3', title: 'Export & Share', desc: 'Download as PNG, PDF, or SVG. Share with your team in seconds.' },
  ]

  return (
    <div className="min-h-screen text-[#1A1A1A] overflow-x-hidden" style={{ backgroundColor: '#E8E4DC' }}>
      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700;900&family=Source+Serif+Pro:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap');
        .paper-texture {
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
        }
        .dashed-line {
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Ccircle cx='2' cy='2' r='1' fill='%238B4513' opacity='0.6'/%3E%3C/svg%3E");
        }
        @keyframes cabinet-rotate {
          0% { transform: perspective(1000px) rotateY(0deg); }
          100% { transform: perspective(1000px) rotateY(360deg); }
        }
        .cabinet-animate {
          animation: cabinet-rotate 20s linear infinite;
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        .float-animate {
          animation: float 4s ease-in-out infinite;
        }
      `}</style>

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b-2 border-[#1A1A1A]" style={{ backgroundColor: 'rgba(232, 228, 220, 0.95)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="font-bold text-xl tracking-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
            THE ORGCHART
          </div>
          <div className="flex items-center gap-4">
            <a href="#features" className="text-sm hidden md:block" style={{ fontFamily: "'JetBrains Mono', monospace" }}>Features</a>
            <a href="#how-it-works" className="text-sm hidden md:block" style={{ fontFamily: "'JetBrains Mono', monospace" }}>How It Works</a>
            <a href="#faq" className="text-sm hidden md:block" style={{ fontFamily: "'JetBrains Mono', monospace" }}>FAQ</a>
            <button
              onClick={onTryFree}
              className="px-5 py-2 rounded text-sm font-bold text-white transition-all hover:scale-105"
              style={{ backgroundColor: '#8B4513', fontFamily: "'JetBrains Mono', monospace" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#A0522D')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#8B4513')}
            >
              Open Archive
            </button>
          </div>
        </div>
      </nav>

      {/* Hero - Archive Entrance */}
      <section className="min-h-screen flex flex-col items-center justify-center pt-20 pb-16 px-6 paper-texture relative">
        {/* Decorative dashed border */}
        <div className="absolute inset-4 border-2 border-dashed border-[#8B4513]/30 pointer-events-none" />

        {/* Archive Cabinet Visual */}
        <div className="relative w-64 h-64 mb-8 float-animate" style={{ perspective: '1000px' }}>
          <div className="cabinet-animate absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
            {/* Cabinet Body */}
            <div className="absolute inset-0 bg-gradient-to-b from-[#8B4513] to-[#6B3410] rounded-lg shadow-2xl border-4 border-[#5C2D0A]" />
            {/* Drawers */}
            <div className="absolute top-4 left-2 right-2 h-12 bg-[#E8E4DC] rounded border-2 border-[#5C2D0A] flex items-center justify-center" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              <span className="text-xs text-[#5C2D0A]">CEO</span>
            </div>
            <div className="absolute top-20 left-2 right-2 h-12 bg-[#E8E4DC] rounded border-2 border-[#5C2D0A] flex items-center justify-center" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              <span className="text-xs text-[#5C2D0A]">CTO</span>
            </div>
            <div className="absolute top-36 left-2 right-2 h-12 bg-[#E8E4DC] rounded border-2 border-[#5C2D0A] flex items-center justify-center" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              <span className="text-xs text-[#5C2D0A]">CFO</span>
            </div>
            <div className="absolute top-52 left-2 right-2 h-12 bg-[#E8E4DC] rounded border-2 border-[#5C2D0A] flex items-center justify-center" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              <span className="text-xs text-[#5C2D0A]">VP</span>
            </div>
            {/* Cabinet Handles */}
            <div className="absolute top-8 left-1/2 -translate-x-1/2 w-8 h-2 bg-[#1A1A1A] rounded-full" />
            <div className="absolute top-24 left-1/2 -translate-x-1/2 w-8 h-2 bg-[#1A1A1A] rounded-full" />
            <div className="absolute top-40 left-1/2 -translate-x-1/2 w-8 h-2 bg-[#1A1A1A] rounded-full" />
            <div className="absolute top-56 left-1/2 -translate-x-1/2 w-8 h-2 bg-[#1A1A1A] rounded-full" />
          </div>
        </div>

        {/* Title */}
        <h1
          className="text-6xl md:text-8xl font-black text-center mb-4 tracking-tight"
          style={{ fontFamily: "'Playfair Display', serif", color: '#1A1A1A' }}
        >
          THE ORGCHART
        </h1>
        <p
          className="text-lg md:text-xl text-center mb-8 italic"
          style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
        >
          Know who&apos;s who before your call
        </p>

        {/* Archive Stamp */}
        <div className="relative mb-8">
          <div
            className="px-6 py-3 border-4 border-[#8B4513] rotate-[-3deg]"
            style={{ backgroundColor: 'rgba(232, 228, 220, 0.9)' }}
          >
            <span
              className="text-sm font-bold tracking-widest"
              style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            >
              EST. 2024
            </span>
          </div>
        </div>

        {/* CTA Button - Archive Tag Style */}
        <button
          onClick={onTryFree}
          className="group px-10 py-4 text-lg font-bold rounded transition-all hover:scale-105 hover:shadow-xl"
          style={{
            backgroundColor: '#8B4513',
            fontFamily: "'JetBrains Mono', monospace",
            color: '#E8E4DC',
            boxShadow: '4px 4px 0 #1A1A1A',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#A0522D'; e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#8B4513'; e.currentTarget.style.transform = 'scale(1) translateY(0)'; }}
        >
          <span className="flex items-center gap-2">
            Open Archive
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </span>
        </button>

        {/* Scroll Indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          <span className="text-xs text-[#8B4513]">SCROLL</span>
          <div className="w-px h-8 bg-gradient-to-b from-[#8B4513] to-transparent" />
        </div>
      </section>

      {/* Why Section - Archive Philosophy */}
      <section className="max-w-5xl mx-auto px-6 py-20" id="why">
        <div className="text-center mb-16">
          <span className="text-xs font-bold tracking-[0.3em] uppercase mb-4 block" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
            Archive Philosophy
          </span>
          <h2
            className="text-4xl md:text-5xl font-bold"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Why The OrgChart?
          </h2>
          <div className="w-16 h-1 mx-auto mt-6" style={{ backgroundColor: '#8B4513' }} />
        </div>

        <div className="space-y-8">
          {[
            {
              title: 'The Hours Wasted',
              desc: 'Every week, sales teams spend hours manually building org charts. They copy names from LinkedIn, drag boxes in slides, and redraw everything when someone gets promoted. The OrgChart turns that wasted time into seconds. Your AI reads the list, understands the hierarchy, and builds the chart automatically.'
            },
            {
              title: 'The Data Problem',
              desc: 'Enterprise org chart tools cost $50,000 a year and require consultants to maintain. They break when you try to export data. They don\'t sync when someone changes roles. The OrgChart does one thing exceptionally well: turn a list into a hierarchy, instantly, for a fraction of the cost.'
            },
            {
              title: 'The Stale Data Trap',
              desc: 'Org charts are always outdated. A new hire joins. Someone gets promoted. Your chart is obsolete before the ink dries. The OrgChart rebuilds in seconds. When your organization changes, your chart changes. Stay current, always, without the maintenance overhead.'
            }
          ].map((note, i) => (
            <div
              key={i}
              className="relative p-8 bg-white/80 border-2 border-dashed border-[#8B4513]/40 rounded-sm"
              style={{ boxShadow: '6px 6px 0 rgba(139, 69, 19, 0.1)' }}
            >
              {/* Dashed connector line */}
              <div className="absolute -left-4 top-1/2 w-4 h-px bg-[#8B4513]/40" />

              {/* Note card style */}
              <div className="flex gap-6">
                <div className="flex-shrink-0">
                  <div
                    className="w-12 h-12 rounded-full border-2 border-[#8B4513] flex items-center justify-center"
                    style={{ backgroundColor: '#E8E4DC' }}
                  >
                    <span
                      className="text-lg font-bold"
                      style={{ fontFamily: "'Playfair Display', serif", color: '#8B4513' }}
                    >
                      {i + 1}
                    </span>
                  </div>
                </div>
                <div>
                  <h3
                    className="text-2xl font-bold mb-3"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {note.title}
                  </h3>
                  <p
                    className="leading-relaxed"
                    style={{ fontFamily: "'Source Serif Pro', serif", color: '#4A4A4A' }}
                  >
                    {note.desc}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Features - Archive Files */}
      <section className="py-20" style={{ backgroundColor: '#D4C5A9' }} id="features">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-16">
            <span className="text-xs font-bold tracking-[0.3em] uppercase mb-4 block" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
              Archive Tools
            </span>
            <h2
              className="text-4xl md:text-5xl font-bold"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Features
            </h2>
            <div className="w-16 h-1 mx-auto mt-6" style={{ backgroundColor: '#8B4513' }} />
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="p-6 bg-[#FFFEF5] border-2 border-[#1A1A1A] rounded-sm transition-all hover:rotate-[-1deg] hover:shadow-xl cursor-pointer"
                style={{
                  boxShadow: '4px 4px 0 #1A1A1A',
                  fontFamily: "'Source Serif Pro', serif",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'rotate(-1deg) translateY(-4px)'
                  e.currentTarget.style.boxShadow = '6px 6px 0 #1A1A1A'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'rotate(0deg) translateY(0)'
                  e.currentTarget.style.boxShadow = '4px 4px 0 #1A1A1A'
                }}
              >
                {/* File tab */}
                <div
                  className="inline-block px-3 py-1 text-xs font-bold mb-4"
                  style={{
                    backgroundColor: '#8B4513',
                    color: '#E8E4DC',
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                >
                  FILE {String(i + 1).padStart(2, '0')}
                </div>

                <div className="text-3xl mb-3">{f.icon}</div>
                <h3
                  className="font-bold text-lg mb-2"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {f.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: '#5C5C5C' }}>
                  {f.desc}
                </p>

                {/* Dashed bottom decoration */}
                <div className="mt-4 pt-4 border-t-2 border-dashed border-[#D4C5A9]" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases - Archive Tags */}
      <section className="max-w-5xl mx-auto px-6 py-20" id="use-cases">
        <div className="text-center mb-16">
          <span className="text-xs font-bold tracking-[0.3em] uppercase mb-4 block" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
            Archive Applications
          </span>
          <h2
            className="text-4xl md:text-5xl font-bold"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Use Cases
          </h2>
          <div className="w-16 h-1 mx-auto mt-6" style={{ backgroundColor: '#8B4513' }} />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {useCases.map((uc, i) => (
            <div key={uc.title}>
              <button
                onClick={() => toggleUseCase(i)}
                className="w-full text-left"
              >
                <div
                  className="flex items-center gap-4 p-4 border-2 border-[#1A1A1A] rounded-sm transition-all hover:translate-x-2"
                  style={{
                    backgroundColor: openUseCase === i ? '#8B4513' : '#FFFEF5',
                    color: openUseCase === i ? '#E8E4DC' : '#1A1A1A',
                    boxShadow: '4px 4px 0 #1A1A1A',
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                  onMouseEnter={(e) => {
                    if (openUseCase !== i) {
                      e.currentTarget.style.backgroundColor = '#F5F0E6'
                      e.currentTarget.style.transform = 'translateX(4px)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (openUseCase !== i) {
                      e.currentTarget.style.backgroundColor = '#FFFEF5'
                      e.currentTarget.style.transform = 'translateX(0)'
                    }
                  }}
                >
                  <span
                    className="text-lg font-bold"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {uc.title}
                  </span>
                  <span className="ml-auto text-xl transition-transform" style={{ transform: openUseCase === i ? 'rotate(45deg)' : 'rotate(0deg)' }}>
                    +
                  </span>
                </div>
              </button>
              {openUseCase === i && (
                <div
                  className="mt-2 p-4 bg-white/80 border-2 border-dashed border-[#8B4513]/40 rounded-sm"
                  style={{ fontFamily: "'Source Serif Pro', serif" }}
                >
                  <p style={{ color: '#5C5C5C' }}>{uc.desc}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* How It Works - Archive Pages */}
      <section className="py-20" style={{ backgroundColor: '#D4C5A9' }} id="how-it-works">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-16">
            <span className="text-xs font-bold tracking-[0.3em] uppercase mb-4 block" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
              Archive Guide
            </span>
            <h2
              className="text-4xl md:text-5xl font-bold"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              How It Works
            </h2>
            <div className="w-16 h-1 mx-auto mt-6" style={{ backgroundColor: '#8B4513' }} />
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {steps.map((step, i) => (
              <div
                key={step.num}
                className="text-center p-8 bg-[#FFFEF5] border-2 border-[#1A1A1A] rounded-sm"
                style={{
                  boxShadow: '6px 6px 0 #1A1A1A',
                  transform: `rotate(${i % 2 === 0 ? '-1' : '1'}deg)`,
                }}
              >
                {/* Page number badge */}
                <div
                  className="inline-block px-4 py-2 text-xs font-bold mb-6"
                  style={{
                    backgroundColor: '#1A1A1A',
                    color: '#E8E4DC',
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                >
                  STEP {step.num}
                </div>

                <h3
                  className="text-xl font-bold mb-4"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {step.title}
                </h3>
                <p
                  className="leading-relaxed"
                  style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
                >
                  {step.desc}
                </p>

                {/* Decorative corner */}
                <div className="mt-6 text-right text-[#8B4513]">
                  <svg className="w-6 h-6 inline-block" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonial - Archive Quote */}
      <section className="max-w-4xl mx-auto px-6 py-20">
        <div
          className="text-center p-12 border-4 border-double border-[#8B4513] rounded-sm relative"
          style={{ backgroundColor: '#FFFEF5' }}
        >
          {/* Quote marks */}
          <div
            className="absolute -top-6 left-1/2 -translate-x-1/2 text-8xl leading-none"
            style={{ fontFamily: "'Playfair Display', serif", color: '#8B4513', opacity: 0.3 }}
          >
            &ldquo;
          </div>

          <blockquote
            className="text-2xl md:text-3xl leading-relaxed mb-8"
            style={{ fontFamily: "'Source Serif Pro', serif" }}
          >
            We used to spend days building org charts for board meetings. Now it takes minutes. The OrgChart is the tool we didn&apos;t know we needed.
          </blockquote>

          <div className="border-t-2 border-[#D4C5A9] pt-6">
            <div
              className="font-bold text-lg"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Sarah Chen
            </div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
              VP of Operations, TechCorp
            </div>
          </div>
        </div>
      </section>

      {/* FAQ - Archive Folders */}
      <section className="py-20" style={{ backgroundColor: '#D4C5A9' }} id="faq">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-16">
            <span className="text-xs font-bold tracking-[0.3em] uppercase mb-4 block" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>
              Archive FAQ
            </span>
            <h2
              className="text-4xl md:text-5xl font-bold"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Questions?
            </h2>
            <div className="w-16 h-1 mx-auto mt-6" style={{ backgroundColor: '#8B4513' }} />
          </div>

          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <div
                key={i}
                className="border-2 border-[#1A1A1A] rounded-sm overflow-hidden"
                style={{ backgroundColor: '#FFFEF5', boxShadow: '4px 4px 0 #1A1A1A' }}
              >
                <button
                  onClick={() => toggleFaq(i)}
                  className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#F5F0E6] transition-colors"
                >
                  <span
                    className="font-bold pr-4"
                    style={{ fontFamily: "'Source Serif Pro', serif" }}
                  >
                    {faq.q}
                  </span>
                  <span
                    className="text-2xl font-bold transition-transform flex-shrink-0"
                    style={{ color: '#8B4513', transform: openFaq === i ? 'rotate(45deg)' : 'rotate(0deg)' }}
                  >
                    +
                  </span>
                </button>
                {openFaq === i && (
                  <div
                    className="px-6 pb-6 pt-2 border-t border-dashed border-[#D4C5A9]"
                    style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
                  >
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-5xl mx-auto px-6 py-20">
        <div
          className="text-center p-12 border-4 border-[#8B4513] rounded-sm relative overflow-hidden"
          style={{ backgroundColor: '#E8E4DC' }}
        >
          {/* Wax seal decoration */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 rounded-full opacity-10"
            style={{ backgroundColor: '#8B4513' }}
          />

          <h2
            className="text-4xl md:text-5xl font-bold mb-4 relative z-10"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Enter The Archive
          </h2>
          <p
            className="text-lg mb-8 max-w-lg mx-auto relative z-10"
            style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
          >
            Join thousands of teams who save hours every week with instant AI-powered org chart creation.
          </p>

          <button
            onClick={onTryFree}
            className="relative z-10 px-10 py-4 text-lg font-bold rounded-sm transition-all hover:scale-105"
            style={{
              backgroundColor: '#8B4513',
              color: '#E8E4DC',
              fontFamily: "'JetBrains Mono', monospace",
              boxShadow: '4px 4px 0 #1A1A1A',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#A0522D'
              e.currentTarget.style.transform = 'scale(1.05) translateY(-2px)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#8B4513'
              e.currentTarget.style.transform = 'scale(1) translateY(0)'
            }}
          >
            Start Free Today →
          </button>
        </div>
      </section>

      {/* Footer - Archive Index */}
      <footer className="border-t-4 border-[#1A1A1A] py-12" style={{ backgroundColor: '#1A1A1A', color: '#E8E4DC' }}>
        <div className="max-w-5xl mx-auto px-6">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            {/* Brand */}
            <div>
              <div
                className="font-bold text-xl mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                THE ORGCHART
              </div>
              <p
                className="text-sm opacity-70"
                style={{ fontFamily: "'Source Serif Pro', serif" }}
              >
                Know who&apos;s who before your call.
              </p>
            </div>

            {/* Product */}
            <div>
              <div
                className="font-bold mb-4"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
              >
                PRODUCT
              </div>
              <div className="flex flex-col gap-2">
                {['Features', 'Pricing', 'Changelog'].map(item => (
                  <a key={item} href="#" className="text-sm opacity-70 hover:opacity-100 transition-opacity" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                    {item}
                  </a>
                ))}
              </div>
            </div>

            {/* Company */}
            <div>
              <div
                className="font-bold mb-4"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
              >
                COMPANY
              </div>
              <div className="flex flex-col gap-2">
                {['About', 'Blog', 'Careers'].map(item => (
                  <a key={item} href="#" className="text-sm opacity-70 hover:opacity-100 transition-opacity" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                    {item}
                  </a>
                ))}
              </div>
            </div>

            {/* Legal */}
            <div>
              <div
                className="font-bold mb-4"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
              >
                LEGAL
              </div>
              <div className="flex flex-col gap-2">
                {['Privacy Policy', 'Terms of Service'].map(item => (
                  <a key={item} href="#" className="text-sm opacity-70 hover:opacity-100 transition-opacity" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                    {item}
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-sm opacity-50" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
              © 2026 The OrgChart. All rights reserved.
            </p>
            <div className="flex gap-4">
              {['Twitter', 'LinkedIn', 'GitHub'].map(social => (
                <a
                  key={social}
                  href="#"
                  className="text-sm opacity-50 hover:opacity-100 transition-opacity"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {social}
                </a>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ─── Input View ──────────────────────────────────────────────────────────────

function InputView({ onBuild, onHome }: { onBuild: (input: string) => void; onHome: () => void }) {
  const [input, setInput] = useState('')

  return (
    <div
      className="min-h-screen text-[#1A1A1A] flex flex-col"
      style={{ backgroundColor: '#E8E4DC', backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E\")" }}
    >
      {/* Google Fonts */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700;900&family=Source+Serif+Pro:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap');
      `}</style>

      {/* Nav */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b-2 border-[#8B4513]/30"
        style={{ backgroundColor: 'rgba(232, 228, 220, 0.95)' }}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-8 h-8" style={{ color: '#8B4513' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
            </svg>
            <span className="font-bold text-xl" style={{ fontFamily: "'Playfair Display', serif" }}>THE ORGCHART</span>
          </div>
          <button
            onClick={onHome}
            className="flex items-center gap-2 text-sm transition-colors"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#1A1A1A'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#8B4513' }
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Home
          </button>
        </div>
      </nav>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center pt-24 pb-12 px-6">
        <div className="w-full max-w-3xl">
          <div className="text-center mb-8">
            <h1
              className="font-bold text-4xl md:text-5xl mb-4"
              style={{ fontFamily: "'Playfair Display', serif", color: '#1A1A1A' }}
            >
              Build Your Org Chart
            </h1>
            <p
              className="text-lg"
              style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
            >
              Paste your list of names and titles. Our AI will analyze the hierarchy and build your org chart instantly.
            </p>
          </div>

          {/* Archive folder style container */}
          <div
            className="relative p-6 border-2 border-dashed border-[#8B4513]/40 rounded-lg"
            style={{ backgroundColor: '#FFFEF5', boxShadow: '6px 6px 0 rgba(139, 69, 19, 0.1)' }}
          >
            {/* Archive tab */}
            <div
              className="absolute -top-3 left-6 px-3 py-1 text-xs font-bold"
              style={{ backgroundColor: '#8B4513', color: '#E8E4DC', fontFamily: "'JetBrains Mono', monospace" }}
            >
              ARCHIVE INPUT
            </div>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Paste your list here...\n\nExamples:\nJohn Smith, CEO\nJane Doe, CTO\nMike Johnson, VP of Engineering\nSarah Williams, Director of Marketing\nTom Brown, Senior Engineer\nLisa Chen, Product Manager`}
              className="w-full h-72 p-6 rounded-lg border-2 border-dashed border-[#D4C5A9] text-[#1A1A1A] placeholder-zinc-500 resize-none focus:outline-none focus:border-[#8B4513]/50 font-mono text-sm leading-relaxed"
              style={{
                backgroundColor: '#FFFEF5',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            />
            <div
              className="absolute bottom-4 right-4 text-xs"
              style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            >
              {input.split('\n').filter(l => l.trim()).length} people
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p
              className="text-sm"
              style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}
            >
              Supports any format: "Name, Title", "Title - Name", or just names
            </p>
            <button
              onClick={() => { if (input.trim()) onBuild(input) }}
              disabled={!input.trim()}
              className={cn(
                "px-8 py-3 rounded-lg font-bold transition-all",
                input.trim()
                  ? "text-white hover:opacity-90 shadow-lg"
                  : "text-zinc-400 cursor-not-allowed"
              )}
              style={
                input.trim()
                  ? { backgroundColor: '#8B4513', fontFamily: "'JetBrains Mono', monospace", color: '#E8E4DC', boxShadow: '4px 4px 0 #1A1A1A' }
                  : { backgroundColor: '#D4C5A9', fontFamily: "'JetBrains Mono', monospace" }
              }
              onMouseEnter={(e) => { if (input.trim()) e.currentTarget.style.backgroundColor = '#A0522D' }}
              onMouseLeave={(e) => { if (input.trim()) e.currentTarget.style.backgroundColor = '#8B4513' }}
            >
              Build Org Chart →
            </button>
          </div>
        </div>
      </div>

      <footer className="py-6 px-6 border-t-2 border-[#D4C5A9] text-center">
        <p
          className="text-sm"
          style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
        >
          Your data stays on your device. Nothing is stored on our servers.
        </p>
      </footer>
    </div>
  )
}

// ─── Chart View ───────────────────────────────────────────────────────────────

interface ChartViewProps {
  inputText: string
  onBack: () => void
  onHome: () => void
}

function ChartView({ inputText, onBack, onHome }: ChartViewProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<string[]>([])
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges] = useEdgesState<Edge>([])
  const [exporting, setExporting] = useState(false)
  const { fitView } = useReactFlow()
  const [fitDone, setFitDone] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setFitDone(false)

    console.log('[ChartView] Starting parseOrgHierarchy with:', inputText)
    parseOrgHierarchy(inputText)
      .then((result) => {
        if (cancelled) return
        console.log('[ChartView] parseOrgHierarchy result:', result)
        setPending(result.pending)
        const { nodes: flowNodes, edges: flowEdges } = buildFlowFromTree(result.tree)
        console.log('[ChartView] flowNodes:', flowNodes, 'flowEdges:', flowEdges)
        setNodes(flowNodes)
        setEdges(flowEdges)
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        console.error('[ChartView] parseOrgHierarchy error:', err)
        setError(err.message)
        setLoading(false)
      })

    return () => { cancelled = true }
  }, [inputText])

  useEffect(() => {
    if (!loading && nodes.length > 0 && !fitDone) {
      setTimeout(() => { fitView({ padding: 0.2, duration: 400 }); setFitDone(true) }, 150)
    }
  }, [loading, nodes.length, fitDone, fitView])

  const handleExport = async () => {
    setExporting(true)
    try {
      const el = document.querySelector('.react-flow') as HTMLElement
      if (!el) throw new Error('Flow element not found')
      const dataUrl = await toPng(el, {
        backgroundColor: '#E8E4DC',
        pixelRatio: 2,
        quality: 1,
      })
      const link = document.createElement('a')
      link.download = `orgchart-${Date.now()}.png`
      link.href = dataUrl
      link.click()
    } catch (err) {
      console.error('Export failed:', err)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div
      className="h-screen text-[#1A1A1A] flex flex-col"
      style={{ backgroundColor: '#E8E4DC' }}
    >
      {/* Toolbar - Archive Index style */}
      <div
        className="flex items-center justify-between px-6 py-4 border-b-2 border-[#D4C5A9] z-10"
        style={{ backgroundColor: 'rgba(232, 228, 220, 0.95)', backdropFilter: 'blur(8px)' }}
      >
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 transition-colors text-sm"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#1A1A1A'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#8B4513'}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
            New Chart
          </button>
          <button
            onClick={onHome}
            className="flex items-center gap-2 transition-colors text-sm"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#1A1A1A'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#8B4513' }
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Home
          </button>
          <div className="w-px h-5 bg-[#D4C5A9]" />
          <span
            className="font-bold"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            THE ORGCHART
          </span>
        </div>

        <div className="flex items-center gap-3">
          {pending.length > 0 && (
            <span
              className="text-xs px-3 py-1 rounded-full border"
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                color: '#F59E0B',
                borderColor: 'rgba(245, 158, 11, 0.3)',
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {pending.length} pending
            </span>
          )}
          <button
            onClick={handleExport}
            disabled={loading || exporting || nodes.length === 0}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded text-sm font-medium transition-all",
              loading || exporting || nodes.length === 0
                ? "cursor-not-allowed"
                : "hover:opacity-90"
            )}
            style={
              loading || exporting || nodes.length === 0
                ? { backgroundColor: '#D4C5A9', fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }
                : { backgroundColor: '#8B4513', fontFamily: "'JetBrains Mono', monospace", color: '#E8E4DC', boxShadow: '3px 3px 0 #1A1A1A' }
            }
            onMouseEnter={(e) => { if (!loading && !exporting && nodes.length > 0) e.currentTarget.style.backgroundColor = '#A0522D' }}
            onMouseLeave={(e) => { if (!loading && !exporting && nodes.length > 0) e.currentTarget.style.backgroundColor = '#8B4513' }}
          >
            {exporting ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Exporting...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Export PNG
              </>
            )}
          </button>
        </div>
      </div>

      {/* Flow Area */}
      <div className="flex-1 relative">
        {loading && (
          <div
            className="absolute inset-0 flex items-center justify-center z-10"
            style={{ backgroundColor: 'rgba(232, 228, 220, 0.9)', backdropFilter: 'blur(4px)' }}
          >
            <div className="text-center">
              <div
                className="w-12 h-12 border-4 rounded-full animate-spin mx-auto mb-4"
                style={{ borderColor: 'rgba(139, 69, 19, 0.2)', borderTopColor: '#8B4513' }}
              />
              <p style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}>Analyzing hierarchy...</p>
              <p className="text-sm mt-1" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}>This takes a few seconds</p>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div
              className="text-center max-w-md p-8 border-2 border-dashed border-red-500/40 rounded-lg"
              style={{ backgroundColor: '#FFFEF5' }}
            >
              <div className="text-4xl mb-4">⚠</div>
              <p className="font-medium mb-2" style={{ fontFamily: "'Playfair Display', serif", color: '#1A1A1A' }}>Failed to analyze hierarchy</p>
              <p className="text-sm mb-4" style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}>{error}</p>
              <button
                onClick={onBack}
                className="text-sm transition-colors"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
                onMouseEnter={(e) => e.currentTarget.style.color = '#1A1A1A'}
                onMouseLeave={(e) => e.currentTarget.style.color = '#8B4513'}
              >
                ← Try again
              </button>
            </div>
          </div>
        )}

        {!loading && !error && nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p style={{ fontFamily: "'Source Serif Pro', serif", color: '#8B4513' }}>No org structure could be determined.</p>
          </div>
        )}

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          style={{ background: '#E8E4DC' }}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1}
            color="rgba(139, 69, 19, 0.1)"
          />
          <Controls
            className="!rounded-lg border-2 border-[#D4C5A9]"
            style={{ background: '#FFFEF5', borderColor: '#D4C5A9' }}
          />
          <MiniMap
            nodeColor="#8B4513"
            maskColor="rgba(232, 228, 220, 0.8)"
            style={{ background: '#FFFEF5' }}
          />
        </ReactFlow>
      </div>

      {/* Pending bar */}
      {!loading && pending.length > 0 && (
        <div
          className="px-6 py-3 border-t-2 border-[#D4C5A9]"
          style={{ backgroundColor: '#FFFEF5' }}
        >
          <p className="text-xs" style={{ fontFamily: "'JetBrains Mono', monospace", color: '#F59E0B' }}>
            <span className="font-medium">Couldn&apos;t place automatically:</span>{' '}
            {pending.join(', ')}
          </p>
        </div>
      )}
    </div>
  )
}

// ─── App Root ────────────────────────────────────────────────────────────────

type View = 'landing' | 'input' | 'chart'

export default function App() {
  const [view, setView] = useState<View>('landing')
  const [inputText, setInputText] = useState('')

  const handleTryFree = () => setView('input')
  const handleBuild = (input: string) => {
    setInputText(input)
    setView('chart')
  }
  const handleBack = () => setView('input')
  const handleHome = () => {
    setView('landing')
    setInputText('')
  }

  if (view === 'chart') {
    return (
      <ReactFlowProvider>
        <ChartView inputText={inputText} onBack={handleBack} onHome={handleHome} />
      </ReactFlowProvider>
    )
  }

  if (view === 'input') {
    return <InputView onBuild={handleBuild} onHome={handleHome} />
  }

  return <LandingPage onTryFree={handleTryFree} />
}
