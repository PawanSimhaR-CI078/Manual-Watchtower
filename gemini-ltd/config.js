/* Central content configuration for the Gemini LTD reconstruction.
 * Everything editable lives here: brand, nav, headlines, services, projects,
 * partners, process, articles, FAQ, contact and legal content.
 *
 * This is a reference-derived reconstruction, not the official Gemini LTD site.
 * Copy was captured from https://www.geminiltd.digital on 2026-12-17.
 * Contact details and client names come from the reference and must be replaced
 * before any real deployment. Placeholder imagery lives in ./assets.
 */
window.GEMINI_CONFIG = {
  brand: {
    name: "Gemini LTD",
    mark: "G",
    wordmark: "GEMINI",
    wordmarkSub: "LTD",
    location: "Malta",
    notice:
      "Reference-derived reconstruction with replaceable branding - not the official Gemini LTD site.",
  },

  nav: [
    { label: "Home", href: "#top" },
    { label: "Services", href: "#services" },
    { label: "Work", href: "#work" },
    { label: "About", href: "#about" },
    { label: "Insights", href: "#insights" },
    { label: "Contact", href: "#contact" },
  ],
  navCta: { label: "Let’s talk", href: "#contact" },

  hero: {
    eyebrow: "GEMINI DIGITAL PRESENTS",
    titleLight: "COMPLEX DIGITAL PROBLEMS.",
    titleHeavy: "ONE GEMINI SOLUTION.",
    paragraph:
      "Strategy, design, development, AI and marketing—connected into one practical system that moves your business forward.",
    primaryCta: { label: "Start a project", href: "#contact" },
    secondaryCta: { label: "Explore our work", href: "#work" },
    scrollCue: "SCROLL TO DISCOVER",
  },

  marquee: [
    "WEB DESIGN & DEVELOPMENT",
    "AI INTEGRATION & AUTOMATION",
    "DIGITAL MARKETING",
    "SOCIAL MEDIA MANAGEMENT",
    "ADVERTISING",
    "BRANDING & UI/UX",
  ],

  metrics: [
    { value: "06", label: "Connected services" },
    { value: "05", label: "Step delivery process" },
    { value: "13", label: "Brands in the portfolio" },
    { value: "08", label: "Disciplines covered" },
  ],

  trace: {
    label: "ILLUSTRATIVE FLOW",
    title: "How an engagement runs",
    note: "An illustrative walk through the five-step process - not a real client record.",
    lines: [
      { who: "client", text: "We need the website, the ads and the brand to work as one." },
      { who: "discover", text: "audit the existing site · map the audience · list challenges" },
      { who: "strategise", text: "roadmap = brand + technology + goals + audience" },
      { who: "build", text: "design → develop → integrate the site and the automation" },
      { who: "launch", text: "test · refine · ship" },
      { who: "grow", text: "measure · optimise · automate · scale" },
      { who: "gemini", text: "One system, one accountable team." },
    ],
  },

  about: {
    label: "WHAT GEMINI IS",
    statement:
      "Most agencies hand you one piece and leave you to assemble the rest. We take the whole system — the site, the automation, the campaigns and the brand around them — and make it work as one.",
    founder: {
      name: "Jake Simpson",
      role: "Founder & Director",
      note: "Focused on solving the problems no one else can.",
      image: "assets/founder.svg",
      cta: { label: "About Gemini", href: "#about" },
    },
  },

  services: {
    label: "SERVICES",
    heading: "What we do",
    intro: "Six services, one accountable team. Start with the one you need.",
    all: { label: "All services", href: "#services" },
    items: [
      {
        title: "Web Design & Development",
        ideal:
          "Ideal for businesses, startups, and brands that need a powerful digital presence that converts.",
        features: [
          "Custom Website Design",
          "Responsive Development",
          "E-commerce Solutions",
          "CMS Integration",
          "Performance & Security",
        ],
        image: "assets/service-01-image.svg",
      },
      {
        title: "AI Integration & Automation",
        ideal:
          "Ideal for teams looking to automate repetitive tasks and make smarter, data-driven decisions.",
        features: [
          "AI Chatbots & Assistants",
          "Workflow Automation",
          "Data Analysis & Insights",
          "Process Optimization",
          "API Integrations",
        ],
        image: "assets/service-02-image.svg",
      },
      {
        title: "Digital Marketing",
        ideal:
          "Ideal for businesses aiming to grow their online presence and increase qualified leads.",
        features: [
          "SEO & Local SEO",
          "Content Strategy",
          "Email Marketing",
          "Conversion Optimization",
          "Analytics & Reporting",
        ],
        image: "assets/service-03-image.svg",
      },
      {
        title: "Social Media Management",
        ideal:
          "Ideal for brands that want to build engaged communities and strengthen their social presence.",
        features: [
          "Content Creation",
          "Community Management",
          "Platform Strategy",
          "Social Listening",
          "Performance Reporting",
        ],
        image: "assets/service-04-image.svg",
      },
      {
        title: "Advertising",
        ideal:
          "Ideal for businesses ready to scale with paid advertising and maximize their return on ad spend.",
        features: [
          "Meta Ads (Facebook/Instagram)",
          "Google Ads",
          "LinkedIn Ads",
          "Ad Creative & Copywriting",
          "Campaign Optimization",
        ],
        image: "assets/service-05-image.svg",
      },
      {
        title: "Branding & UI/UX",
        ideal:
          "Ideal for brands and products that need a distinct identity and seamless user experience.",
        features: [
          "Brand Strategy",
          "Logo & Visual Identity",
          "UI/UX Design",
          "Wireframing & Prototyping",
          "Design Systems",
        ],
        image: "assets/service-06-image.svg",
      },
    ],
  },

  why: {
    label: "WHY GEMINI",
    items: [
      {
        title: "Connected Expertise",
        desc: "Strategy, design, development, AI, and marketing — all working together under one roof.",
        image: "assets/why-01-image.svg",
      },
      {
        title: "One Strategic Partner",
        desc: "No juggling vendors. We align around your goals and own the outcome.",
        image: "assets/why-02-image.svg",
      },
      {
        title: "Scalable Execution",
        desc: "From quick wins to enterprise platforms, we build systems that scale with you.",
        image: "assets/why-03-image.svg",
      },
      {
        title: "Measurable Outcomes",
        desc: "Clear KPIs, real-time insights and continuous optimisation that prove our impact.",
        image: "assets/why-04-image.svg",
      },
    ],
  },

  work: {
    label: "CASE STUDIES",
    heading: "Selected work",
    all: { label: "All clients", href: "#work" },
    projects: [
      {
        name: "Ta’ Spiru Barber",
        meta: "Social media management, digital advertising and website development for a Maltese barber brand.",
        cover: "assets/project-01-cover.svg",
        tags: ["Social Media", "Advertising", "Website"],
      },
      {
        name: "Ta’ Spiru Carwash",
        meta: "Social Media Management, Website Development, Digital Advertising",
        cover: "assets/project-02-cover.svg",
        tags: ["Social Media", "Website"],
      },
      {
        name: "Mediterranean Properties Malta",
        meta: "Social Media Marketing, Digital Advertising",
        cover: "assets/project-03-cover.svg",
        tags: ["Marketing", "Advertising"],
      },
      {
        name: "Yami Yabi",
        meta: "TikTok Management, Content Creation",
        cover: "assets/project-04-cover.svg",
        tags: ["TikTok", "Content"],
      },
      {
        name: "Collins Stationery",
        meta: "Social Media Management, Digital Advertising",
        cover: "assets/project-05-cover.svg",
        tags: ["Social Media", "Advertising"],
      },
    ],
  },

  process: {
    label: "HOW WE WORK",
    steps: [
      { n: "01", title: "Discover", desc: "We dive deep to understand your business, audience, challenges and opportunities." },
      { n: "02", title: "Strategise", desc: "We craft a clear roadmap that aligns brand, technology, your goals and audience." },
      { n: "03", title: "Build", desc: "Our team designs, develops and integrates with precision." },
      { n: "04", title: "Launch", desc: "We test, refine and launch seamlessly to drive maximum impact." },
      { n: "05", title: "Grow", desc: "We optimise, automate and scale to keep you ahead of the curve." },
    ],
  },

  insights: {
    label: "INSIGHTS",
    heading: "Recent thinking",
    all: { label: "All articles", href: "#insights" },
    articles: [
      {
        category: "PARTNERSHIPS",
        title: "How a Gemini Project Actually Gets Built",
        desc: "Who leads, who builds, and what the delivery partnership covers — from discovery through to the work that continues after launch.",
        meta: "Gemini LTD · 14 Sept 2026 · 3 min read",
        image: "assets/insight-01-image.svg",
      },
      {
        category: "AI & AUTOMATION",
        title: "How AI Automation Is Reshaping Modern Service Businesses",
        desc: "Where automation actually pays off for a service business, and a simple way to decide what to automate first.",
        meta: "Gemini LTD · 1 Sept 2026 · 5 min read",
        image: "assets/insight-02-image.svg",
      },
      {
        category: "WEB DESIGN",
        title: "Building Websites That Turn Visitors Into Clients",
        desc: "A service website has one job: make the next step obvious for the right visitor. Here is what that takes.",
        meta: "Gemini LTD · 19 Aug 2026 · 4 min read",
        image: "assets/insight-03-image.svg",
      },
    ],
  },

  faq: {
    label: "BEFORE YOU ASK",
    heading: "Questions we get first",
    intro:
      "Not seeing yours? Ask us directly — we answer honestly, including when the answer is that we are not the right fit.",
    items: [
      {
        q: "What industries do you work with?",
        a: "We work with service businesses, retail and e-commerce, professional practices and startups. The connected approach matters more than the industry: we start with your goals and build the right mix of design, development, AI and marketing around them.",
      },
      {
        q: "How long does a typical project take?",
        a: "It depends on scope. A focused website project typically runs a few weeks from kickoff to launch, while larger builds with automation or ongoing marketing run in phases. You get a clear timeline in your proposal before anything starts.",
      },
      {
        q: "Do you offer ongoing support?",
        a: "Yes. Most clients continue with maintenance, optimisation or marketing after launch. Support is agreed in writing so you always know what is included.",
      },
      {
        q: "Can you help if I already have a website?",
        a: "Absolutely. We audit what you have, keep what works, and improve or rebuild what holds you back — whether that is design, performance, SEO or automation.",
      },
    ],
  },

  partners: {
    label: "CLIENTS",
    heading: "Brands we work with",
    note: "13 brands across 8 disciplines.",
    all: { label: "All clients", href: "#work" },
    items: [
      { name: "Ta’ Spiru Barber", logo: "assets/partner-01-logo.svg" },
      { name: "Ta’ Spiru Carwash", logo: "assets/partner-02-logo.svg" },
      { name: "Mediterranean Properties Malta", logo: "assets/partner-03-logo.svg" },
      { name: "Yami Yabi", logo: "assets/partner-04-logo.svg" },
      { name: "Collins Stationery", logo: "assets/partner-05-logo.svg" },
      { name: "Aesthetics by Lourdes", logo: "assets/partner-06-logo.svg" },
      { name: "LA Rentals Malta", logo: "assets/partner-07-logo.svg" },
      { name: "Alma Restaurant Malta", logo: "assets/partner-08-logo.svg" },
      { name: "The Honest One", logo: "assets/partner-09-logo.svg" },
      { name: "Bodyshape Wellness", logo: "assets/partner-10-logo.svg" },
      { name: "Tgħanniqa Candles", logo: "assets/partner-11-logo.svg" },
      { name: "Portofino Developments", logo: "assets/partner-12-logo.svg" },
      { name: "KB Structures", logo: "assets/partner-13-logo.svg" },
    ],
    more: "+5 more brands",
  },

  contact: {
    eyebrow: "GOT SOMETHING",
    title: "WORTH BUILDING?",
    text: "Tell us what you are trying to solve. We will tell you honestly whether we are the right team for it.",
    primary: { label: "Start a project", href: "mailto:jake@geminiltd.digital" },
    secondary: { label: "Book a consultation", href: "#contact", unbuilt: true },
    directLabel: "DIRECT",
    email: "jake@geminiltd.digital",
    phone: "+356 7908 0602",
  },

  footer: {
    statement: "Building more than a brand. Building a legacy.",
    sub: "Focused on solving the problems no one else can.",
    socials: [
      { label: "LinkedIn", href: "#" },
      { label: "Facebook", href: "#" },
      { label: "Instagram", href: "#" },
    ],
    pagesLabel: "PAGES",
    pages: [
      { label: "Home", href: "#top" },
      { label: "Services", href: "#services" },
      { label: "Work", href: "#work" },
      { label: "About", href: "#about" },
      { label: "Insights", href: "#insights" },
      { label: "Contact", href: "#contact" },
    ],
    servicesLabel: "SERVICES",
    services: [
      "Web Design & Development",
      "AI Integration & Automation",
      "Digital Marketing",
      "Social Media Management",
      "Advertising",
      "Branding & UI/UX",
    ],
    studioLabel: "STUDIO",
    studio: "215, Triq Il-kbira, Mosta, Malta",
    copyright: "© 2026 Gemini LTD. All rights reserved.",
    credit: "Designed & Built by Drasyo",
    legal: [
      { label: "Privacy Policy", href: "#" },
      { label: "Terms & Conditions", href: "#" },
      { label: "Cookie Policy", href: "#" },
    ],
  },
};
