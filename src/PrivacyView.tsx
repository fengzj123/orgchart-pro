// ─── Privacy Policy View ─────────────────────────────────────────────────────

export default function PrivacyView({ onBack }: { onBack: () => void }) {
  return (
    <div
      className="min-h-screen text-[#1A1A1A] flex flex-col"
      style={{
        backgroundColor: '#E8E4DC',
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E\")"
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700;900&family=Source+Serif+Pro:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap');
      `}</style>

      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b-2 border-[#8B4513]/30"
        style={{ backgroundColor: 'rgba(232, 228, 220, 0.95)' }}
      >
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="font-bold text-xl" style={{ fontFamily: "'Playfair Display', serif" }}>THE ORGCHART</span>
          <button
            onClick={onBack}
            className="text-sm transition-colors"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: '#8B4513' }}
          >
            ← Back
          </button>
        </div>
      </nav>

      <div className="flex-1 pt-24 pb-12 px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-4xl font-bold mb-8" style={{ fontFamily: "'Playfair Display', serif" }}>Privacy Policy</h1>
          <div style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}>
            <p style={{ marginBottom: 16 }}>Last updated: April 24, 2026</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>1. Information We Collect</h2>
            <p style={{ marginBottom: 16 }}>The OrgChart is designed with privacy as a core principle. We do not collect, store, or process any personal data from our users. All data analysis happens entirely in your browser.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>2. How We Use Information</h2>
            <p style={{ marginBottom: 16 }}>Since we collect no data, we do not use any personal information. The org chart data you input is processed locally and never transmitted to our servers.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>3. Data Storage</h2>
            <p style={{ marginBottom: 16 }}>We do not store any data on our servers. Your input data remains in your browser and is not saved, logged, or shared with anyone.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>4. Third-Party Services</h2>
            <p style={{ marginBottom: 16 }}>We use a third-party AI service (Alibaba Cloud Qwen) to analyze org chart hierarchy. This service processes your input text only for the purpose of generating the chart. We do not share your data with any advertising networks or analytics providers.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>5. Cookies</h2>
            <p style={{ marginBottom: 16 }}>We do not use cookies or any other tracking technologies.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>6. Contact</h2>
            <p>For any questions about this Privacy Policy, please contact us at privacy@orgchart.example.</p>
          </div>
        </div>
      </div>
    </div>
  )
}