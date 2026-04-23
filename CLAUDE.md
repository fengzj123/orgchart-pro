# OrgChart Pro - Visual Impact Landing Page

## Design Direction: "The Crack" - Maximum Visual Impact

### Concept
The hero breaks conventions with a literal "crack" through the screen — a split that reveals the product's value. The first thing users see is a visual metaphor: the chaos of manual org chart building, split open to reveal clarity.

---

## Visual Design

### Color Palette
- **Background**: Deep charcoal `#0D0D0F` (near-black)
- **Crack fill**: Bright gradient from `#3B82F6` (blue) to `#8B5CF6` (violet)
- **Text primary**: White `#FFFFFF`
- **Text secondary**: `#71717A` (zinc-500)
- **Accent glow**: `#60A5FA` (blue-400)

### Typography
- **Display**: "Space Grotesk" — geometric, bold, modern
- **Hero split text**: "KNOW" and "WHO" split by the crack, massive scale (80-120px)
- **Body**: Inter — readable, professional

### The Crack Effect (CSS)
- A diagonal or vertical "gap" through the hero section
- The crack reveals a bright gradient (blue→violet)
- The org chart "glows" from within the crack
- Subtle animation: the crack pulses gently, inviting attention

### Hero Section
- Full viewport height
- Split layout: left side darker, right side has the crack with glowing light
- Title: Two large words "KNOW" and "WHO" with the crack running between them
- Subtitle: "Build org charts in minutes, not hours" in smaller text below
- CTA Button: A 3D "projected" button that looks like it's floating above the surface
- Animated org chart nodes visible through/near the crack

### 3D Projected CTA Button
- CSS 3D transforms to create depth
- Box shadow layered to simulate projection
- Hover: slight lift + glow effect
- Color: bright blue with white text
- Text: "Start Free"

### Background Atmosphere
- Subtle dot grid pattern
- Faint radial gradient behind the crack area
- Noise texture overlay (very subtle, 2-3% opacity)

### Sections Below Hero
1. **Problem Section**: Three pain points with bold typography
2. **How It Works**: 3 steps with minimal icons
3. **Social Proof**: One powerful testimonial
4. **Pricing**: Two simple tiers
5. **Footer**: Minimal

### Animation
- Page load: Crack "opens" animation (CSS animation)
- Floating animation on the 3D button
- Org chart nodes have subtle pulse

---

## Layout Structure

```
[HERO - Full viewport]
┌─────────────────────────────────────────────┐
│  [Logo]                    [Nav: How|Pricing│
│                                             │
│   KNOW            ┌────┐                    │
│                   │CRACK│ WHO               │
│                   │     │                  │
│   Build org charts in minutes, not hours   │
│                                             │
│              [ Floating 3D CTA ]           │
│                                             │
│        [Org Chart nodes glow in crack]     │
└─────────────────────────────────────────────┘

[PAIN POINTS - 3 columns]
[HOW IT WORKS - Horizontal steps]
[TESTIMONIAL - Centered quote]
[PRICING - 2 cards]
[FOOTER - Simple]
```

---

## Technical Approach

- **Framework**: Vite + React + TypeScript
- **Styling**: Tailwind CSS + custom CSS for crack effect
- **Animation**: CSS keyframes, no external animation library
- **3D Effect**: CSS transforms + box-shadow stacking

---

## Key CSS Techniques

### The Crack
```css
/* Diagonal crack with gradient fill */
.crack {
  position: absolute;
  width: 4px;
  background: linear-gradient(180deg, transparent, #3B82F6, #8B5CF6, transparent);
  filter: blur(1px);
  box-shadow: 0 0 20px rgba(59, 130, 246, 0.8);
}
```

### 3D Projected Button
```css
.btn-3d {
  transform: perspective(1000px) rotateX(5deg);
  box-shadow: 
    0 2px 0 0 #1E40AF,
    0 4px 0 0 #1E3A8A,
    0 6px 0 0 #1E4B8F,
    0 8px 20px rgba(0,0,0,0.5);
}
```

### Floating Animation
```css
@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
}
```

---

## Content

### Hero
- **Title split**: "KNOW" | crack | "WHO"
- **Subtitle**: "Stop manually building org charts. Paste from LinkedIn, get a professional chart in seconds."
- **CTA**: "Start Free"
- **Tag**: "For Sales Teams"

### Pain Points (3)
1. "Hours of manual work" — Copy-paste-drag takes half your day
2. "Enterprise tools are too expensive" — $50K+/year for tools you can't afford
3. "Data goes stale instantly" — Someone gets promoted, your chart is obsolete

### How It Works (3 steps)
1. "Copy from LinkedIn" — Any format, any size list
2. "AI organizes instantly" — Hierarchy detection in seconds
3. "Export & share" — PNG, PDF, editable formats

### Pricing
- **Free**: $0, up to 10 people, PNG export
- **Pro**: $9/month, unlimited, all formats, priority AI

### Footer
- © 2026 OrgChart Pro
- Links: About, Privacy, Terms