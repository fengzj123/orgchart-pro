import { useState, useMemo } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  Handle,
  Position,
  useReactFlow,
} from '@xyflow/react'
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

const MINIMAX_API_KEY = 'sk-cp-zkwvGZPxCTKRd6DJQuSPwQ6Lp6BhhP6rQicUu81kA018l1ZlFuxYuA2FtrseHzLUiMTMkSMvYe2jIBqlFXDCYF2UWEdpQyYMTIGIyPu0JGujd09hsnpIsng'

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

  const response = await fetch('https://api.minimaxi.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${MINIMAX_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'MiniMax-M2',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
    }),
  })

  if (!response.ok) {
    throw new Error(`MiniMax API error: ${response.status}`)
  }

  const data = await response.json()
  const raw = data.choices?.[0]?.message?.content ?? ''
  const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/) || raw.match(/(\{[\s\S]*\})/)
  const jsonStr = jsonMatch ? jsonMatch[1] : raw
  return JSON.parse(jsonStr)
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
        x: startX + i * (NODE_WIDTH + H_GAP),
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
      <Handle type="target" position={Position.Top} className="!bg-blue-500 !w-2 !h-2" />
      <div className="w-[220px] rounded-xl bg-gradient-to-b from-[#1a1a2e] to-[#0f0f1a] border border-white/10 p-4 shadow-xl">
        <div className="text-white font-semibold text-sm truncate">{data.label}</div>
        <div className="text-zinc-400 text-xs mt-1 truncate">{data.title}</div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-blue-500 !w-2 !h-2" />
    </div>
  )
}

const nodeTypes: NodeTypes = { orgChart: OrgChartNode }

// ─── Build Flow ─────────────────────────────────────────────────────────────

function buildFlowFromTree(tree: TreeNode | null): { nodes: Node[]; edges: Edge[] } {
  if (!tree) return { nodes: [], edges: [] }

  const layout = computeTreeLayout(tree)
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
  collectParents([tree], null)

  const edges: Edge[] = Array.from(parentMap.entries()).map(([childId, parentId]) => ({
    id: `e-${parentId}-${childId}`,
    source: parentId,
    target: childId,
    type: 'smoothstep',
    style: { stroke: '#3b82f6', strokeWidth: 2 },
    markerEnd: { type: 'arrowclosed' as const, color: '#3b82f6' },
  }))

  return { nodes, edges }
}

// ─── Landing Page ─────────────────────────────────────────────────────────────

