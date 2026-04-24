// ─── Terms of Service View ───────────────────────────────────────────────────

export default function TermsView({ onBack }: { onBack: () => void }) {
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
          <h1 className="text-4xl font-bold mb-8" style={{ fontFamily: "'Playfair Display', serif" }}>Terms of Service</h1>
          <div style={{ fontFamily: "'Source Serif Pro', serif", color: '#5C5C5C' }}>
            <p style={{ marginBottom: 16 }}>Last updated: April 24, 2026</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>1. Acceptance of Terms</h2>
            <p style={{ marginBottom: 16 }}>By accessing or using The OrgChart service, you agree to be bound by these Terms of Service. If you do not agree, please do not use our service.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>2. Description of Service</h2>
            <p style={{ marginBottom: 16 }}>The OrgChart is an AI-powered tool that analyzes organizational structures from text input and generates visual hierarchy charts. The service is provided "as is".</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>3. User Responsibilities</h2>
            <p style={{ marginBottom: 16 }}>You are responsible for ensuring that any data you input does not violate any third-party rights or applicable laws. You agree to use the service in compliance with all applicable regulations.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>4. Intellectual Property</h2>
            <p style={{ marginBottom: 16 }}>The service, including its design, code, and content, is owned by The OrgChart team. You retain all rights to the data you input and the charts you generate.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>5. Limitation of Liability</h2>
            <p style={{ marginBottom: 16 }}>The OrgChart is not liable for any damages arising from the use of the service. The service is provided without warranties of any kind.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>6. Changes to Terms</h2>
            <p style={{ marginBottom: 16 }}>We may update these terms from time to time. Continued use of the service after any changes constitutes acceptance of the new terms.</p>

            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.5rem', fontWeight: 600, marginTop: 32, marginBottom: 16 }}>7. Contact</h2>
            <p>For questions about these Terms, please contact us at legal@orgchart.example.</p>
          </div>
        </div>
      </div>
    </div>
  )
}