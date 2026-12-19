// The seed and source list for the think tank. Static on purpose: it is the
// auditable starting point every run draws from. Nothing here is a ranked
// keyword or a volume figure: those only exist once real metrics are imported.

// What the Places scan actually searches: business queries, one per sector.
export const SCAN_QUERIES = [
  { key: "epoxy", term: "epoxy flooring contractor", sector: "Residential and commercial resinous" },
  { key: "garage", term: "garage floor coating", sector: "Residential garages" },
  { key: "polished", term: "polished concrete contractor", sector: "Commercial polished concrete" },
  { key: "decorative", term: "decorative concrete contractor", sector: "Decorative and overlays" },
  { key: "polish-grind", term: "concrete grinding and polishing", sector: "Surface preparation" },
  { key: "commercial", term: "commercial flooring contractor", sector: "Commercial interiors" },
  { key: "industrial", term: "industrial floor coating", sector: "Industrial and warehouse" },
  { key: "resinous", term: "resinous flooring installer", sector: "Food, healthcare, institutional" },
];

// Florida first, then the metros the field report's personas live in.
export const CITIES = [
  ...[
    ["Miami", "FL"], ["Orlando", "FL"], ["Tampa", "FL"], ["Jacksonville", "FL"], ["Fort Lauderdale", "FL"],
    ["St. Petersburg", "FL"], ["Tallahassee", "FL"], ["Fort Myers", "FL"], ["Sarasota", "FL"], ["Naples", "FL"],
    ["West Palm Beach", "FL"], ["Boca Raton", "FL"], ["Gainesville", "FL"], ["Pensacola", "FL"],
    ["Daytona Beach", "FL"], ["Melbourne", "FL"], ["Cape Coral", "FL"], ["Lakeland", "FL"], ["Ocala", "FL"],
    ["Port St. Lucie", "FL"],
  ].map(([name, state]) => ({ name, state, region: "florida" })),
  ...[
    ["Phoenix", "AZ"], ["Dallas", "TX"], ["Houston", "TX"], ["Atlanta", "GA"], ["Austin", "TX"],
    ["Charlotte", "NC"], ["Nashville", "TN"], ["Denver", "CO"], ["Las Vegas", "NV"], ["Chicago", "IL"],
    ["Detroit", "MI"], ["Minneapolis", "MN"], ["Seattle", "WA"], ["Portland", "OR"], ["Baltimore", "MD"],
    ["Columbus", "OH"], ["Newark", "NJ"], ["San Diego", "CA"], ["Los Angeles", "CA"], ["Salt Lake City", "UT"],
  ].map(([name, state]) => ({ name, state, region: "national" })),
];

export const KEYWORD_GROUPS = [
  {
    group: "Startup and learning",
    terms: [
      "how to start an epoxy flooring business", "epoxy floor training near me", "polyaspartic installer certification",
      "concrete polishing training", "floor grinder rental", "dust extractor HEPA rental", "epoxy flooring insurance",
      "concrete coating franchise cost", "epoxy flooring business startup cost", "concrete polishing equipment",
      "diamond grinding tooling",
    ],
  },
  {
    group: "Technical troubleshooting",
    terms: [
      "epoxy floor moisture test", "ASTM F2170 concrete slab", "concrete surface profile CSP 3", "epoxy hot tire pickup",
      "polyaspartic recoat window", "epoxy fish eyes contamination", "concrete floor delamination causes",
      "dew point floor coating", "moisture vapor emission concrete", "epoxy floor peeling", "epoxy bubbles pinholes",
    ],
  },
  {
    group: "Residential demand",
    terms: [
      "garage floor coating near me", "epoxy garage floor cost", "polyurea garage floor", "full flake garage floor",
      "basement concrete floor coating", "metallic epoxy floor contractor", "garage floor warranty",
      "epoxy flooring near me", "epoxy flooring cost", "epoxy flooring price per square foot", "polished concrete cost",
      "stained concrete floor", "concrete patio coating", "pool deck resurfacing", "decorative concrete overlay",
      "stamped concrete overlay cost", "concrete countertop contractor", "epoxy countertop",
    ],
  },
  {
    group: "Commercial opportunity",
    terms: [
      "resinous flooring bid", "Division 09 flooring plans", "polished concrete subcontractor bids",
      "industrial floor coating RFP", "food plant urethane cement flooring", "school epoxy flooring bid",
      "warehouse floor repair contract", "commercial epoxy flooring", "commercial kitchen flooring epoxy",
      "hospital epoxy flooring", "showroom polished concrete", "ESD flooring", "antimicrobial flooring",
      "parking garage deck coating",
    ],
  },
  {
    group: "Software and automation",
    terms: [
      "epoxy flooring CRM", "flooring estimating software", "concrete contractor job costing",
      "floor photo documentation app", "AI receptionist contractor", "construction bid lead software",
      "floor visualization AI", "contractor review automation",
    ],
  },
  {
    group: "Data acquisition",
    terms: [
      "construction permit API", "commercial construction project database", "property owner API",
      "facility manager contact data", "contractor database API", "construction specification data",
      "government contract opportunities API", "local business reviews API",
    ],
  },
  {
    group: "Buyer language",
    terms: [
      "reduce callbacks", "same-day quotes", "improve close rate", "job costing accuracy",
      "qualified commercial leads", "crew production tracking", "warranty documentation",
      "manufacturer demand intelligence", "territory white space", "installed-product outcomes",
    ],
  },
  {
    group: "Spanish",
    terms: [
      "piso epóxico", "concreto pulido", "concreto estampado", "contratista de pisos epóxicos",
      "cotización piso epóxico",
    ],
  },
  {
    group: "Modifiers to combine",
    terms: [
      "near me", "near you", "cost", "price per square foot", "contractor", "installer", "company", "reviews",
      "vs", "DIY vs professional",
    ],
  },
];

