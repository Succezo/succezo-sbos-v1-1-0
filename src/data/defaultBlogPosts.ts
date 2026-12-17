import { BlogPost, GalleryItem } from '../types';

export const DEFAULT_BLOG_POSTS: BlogPost[] = [
  {
    id: 'post-1',
    title: 'The Metaphysics of Micro-Mechanical Tourbillons',
    slug: 'metaphysics-micro-mechanical-tourbillons',
    category: 'Haute Horlogerie',
    excerpt:
      'How tri-axial gravitational compensation achieves poetic chronometric harmony inside an ultra-lightweight titanium cage.',
    content: `In an era dominated by transient digital silicon, mechanical grand complications represent a defiance of obsolescence. 
    Operating at 21,600 vibrations per hour, our manufacture calibre S.04 utilizes gentian-wood polished black mirror surfaces and hand-beveled titanium bridges to neutralize gravitational variance across all spatial vectors. 
    Every single screw is heat-blued to precisely 295°C, yielding an unalterable deep indigo sheen that resists centuries of atmospheric exposure.`,
    author: 'Master Watchmaker Jean-Luc Vaneau',
    authorRole: 'Head of Complications, Geneva Atelier',
    publishedAt: 'October 28, 2026',
    readTime: '6 min read',
    coverGraphic: 'chronometer',
    featured: true,
  },
  {
    id: 'post-2',
    title: 'Deterministic Sovereign Compute at Continental Scale',
    slug: 'deterministic-sovereign-compute',
    category: 'Enterprise Infrastructure',
    excerpt:
      'Designing zero-egress distributed cloud fabrics with cryptographic hardware root-of-trust for high-throughput clearing houses.',
    content: `When settling $4.2B in daily cross-border sovereign transactions, probabilistic latency is intolerable. 
    SEST Computing re-architected multi-cluster consensus around dedicated atomic clock synchronization nodes, eliminating the p99 tail latency spikes that plague conventional public hyperscalers. 
    By enforcing hardware attestation at the BIOS level and deploying private dark fiber interconnects, our enterprise partners maintain mathematical guarantees of data integrity without territorial regulatory friction.`,
    author: 'Dr. Sarah Sterling',
    authorRole: 'Chief Systems Architect',
    publishedAt: 'November 2, 2026',
    readTime: '8 min read',
    coverGraphic: 'monolith',
    featured: true,
  },
  {
    id: 'post-3',
    title: 'The Cantilever Philosophy: Architecture Over the Void',
    slug: 'cantilever-philosophy-modern-sanctuary',
    category: 'Architectural Sanctuaries',
    excerpt:
      'Engineering coastal sanctuaries that float eight hundred feet above the Pacific using titanium structural armatures and geothermal independence.',
    content: `True luxury in modern architecture is the complete absence of compromise between structural daring and ecological reverence. 
    Our Big Sur pavilion projects outward from living granite cliffs, suspended above crashing waves. 
    Triple-glazed acoustic glass curtain walls dissolve the boundary between inhabitant and horizon, while subsurface geothermal wells supply perpetual climate regulation completely detached from the municipal utility grid.`,
    author: 'Julian Thorne',
    authorRole: 'Principal Architectural Fellow',
    publishedAt: 'November 4, 2026',
    readTime: '5 min read',
    coverGraphic: 'pavilion',
    featured: false,
  },
  {
    id: 'post-4',
    title: 'Grand Feu Vitreous Enamel: Capturing Permanent Light',
    slug: 'grand-feu-vitreous-enamel-permanent-light',
    category: 'Metiers d’Art',
    excerpt:
      'Firing silica, borax, and metallic oxides eight times at 840°C to forge dials that remain immune to UV fading across generations.',
    content: `Few crafts demand the unforgiving patience of Grand Feu enameling. A solitary microscopic fissure during the eighth firing ruins eighteen hours of delicate brushwork. 
    Yet when successfully drawn from the kiln, the resulting surface possesses an infinite, liquid-like black depth that never oxidizes. 
    It is the eternal canvas upon which our hand-carved astronomical charts and patron monograms are immortalized.`,
    author: 'Maison Sest Curation Desk',
    authorRole: 'Geneva & Paris Salons',
    publishedAt: 'November 5, 2026',
    readTime: '4 min read',
    coverGraphic: 'prism',
    featured: false,
  },
];

export const DEFAULT_GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    title: 'Calibre S.04 Tourbillon Escapement Assembly',
    category: 'Horology Metiers',
    caption: 'Microscopic inspection of hand-anglage titanium bridge with gentian wood polish.',
    provenance: 'Manufacture Atelier, Vallée de Joux, Switzerland',
    spec: '21,600 vph · 482 Individual Components',
    type: 'chronometer',
  },
  {
    id: 'gal-2',
    title: 'Sovereign Node Cluster Blade Alpha',
    category: 'High-Density Compute',
    caption: 'Bare-metal HSM enclave module with zero-egress optical fiber backplane.',
    provenance: 'Zurich Sovereign Datacenter Hub',
    spec: '< 1.4ms Consensus Latency · 42 Global Zones',
    type: 'monolith',
  },
  {
    id: 'gal-3',
    title: 'Cantilevered Glass Horizon Pavilion',
    category: 'Sanctuary Architecture',
    caption: 'Structural titanium cantilever over coastal Pacific cliffside at golden hour.',
    provenance: 'Big Sur Private Reserve, California',
    spec: '12-Acre Marine Compound · Geothermal Self-Sustaining',
    type: 'pavilion',
  },
  {
    id: 'gal-4',
    title: 'Optical Prism Caustic Dispersion',
    category: 'Spatial Design',
    caption: 'Cast foundry bronze monolith holding faceted optical crystal prism.',
    provenance: 'Atelier Sest Studio, Paris Place Vendôme',
    spec: 'Limited Edition of 50 · Signed Monograph',
    type: 'prism',
  },
];