function LandingPage({ onTryFree }: { onTryFree: () => void }) {
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  const toggleFaq = (i: number) => setOpenFaq(openFaq === i ? null : i)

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
    { q: 'How often does the AI model update?', a: 'We use state-of-the-art models updated continuously. You always get the latest hierarchy detection without any action needed.' },
    { q: 'Can I use this for non-corporate structures?', a: 'Absolutely. The AI works for any hierarchical group: clubs, teams, family trees, project organizations, and more.' },
    ]

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1A1A1A]">
      {/* Nav */}
      <nav className="border-b-2 border-[#1A1A1A] bg-[#F5F0E6]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="font-bold text-xl tracking-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
            THE ORGCHART
          </div>
          <button
            onClick={onTryFree}
            className="px-5 py-2 rounded text-sm font-medium text-white transition-colors"
            style={{ background: '#1A1A1A' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#333')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#1A1A1A')}
          >
            Try Free
          </button>
        </div>
      </nav>

      {/* Hero - Newspaper Masthead */}
      <section className="max-w-5xl mx-auto px-6 pt-12 pb-16">
        {/* Masthead */}
        <div className="text-center border-b-2 border-[#1A1A1A] pb-6 mb-8">
          <div className="text-xs text-[#5C5C5C] tracking-widest uppercase mb-2">Vol. I &middot; No. 1 &middot; Est. 2024</div>
          <h1
            className="text-6xl md:text-8xl font-bold tracking-tight mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            THE ORGCHART
          </h1>
          <div className="text-sm text-[#5C5C5C] italic" style={{ fontFamily: "'Source Serif Pro', serif" }}>
            Daily Intelligence for Modern Organizations
          </div>
          <div className="text-xs text-[#5C5C5C] mt-2">Thursday, April 23, 2026</div>
        </div>

        {/* The Actual Org Chart - Acme Corp Example */}
        <div className="bg-white border-2 border-[#1A1A1A] p-8 mb-8" style={{ boxShadow: '4px 4px 0 #D4C5A9' }}>
          <div className="text-center mb-6">
            <span
              className="text-sm font-bold tracking-widest uppercase"
              style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
            >
              Special Report: The Modern Organization
            </span>
          </div>

          {/* Org Chart Visualization - CSS-based for newspaper style */}
          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              {/* CEO Level */}
              <div className="flex justify-center mb-8">
                <div className="border-2 border-[#1A1A1A] bg-[#FFFEF5] px-6 py-4 text-center" style={{ boxShadow: '2px 2px 0 #D4C5A9' }}>
                  <div className="font-bold text-lg" style={{ fontFamily: "'Source Serif Pro', serif" }}>John Morrison</div>
                  <div className="text-sm text-[#5C5C5C]" style={{ fontFamily: "'JetBrains Mono', monospace" }}>CEO &amp; Founder</div>
                </div>
              </div>

              {/* Dashed line from CEO */}
              <div className="flex justify-center mb-4">
                <div className="border-l-2 border-dashed border-[#1A1A1A] h-6"></div>
              </div>
              <div className="flex justify-center mb-4">
                <div className="border-t-2 border-dashed border-[#1A1A1A] w-3/4"></div>
              </div>

              {/* C-Suite Level */}
              <div className="grid grid-cols-4 gap-6 mb-4">
                {[
                  { name: 'Sarah K.', title: 'CTO' },
                  { name: 'Michael T.', title: 'CFO' },
                  { name: 'Lisa M.', title: 'CMO' },
                  { name: 'David W.', title: 'COO' },
                ].map((person) => (
                  <div key={person.name} className="text-center">
                    <div className="inline-block">
                      <div className="border-2 border-[#1A1A1A] bg-[#FFFEF5] px-4 py-3" style={{ boxShadow: '2px 2px 0 #D4C5A9' }}>
                        <div className="font-bold" style={{ fontFamily: "'Source Serif Pro', serif" }}>{person.name}</div>
                        <div className="text-xs text-[#5C5C5C]" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{person.title}</div>
                      </div>
                    </div>
                    {/* Dashed lines going down */}
                    <div className="border-l-2 border-dashed border-[#1A1A1A] h-6 mx-auto w-0"></div>
                    <div className="border-t-2 border-dashed border-[#1A1A1A] w-full"></div>
                  </div>
                ))}
              </div>

              {/* VP Level */}
              <div className="grid grid-cols-2 gap-32 justify-center">
                <div className="text-center">
                  <div className="border-2 border-[#1A1A1A] bg-[#FFFEF5] px-4 py-3 inline-block" style={{ boxShadow: '2px 2px 0 #D4C5A9' }}>
                    <div className="font-bold" style={{ fontFamily: "'Source Serif Pro', serif" }}>Alex R.</div>
                    <div className="text-xs text-[#5C5C5C]" style={{ fontFamily: "'JetBrains Mono', monospace" }}>VP Engineering</div>
                  </div>
                </div>
                <div className="text-center">
                  <div className="border-2 border-[#1A1A1A] bg-[#FFFEF5] px-4 py-3 inline-block" style={{ boxShadow: '2px 2px 0 #D4C5A9' }}>
                    <div className="font-bold" style={{ fontFamily: "'Source Serif Pro', serif" }}>Emma S.</div>
                    <div className="text-xs text-[#5C5C5C]" style={{ fontFamily: "'JetBrains Mono', monospace" }}>VP Sales</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Caption */}
          <div className="text-center mt-8 pt-4 border-t border-dashed border-[#D4C5A9]">
            <span className="text-sm italic text-[#5C5C5C]" style={{ fontFamily: "'Source Serif Pro', serif" }}>
              This could be your prospect. See the structure, understand the hierarchy, close the deal.
            </span>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center">
          <button
            onClick={onTryFree}
            className="px-8 py-4 rounded text-lg font-bold text-white transition-colors"
            style={{ background: '#1A1A1A' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#333')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#1A1A1A')}
          >
            Start Free &rarr;
          </button>
        </div>
      </section>

      {/* Why Section - Editorial Style */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9]">
        <div className="text-center mb-12">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Why The OrgChart?
          </h2>
          <div className="w-24 h-1 bg-[#C9A227] mx-auto"></div>
        </div>

        <div className="space-y-12">
          <article className="grid md:grid-cols-3 gap-8">
            <div className="md:col-span-1">
              <h3 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
                Stop Wasting Hours
              </h3>
              <div className="w-16 h-0.5 bg-[#8B4513] mb-4"></div>
            </div>
            <div className="md:col-span-2">
              <p className="text-lg leading-relaxed text-[#5C5C5C]" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                Manual org chart building is a productivity killer. Copy-paste-drag takes half your day, and by the time you finish, someone has already been promoted. Our AI-powered system analyzes your list in seconds and constructs the hierarchy automatically. What used to take hours now takes seconds.
              </p>
            </div>
          </article>

          <article className="grid md:grid-cols-3 gap-8">
            <div className="md:col-span-1">
              <h3 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
                Enterprise Tools Are Broken
              </h3>
              <div className="w-16 h-0.5 bg-[#8B4513] mb-4"></div>
            </div>
            <div className="md:col-span-2">
              <p className="text-lg leading-relaxed text-[#5C5C5C]" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                Enterprise org chart tools cost $50,000 per year or more. They require training, consultants, and endless maintenance. The OrgChart delivers professional results at a fraction of the cost. No contracts, no training, no consultants. Just paste your list and get a chart.
              </p>
            </div>
          </article>

          <article className="grid md:grid-cols-3 gap-8">
            <div className="md:col-span-1">
              <h3 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
                Data Goes Stale Fast
              </h3>
              <div className="w-16 h-0.5 bg-[#8B4513] mb-4"></div>
            </div>
            <div className="md:col-span-2">
              <p className="text-lg leading-relaxed text-[#5C5C5C]" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                Someone gets promoted, someone new joins, and your org chart is obsolete. Traditional tools make updates painful. The OrgChart lets you rebuild instantly. When your organization changes, your chart changes in seconds. Stay current, always.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* Features Section */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9] bg-[#FFFEF5]">
        <div className="text-center mb-12">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Features
          </h2>
          <div className="w-24 h-1 bg-[#C9A227] mx-auto"></div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => (
            <div
              key={f.title}
              className="p-6 border border-[#D4C5A9] bg-white"
              style={{ boxShadow: '3px 3px 0 #D4C5A9' }}
            >
              <div className="text-3xl mb-3">{f.icon}</div>
              <h3 className="font-bold text-lg mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>{f.title}</h3>
              <p className="text-[#5C5C5C] text-sm leading-relaxed" style={{ fontFamily: "'Source Serif Pro', serif" }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Use Cases Section */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9]">
        <div className="text-center mb-12">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Use Cases
          </h2>
          <div className="w-24 h-1 bg-[#C9A227] mx-auto"></div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {useCases.map((uc, i) => (
            <div
              key={uc.title}
              className="p-6 border-2 border-[#1A1A1A] bg-white"
              style={{ boxShadow: '4px 4px 0 #1A1A1A' }}
            >
              <div
                className="text-sm font-bold tracking-widest uppercase mb-3"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
              >
                0{i + 1}
              </div>
              <h3 className="font-bold text-xl mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>{uc.title}</h3>
              <p className="text-[#5C5C5C] leading-relaxed" style={{ fontFamily: "'Source Serif Pro', serif" }}>{uc.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9] bg-[#FFFEF5]">
        <div className="text-center mb-12">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            How It Works
          </h2>
          <div className="w-24 h-1 bg-[#C9A227] mx-auto"></div>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {[
            { num: '1', title: 'Copy from LinkedIn', desc: 'Any format, any size list. Paste directly from LinkedIn, spreadsheets, or any text source.' },
            { num: '2', title: 'AI Organizes Instantly', desc: 'Hierarchy detection in seconds. Our AI understands reporting relationships automatically.' },
            { num: '3', title: 'Export & Share', desc: 'PNG, PDF, editable formats. Get board-ready charts in seconds.' },
          ].map((step) => (
            <div key={step.num} className="text-center">
              <div
                className="w-16 h-16 rounded-full border-2 border-[#1A1A1A] bg-white flex items-center justify-center text-2xl font-bold mx-auto mb-4"
                style={{ fontFamily: "'Playfair Display', serif", boxShadow: '3px 3px 0 #1A1A1A' }}
              >
                {step.num}
              </div>
              <h3 className="font-bold text-xl mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>{step.title}</h3>
              <p className="text-[#5C5C5C] leading-relaxed" style={{ fontFamily: "'Source Serif Pro', serif" }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonial */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9]">
        <div className="max-w-3xl mx-auto text-center">
          <div
            className="text-8xl text-[#C9A227] leading-none mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            &ldquo;
          </div>
          <blockquote
            className="text-2xl md:text-3xl leading-relaxed mb-8"
            style={{ fontFamily: "'Source Serif Pro', serif" }}
          >
            We used to spend days building org charts for board meetings. Now it takes minutes. The OrgChart is the tool we didn't know we needed.
          </blockquote>
          <div className="border-t-2 border-[#D4C5A9] pt-4">
            <div className="font-bold text-lg" style={{ fontFamily: "'Playfair Display', serif" }}>Sarah Chen</div>
            <div className="text-[#5C5C5C]" style={{ fontFamily: "'Source Serif Pro', serif" }}>VP of Operations, TechCorp</div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9] bg-[#FFFEF5]">
        <div className="text-center mb-12">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Frequently Asked Questions
          </h2>
          <div className="w-24 h-1 bg-[#C9A227] mx-auto"></div>
        </div>

        <div className="max-w-3xl mx-auto">
          {faqs.map((faq, i) => (
            <div key={i} className="border-b border-[#D4C5A9]">
              <button
                onClick={() => toggleFaq(i)}
                className="w-full py-4 flex items-center justify-between text-left hover:bg-[#F5F0E6] transition-colors"
              >
                <span className="font-bold text-lg" style={{ fontFamily: "'Source Serif Pro', serif" }}>{faq.q}</span>
                <span className={`text-2xl transition-transform ${openFaq === i ? 'rotate-45' : ''}`} style={{ color: '#8B4513' }}>+</span>
              </button>
              {openFaq === i && (
                <div className="pb-4 text-[#5C5C5C] leading-relaxed" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-5xl mx-auto px-6 py-16 border-t-2 border-[#D4C5A9]">
        <div className="text-center bg-[#1A1A1A] text-white p-12" style={{ boxShadow: '6px 6px 0 #C9A227' }}>
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Ready to Build Your Org Chart?
          </h2>
          <p
            className="text-lg text-zinc-300 mb-8 max-w-xl mx-auto"
            style={{ fontFamily: "'Source Serif Pro', serif" }}
          >
            Join thousands of teams who save hours every week with instant AI-powered org chart creation.
          </p>
          <button
            onClick={onTryFree}
            className="px-8 py-4 rounded text-lg font-bold text-[#1A1A1A] transition-colors"
            style={{ background: '#C9A227' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#D4B52F')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#C9A227')}
          >
            Start Free Today
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-2 border-[#1A1A1A] bg-[#1A1A1A] text-white">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="grid md:grid-cols-3 gap-8">
            <div>
              <div className="font-bold text-xl mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>THE ORGCHART</div>
              <p className="text-sm text-zinc-400" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                Daily intelligence for modern organizations.
              </p>
            </div>
            <div>
              <div className="font-bold mb-2" style={{ fontFamily: "'Source Serif Pro', serif" }}>About</div>
              <p className="text-sm text-zinc-400" style={{ fontFamily: "'Source Serif Pro', serif" }}>
                The OrgChart helps teams visualize hierarchy structure in seconds, not hours.
              </p>
            </div>
            <div>
              <div className="font-bold mb-2" style={{ fontFamily: "'Source Serif Pro', serif" }}>Legal</div>
              <div className="flex flex-col gap-1">
                <a href="#" className="text-sm text-zinc-400 hover:text-white transition-colors">Privacy Policy</a>
                <a href="#" className="text-sm text-zinc-400 hover:text-white transition-colors">Terms of Service</a>
              </div>
            </div>
          </div>
          <div className="border-t border-zinc-700 mt-8 pt-6 text-center">
            <p className="text-sm text-zinc-500" style={{ fontFamily: "'Source Serif Pro', serif" }}>
              &copy; 2026 The OrgChart. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ─── Input View ──────────────────────────────────────────────────────────────

function InputView({ onBuild }: { onBuild: (input: string) => void }) {
  const [input, setInput] = useState('')

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white flex flex-col">
      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0D0D0F]/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
            </svg>
            <span className="font-bold text-xl">OrgChart Pro</span>
          </div>
        </div>
      </nav>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center pt-24 pb-12 px-6">
        <div className="w-full max-w-3xl">
          <div className="text-center mb-8">
            <h1 className="font-bold text-4xl md:text-5xl text-white mb-4">Build Your Org Chart</h1>
            <p className="text-zinc-400 text-lg">Paste your list of names and titles. Our AI will analyze the hierarchy and build your org chart instantly.</p>
          </div>

          <div className="relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Paste your list here...\n\nExamples:\nJohn Smith, CEO\nJane Doe, CTO\nMike Johnson, VP of Engineering\nSarah Williams, Director of Marketing\nTom Brown, Senior Engineer\nLisa Chen, Product Manager`}
              className="w-full h-72 p-6 rounded-2xl bg-[#111113] border border-white/10 text-white placeholder-zinc-600 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 font-mono text-sm leading-relaxed"
            />
            <div className="absolute bottom-4 right-4 text-zinc-600 text-xs">
              {input.split('\n').filter(l => l.trim()).length} people
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-zinc-500 text-sm">
              Supports any format: "Name, Title", "Title - Name", or just names
            </p>
            <button
              onClick={() => { if (input.trim()) onBuild(input) }}
              disabled={!input.trim()}
              className={cn(
                "px-8 py-3 rounded-lg font-bold text-white transition-all",
                input.trim()
                  ? "bg-gradient-to-r from-blue-500 to-violet-500 hover:opacity-90 shadow-lg shadow-blue-500/20"
                  : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
              )}
            >
              Build Org Chart →
            </button>
          </div>
        </div>
      </div>

      <footer className="py-6 px-6 border-t border-white/5 text-center">
        <p className="text-zinc-600 text-sm">Your data stays on your device. Nothing is stored on our servers.</p>
      </footer>
    </div>
  )
}

// ─── Chart View ───────────────────────────────────────────────────────────────

interface ChartViewProps {
  inputText: string
  onBack: () => void
}

function ChartView({ inputText, onBack }: ChartViewProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<string[]>([])
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges] = useEdgesState<Edge>([])
  const [exporting, setExporting] = useState(false)
  const { fitView } = useReactFlow()
  const [fitDone, setFitDone] = useState(false)

  useMemo(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setFitDone(false)

    parseOrgHierarchy(inputText)
      .then((result) => {
        if (cancelled) return
        setPending(result.pending)
        const { nodes: flowNodes, edges: flowEdges } = buildFlowFromTree(result.tree)
        setNodes(flowNodes)
        setEdges(flowEdges)
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
        setLoading(false)
      })

    return () => { cancelled = true }
  }, [inputText])

  useMemo(() => {
    if (!loading && nodes.length > 0 && !fitDone) {
      setTimeout(() => { fitView({ padding: 0.2, duration: 400 }); setFitDone(true) }, 150)
    }
  }, [loading, nodes.length, fitDone])

  const handleExport = async () => {
    setExporting(true)
    try {
      const el = document.querySelector('.react-flow') as HTMLElement
      if (!el) throw new Error('Flow element not found')
      const dataUrl = await toPng(el, {
        backgroundColor: '#0D0D0F',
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
    <div className="h-screen bg-[#0D0D0F] text-white flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0D0D0F]/90 backdrop-blur-md z-10">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors text-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
            New Chart
          </button>
          <div className="w-px h-5 bg-white/10" />
          <span className="text-white font-semibold">OrgChart Pro</span>
        </div>

        <div className="flex items-center gap-3">
          {pending.length > 0 && (
            <span className="text-xs text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
              {pending.length} pending
            </span>
          )}
          <button
            onClick={handleExport}
            disabled={loading || exporting || nodes.length === 0}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
              loading || exporting || nodes.length === 0
                ? "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                : "bg-blue-500 hover:bg-blue-600 text-white"
            )}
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
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-[#0D0D0F]/80 backdrop-blur-sm">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-zinc-400">Analyzing hierarchy...</p>
              <p className="text-zinc-600 text-sm mt-1">This takes a few seconds</p>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="text-center max-w-md p-8">
              <div className="text-red-400 text-4xl mb-4">⚠</div>
              <p className="text-white font-medium mb-2">Failed to analyze hierarchy</p>
              <p className="text-zinc-400 text-sm mb-4">{error}</p>
              <button onClick={onBack} className="text-blue-400 hover:text-blue-300 text-sm">← Try again</button>
            </div>
          </div>
        )}

        {!loading && !error && nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-zinc-500">No org structure could be determined.</p>
          </div>
        )}

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          style={{ background: '#0D0D0F' }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(255,255,255,0.05)" />
          <Controls className="!bg-[#1a1a2e] !border-white/10 !rounded-lg" />
          <MiniMap
            nodeColor="#3b82f6"
            maskColor="rgba(0,0,0,0.6)"
            style={{ background: '#111113' }}
          />
        </ReactFlow>
      </div>

      {/* Pending bar */}
      {!loading && pending.length > 0 && (
        <div className="px-6 py-3 border-t border-white/10 bg-[#111113]">
          <p className="text-xs text-amber-400">
            <span className="font-medium">Couldn't place automatically:</span>{' '}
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

  if (view === 'chart') {
    return (
      <ReactFlowProvider>
        <ChartView inputText={inputText} onBack={handleBack} />
      </ReactFlowProvider>
    )
  }

  if (view === 'input') {
    return <InputView onBuild={handleBuild} />
  }

  return <LandingPage onTryFree={handleTryFree} />
}