export const SECTOR_GROUPS = [
  { group: "Residential", items: ["Garages", "Basements", "Patios and pool decks", "Interior living floors", "Countertops and surfaces"] },
  {
    group: "Small commercial",
    items: ["Retail and showrooms", "Restaurants and commercial kitchens", "Offices", "Gyms and fitness", "Auto dealerships and shops", "Breweries and wineries"],
  },
  {
    group: "Industrial",
    items: ["Warehouses and distribution", "Manufacturing", "Food and beverage plants", "Cold storage", "Chemical and ESD environments"],
  },
  { group: "Institutional", items: ["Healthcare", "Schools and universities", "Public facilities", "Parking structures"] },
  {
    group: "Government",
    items: ["Federal (SAM.gov)", "State and local procurement", "Military installations", "Airports and transit"],
  },
  {
    group: "Channels and buyers",
    items: ["General contractors and builders", "Property managers and HOAs", "Franchise territories", "Distributors and manufacturers", "Investors and flippers", "Facilities and multi-site owners"],
  },
];

// status: wired (key in place and used) | needs_key | licensed | manual | restricted
export const SOURCES = [
  { name: "Google Places (Text Search)", kind: "Competitor density", status: "wired", use: "Businesses per city, review depth, websites. The daily scan.", rule: "Observed page-one counts, not search volume." },
  { name: "Google Maps Platform pricing", kind: "Cost control", status: "wired", use: "Per-run query cap keeps spend bounded.", rule: "Places SKUs bill per 1,000 requests after a free cap." },
  { name: "Google Search Console", kind: "Owned search data", status: "needs_key", use: "Queries and clicks for the sites you own.", rule: "Needs the connector authorised for the property." },
  { name: "Google Ads Keyword Planner", kind: "Search volume", status: "needs_key", use: "Real monthly volume, competition and bid ranges.", rule: "Needs an authorised Ads account. CPC is a cost proxy, not a price." },
  { name: "Google Trends", kind: "Relative interest", status: "manual", use: "Direction of interest by metro.", rule: "Relative index, never a count of searches." },
  { name: "SAM.gov Opportunities", kind: "Federal contracts", status: "needs_key", use: "Floor coating and concrete opportunities, NAICS 238390.", rule: "Use the official API. Automated scraping breaks the terms." },
  { name: "USASpending", kind: "Federal awards", status: "manual", use: "Who wins floor work and at what size.", rule: "Open data, no key." },
  { name: "U.S. Census Construction Spending", kind: "Market context", status: "manual", use: "Economic backdrop by month.", rule: "Context signal, not the size of floor coatings." },
  { name: "Census County Business Patterns", kind: "Establishment counts", status: "manual", use: "Contractor counts by county for NAICS 238390.", rule: "Mixes several trades in one code." },
  { name: "BLS Occupational Projections", kind: "Labor base", status: "manual", use: "Cement masons and concrete finishers, wages, outlook.", rule: "Broader than the niche." },
  { name: "NOAA Climate Data Online", kind: "Climate", status: "manual", use: "Humidity and temperature windows that affect install risk.", rule: "Free, documented rate limits." },
  { name: "OSHA 1926.1153 and silica guidance", kind: "Standards", status: "manual", use: "Grinding controls that sit above any recommendation.", rule: "Reference only." },
  { name: "ASTM F2170 / F2659 / F1869", kind: "Standards", status: "manual", use: "Moisture testing language and limits.", rule: "Reference only." },
  { name: "ICRI 310.2R surface profile", kind: "Standards", status: "manual", use: "Concrete surface profile selection.", rule: "Manufacturer spec governs." },
  { name: "Manufacturer TDS and SDS", kind: "Product facts", status: "manual", use: "Coverage, pot life, recoat and cure windows.", rule: "Vendor claims until verified." },
  { name: "Sherwin-Williams resinous flooring", kind: "Manufacturer", status: "manual", use: "Chemistry and system selection language.", rule: "Vendor guidance." },
  { name: "Consumer price guides (Angi, HomeAdvisor, Concrete Network)", kind: "Price bands", status: "manual", use: "Installed price per square foot bands.", rule: "Customer-facing estimates, not contractor margin." },
  { name: "Competitor pricing pages (Floorzap, Jobber, Housecall Pro, CompanyCam)", kind: "Tool pricing", status: "manual", use: "What contractors pay for software today.", rule: "Published prices change. Re-check before quoting." },
  { name: "ConstructConnect", kind: "Project intelligence", status: "licensed", use: "Commercial projects, plans, specifications.", rule: "Paid. Licence limits reuse." },
  { name: "Dodge Construction Network", kind: "Project intelligence", status: "licensed", use: "Project, company and contact intelligence.", rule: "Quote-based. Licence limits reuse." },
  { name: "Autodesk BuildingConnected", kind: "Bid network", status: "licensed", use: "Subcontractor bid boards.", rule: "Account required." },
  { name: "Shovels", kind: "Permits", status: "licensed", use: "Permit data by jurisdiction.", rule: "Paid API." },
  { name: "ATTOM Property Navigator", kind: "Property data", status: "licensed", use: "Parcel and owner context.", rule: "Paid. Terms limit resale." },
  { name: "Thumbtack", kind: "Lead marketplace", status: "restricted", use: "Delivered leads only.", rule: "No automated collection. Use leads delivered to you." },
  { name: "Angi / HomeAdvisor", kind: "Lead marketplace", status: "restricted", use: "Delivered leads only.", rule: "No automated collection. Use leads delivered to you." },
  { name: "Google Local Services Ads", kind: "Lead source", status: "restricted", use: "Delivered leads after category approval.", rule: "Account and approval gate." },
  { name: "State and local permit portals", kind: "Permits", status: "manual", use: "Remodel and commercial permits, one jurisdiction at a time.", rule: "Check each portal's terms first." },
  { name: "State and local procurement portals", kind: "Public bids", status: "manual", use: "School, hospital and public facility floor bids.", rule: "Per-portal terms." },
  { name: "Florida licensing (DBPR)", kind: "Contractor licences", status: "manual", use: "Who is licensed to do the work in Florida.", rule: "Public record, per-record lookup." },
  { name: "Distributor and manufacturer partner data", kind: "Partner data", status: "licensed", use: "Demand and adoption by territory.", rule: "Only under a written data-use agreement." },
  { name: "Customer-connected systems (CRM, calls, estimates)", kind: "First party", status: "licensed", use: "Real conversion and margin data.", rule: "Consent and purpose limits apply." },
  { name: "Contractor interviews and job-record reviews", kind: "Human research", status: "manual", use: "The 20 interviews and 50 redacted jobs the field report calls for.", rule: "Synthetic personas are hypotheses, not evidence." },
  { name: "FTC CAN-SPAM guide", kind: "Compliance", status: "manual", use: "Rules for any email outreach.", rule: "Covers B2B email too." },
  { name: "FCC TCPA consent order", kind: "Compliance", status: "manual", use: "Rules for any automated call or text.", rule: "State rules add more." },
  { name: "Vercel AI Gateway", kind: "Model routing", status: "wired", use: "Fallback chain for the synthesis step.", rule: "Key already set." },
];

export const SEED_TOTALS = {
  queries: SCAN_QUERIES.length,
  cities: CITIES.length,
  combos: SCAN_QUERIES.length * CITIES.length,
  keywords: KEYWORD_GROUPS.reduce((sum, g) => sum + g.terms.length, 0),
  sectors: SECTOR_GROUPS.reduce((sum, g) => sum + g.items.length, 0),
  sources: SOURCES.length,
};