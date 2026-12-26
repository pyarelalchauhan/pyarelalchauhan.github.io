// ---------------------------------------------------------------------------
// Single source of truth for all site content.
// Edit this file to update the portfolio, components read from here.
// Mirrors the master CV (Application_Apply/_shared/CV_master).
// ---------------------------------------------------------------------------

export const profile = {
  name: "Pyare Lal Chauhan",
  role: "Ph.D. Research Scholar, 3D Vision, LiDAR & Geospatial Deep Learning",
  affiliation: {
    lab: "GeoAI4Cities Lab",
    labUrl: "https://geoai4cities.com/",
    department: "Data Science and Engineering",
    departmentUrl: "https://dse.iiserb.ac.in/",
    institute: "Indian Institute of Science Education and Research, Bhopal",
    instituteUrl: "https://www.iiserb.ac.in/",
    advisor: "Dr. Vaibhav Kumar",
    advisorUrl: "https://sites.google.com/view/vaibhavkumar1/home",
  },
  thesis:
    "Quantification of Quality of Life using 2D and 3D Spatial Data and AI",
  // One-line research statement shown in the hero.
  tagline:
    "I teach machines to read cities in 3D: from BhopalMLS, a 1.2-billion-point LiDAR dataset of dense Indian streets (WACV 2027), to models that tell what is on a street, how it feels to walk, and whether a fire truck can get through.",
  // What I am looking for now; shown under the name and in the contact section.
  seeking: "Open to postdoctoral positions in 3D vision, multimodal learning (3D, 2D and LLMs) and geospatial AI",
  // Where I work, as one line under the role.
  base: "GeoAI4Cities Lab, IISER Bhopal, India",
  location: "Bhopal, Madhya Pradesh, India", // current
  hometown: "Bilaspur, Himachal Pradesh, India", // permanent
  email: "pyare22@iiserb.ac.in",
  orcid: "0009-0002-0793-9240",
  // Default CV, plus a version that includes citation metrics.
  resume: "/resume.pdf",
  resumeWithMetrics: "/resume_with_metrics.pdf",
  // Headshot lives in /public/images
  photo: "/images/pyare-headshot.jpg",
  founderOf: "Netrica.AI",
  socials: {
    googleScholar:
      "https://scholar.google.com/citations?user=iYZ74nAAAAAJ&hl=en",
    orcid: "https://orcid.org/0009-0002-0793-9240",
    researchgate: "https://www.researchgate.net/profile/Pyare-Chauhan",
    github: "https://github.com/pyarelalchauhan",
    linkedin: "https://www.linkedin.com/in/pyarelaldse/",
  },
};

// Interactive figure at the top of the home page: 78 m of one Azad Market street from
// BhopalMLS, with the accessibility pipeline's results for the same street. The data
// (public/hero/block.bin + block.json) and every number below come from
// `python3 scripts/hero/bake_block.py`; change the text only together with a rebake.
export const heroBlock = {
  data: "/hero/block.bin",
  more: "/hero/more.bin",
  mesh: "/hero/mesh.bin",
  atlas: "/hero/street.webp",
  atlasHi: "/hero/street_hi.webp",
  poster: "/hero/block_poster.webp",
  // the stills on the home page, which open the viewer at /street: a frame of each reading, in the
  // readings' order, without the words
  previews: [0, 1, 2, 3, 4].map((i) => `/hero/preview_${i}.webp`),
  previewSize: [1696, 655],
  width: 1696,
  height: 742,
  label:
    "A street in Azad Market, Bhopal, as a slowly turning point cloud: shop fronts on both sides, overhead wires fanning from electric poles, parked two-wheelers. Tabs show it as raw scan, camera colour, hand-labelled classes, separate objects, and emergency-vehicle access.",
  caption: "One street in Azad Market, Bhopal, read five ways.",
  viewerUrl: "https://geoai4cities.github.io/bhopalmls/#scenes",
  paperUrl: "https://arxiv.org/abs/2611.04654",
  readings: [
    {
      name: "Scan",
      stat: ["6.7 M", "points on 78 m of street"],
      note: "What a handheld laser scanner recorded on a walk down this street in March 2023. These 78 m hold 6.7 million points; 240 thousand are drawn here, or 710 thousand on a large screen, each shaded by the strength of its return.",
    },
    {
      name: "Street view",
      stat: ["58", "survey photographs"],
      note: "58 survey photographs projected onto a surface built from the scan. They cover 40% of it; the scanner's own colour fills another 50%, and the rest stays dark. People are left out.",
    },
    {
      name: "Classes",
      stat: ["19", "of 62 classes occur here"],
      note: "Every point labelled by hand with one of the 62 classes of BhopalMLS; 19 occur on this stretch. Shop fronts, overhead wires, electric poles and parked two-wheelers are the largest.",
    },
    {
      name: "Instances",
      stat: ["110", "separate objects"],
      note: "The same points grouped into 110 separate objects, such as buildings, poles, vehicles and boards, one colour each. Ground, road and wires are not split into objects.",
    },
    {
      name: "Access",
      stat: ["69%", "of the street takes a fire truck"],
      note: "Width (the rungs) and overhead clearance (the line above the road), measured at 260 stations, set the largest emergency vehicle that can pass. An ambulance passes 96% of this stretch, a fire truck 69%, an aerial appliance 37%. The box around each moving vehicle is the room it needs; both turn red where the street is too narrow or a wire too low. Wires over the lane take the colour of the largest vehicle that clears them.",
    },
  ],
  // The Classes reading's colours, by class name. They are this page's own, chosen to sit together
  // on the dark ground; the BhopalMLS viewer's palette (in block.json) stays for any class not here.
  classColours: {
    Commercial: "#8f6f5c",
    Residential: "#a07f6a",
    Wire: "#ffd866",
    "Electric Pole": "#b58cff",
    "Street Light": "#d6b8ff",
    "Mobike (Two-Wheeler)": "#5aa9e6",
    "Tuktuk (3 Wheeler)": "#3d7dd8",
    "Hand-Cart": "#8fd0f5",
    Person: "#f28482",
    Board: "#2ec4b6",
    "Advt Board": "#86e3d2",
    "Road Side Furniture": "#9bc53d",
    Road: "#4a4f57",
    Ground: "#5c5f66",
    "Flat Ground": "#6f675e",
    "Steeply Sloping Ground": "#7d7162",
  } as Record<string, string>,
  classLegend: [
    { label: "Building", color: "#8f6f5c" },
    { label: "Wire", color: "#ffd866" },
    { label: "Pole", color: "#b58cff" },
    { label: "Vehicle", color: "#5aa9e6" },
    { label: "Person", color: "#f28482" },
    { label: "Board", color: "#2ec4b6" },
    { label: "Road", color: "#4a4f57" },
  ],
  // Access classes A0 to A3 and uncertain, in the accessibility paper's colours:
  // each names the largest vehicle that passes.
  accessLegend: [
    { label: "No emergency vehicle", color: "#D55E00" },
    { label: "Ambulance", color: "#E69F00" },
    { label: "Fire truck", color: "#0072B2" },
    { label: "Aerial appliance", color: "#009E73" },
    { label: "Uncertain", color: "#8A8F98" },
  ],
};

export interface NewsItem {
  date: string; // display string, e.g. "Jun 2026"
  text: string;
  url?: string;
}

// Newest first.
export const news: NewsItem[] = [
  {
    date: "Dec 2026",
    text: "BhopalMLS was selected for an oral presentation at WACV 2027, in the session on 3D vision (scene reconstruction and understanding), alongside its poster.",
    url: "https://arxiv.org/abs/2611.04654",
  },
  {
    date: "Dec 2026",
    text: "Received a CSIR Foreign Travel Grant, under the Capacity Building and Human Resource Development scheme of CSIR-HRDG, covering the airfare to present BhopalMLS at WACV 2027 in Florida, USA.",
    url: "#awards",
  },
  {
    date: "Dec 2026",
    text: "Delivered my PhD open seminar at IISER Bhopal on 11 December 2026, on urban quality of life using geospatial AI: street-level accessibility, emergency vehicle navigation, and human perception in Indian cities.",
    url: "https://lnkd.in/p/dfRvpkMS",
  },
  {
    date: "Nov 2026",
    text: "The BhopalMLS paper is on arXiv, and the dataset and benchmark code are now publicly released.",
    url: "https://arxiv.org/abs/2611.04654",
  },
  {
    date: "Oct 2026",
    text: "BhopalMLS, a large-scale mobile-LiDAR dataset for semantic scene understanding in heterogeneous urban environments, accepted at WACV 2027.",
    url: "https://geoai4cities.github.io/bhopalmls/",
  },
  {
    date: "Aug 2026",
    text: "Founded the IEEE GRSS Student Branch Chapter at IISER Bhopal and serving as its founding Chair.",
    url: "https://geoai4cities.github.io/grss/",
  },
  {
    date: "Jun 2026",
    text: "New journal paper in Applied Intelligence on deep-learning semantic segmentation of subsampled LiDAR point clouds.",
    url: "https://doi.org/10.1007/s10489-026-07282-2",
  },
  {
    date: "Apr 2026",
    text: "Our pedestrian-oriented route planning work (IJAEOG 2025) was featured by Dainik Jagran, covering the data-driven framework leveraging deep learning and spatial perception for safer, scenic navigation routes.",
    url: "https://www.jagran.com/madhya-pradesh/bhopal-iiser-bhopal-new-app-safer-scenic-navigation-routes-new-app-40197032.html",
  },
  {
    date: "Feb 2026",
    text: "Founded Netrica.AI (Netrica Pvt. Ltd.), an applied-AI venture for urban planning, incubated at IISER Bhopal and IISER Pune.",
    url: "#venture",
  },
  {
    date: "Jan 2026",
    text: "Ke-MLS, a large-scale Indian urban mobile-LiDAR dataset, published in Environment and Planning B.",
    url: "https://doi.org/10.1177/23998083261430812",
  },
  {
    date: "2025",
    text: "Three journal papers published across the Int. J. of Applied Earth Observation & Geoinformation and Neurocomputing.",
    url: "#publications",
  },
  {
    date: "2023",
    text: "Won First Prize at the IEEE-GRSS Student Hackathon and reached the Top 5 at the DST-SOI-Microsoft Geospatial Hackathon.",
    url: "#awards",
  },
];

// Short bio paragraphs for the About section.
export const about: string[] = [
  "My work sits at the intersection of 3D computer vision and geospatial science.",
  `My doctoral research, "${profile.thesis}", develops deep learning models for semantic segmentation of mobile LiDAR point clouds, domain adaptation across urban scenes, and the fusion of LiDAR, street-view imagery, and other 2D and 3D geospatial data for applications such as pedestrian-oriented route planning and urban quality-of-life assessment.`,
];

// The work in three themes, each with its papers; shown after About. `to` is a paper's link, as in
// `publications`, or a page of this site.
export const research: { title: string; text: string; papers: { label: string; to: string }[] }[] = [
  {
    title: "Datasets of real streets",
    text: "Large, hand-labelled mobile-LiDAR datasets of dense, unplanned Indian streets, so that models can be trained and tested where cities are hardest to read.",
    papers: [
      { label: "BhopalMLS, WACV 2027", to: "https://arxiv.org/abs/2611.04654" },
      { label: "Ke-MLS, Env. Plan. B 2026", to: "https://doi.org/10.1177/23998083261430812" },
    ],
  },
  {
    title: "Learning on LiDAR",
    text: "Semantic segmentation that holds up when classes are rare, when the points are thinned out, and when a model moves from one city to another.",
    papers: [
      { label: "Subsampling, Appl. Intell. 2026", to: "https://doi.org/10.1007/s10489-026-07282-2" },
      { label: "UMDMix, Neurocomputing 2025", to: "https://doi.org/10.1016/j.neucom.2025.131526" },
      { label: "Class imbalance, InGARSS 2023", to: "https://ieeexplore.ieee.org/document/10490326" },
    ],
  },
  {
    title: "Cities people can use",
    text: "2D and 3D data turned into measures a planner can act on: quality of life, routes that feel safe to walk, and streets an emergency vehicle can enter.",
    papers: [
      { label: "Quality of life, IJAEOG 2025", to: "https://doi.org/10.1016/j.jag.2025.104838" },
      { label: "Pedestrian routes, IJAEOG 2025", to: "https://doi.org/10.1016/j.jag.2025.104932" },
      { label: "Street access, in the viewer", to: "/street#access" },
    ],
  },
];

// One line of tools, at the end of About; the CV has the full list.
export const tools =
  "Python, PyTorch, Open3D, CloudCompare, QGIS, Google Earth Engine, Docker, LaTeX";

export const researchInterests: string[] = [
  "Urban Perception Modeling",
  "2D & 3D Computer Vision",
  "LiDAR Point Cloud Processing",
  "Deep Learning for Remote Sensing",
  "Semantic Segmentation",
  "Large Language Models",
  "Urban Computing",
  "Geospatial AI",
];

export type PubType = "Journal" | "Conference";

// A labelled data button, for papers whose data comes in more than one release.
export interface DataLink {
  label: string; // shown after "Data", e.g. "India"
  url: string;
  title?: string; // hover text
}

export interface Publication {
  authors: string; // use **Name** to bold the highlighted author; trailing * = equal contribution
  title: string;
  venue: string;
  short?: string; // short venue label shown on the thumbnail badge (e.g. "JAG")
  badge?: string; // overrides the "short · year" thumbnail badge text
  year: number;
  type: PubType;
  doi?: string;
  url: string;
  code?: string;
  data?: string | DataLink[]; // dataset download page, or one button per release
  project?: string; // project page
  video?: string; // overview video; the thumbnail links here
  comingSoon?: ("paper" | "code" | "data")[]; // shown as disabled "coming soon" buttons
  image?: string; // teaser thumbnail in /public/images
  imageFit?: "cover" | "contain"; // "contain" shows the whole figure (use for wide diagrams); defaults to "cover"
  featured?: boolean; // marked "Selected" in the list
  summary?: string; // one-line "what we did" shown under the venue
  bibtex?: string; // shown and copied by the BibTeX button
}

// Newest first.
export const publications: Publication[] = [
  {
    authors: "**Pyare Lal Chauhan**, Vaibhav Kumar, Bharat Lohani",
    title:
      "BhopalMLS: A LiDAR dataset for semantic scene understanding in heterogeneous urban environments",
    venue:
      "IEEE/CVF Winter Conference on Applications of Computer Vision (WACV), Evaluations and Datasets Track",
    short: "WACV",
    badge: "WACV-2027",
    featured: true,
    year: 2027,
    type: "Conference",
    url: "https://arxiv.org/abs/2611.04654",
    project: "https://geoai4cities.github.io/bhopalmls/",
    video: "https://geoai4cities.github.io/bhopalmls/#video",
    code: "https://github.com/geoai4cities/BhopalMLS-LiDAR-Perception",
    // Two LiDAVerse releases, as on the project page: absolute coordinates for users in
    // India (National Geospatial Policy 2022), absolute offset withheld for everyone else.
    data: [
      {
        label: "India",
        url: "https://lidaverse.com/datasets/?id=13",
        title: "Absolute coordinates (UTM Zone 43N), for users in India under the National Geospatial Policy (2022)",
      },
      {
        label: "international",
        url: "https://lidaverse.com/datasets/?id=14",
        title: "The same data with the absolute offset withheld, for users outside India",
      },
    ],
    image: "/images/bhopalmls_video_poster.webp",
    imageFit: "contain",
    summary:
      "Introduces BhopalMLS, a 1.2-billion-point mobile-LiDAR dataset of dense, unplanned Indian streets with 62 fine-grained classes, and shows models trained on it transfer to other cities better than the reverse.",
    bibtex: `@inproceedings{chauhan2027bhopalmls,
  title         = {BhopalMLS: A LiDAR Dataset for Semantic Scene Understanding in Heterogeneous Urban Environments},
  author        = {Chauhan, Pyare Lal and Kumar, Vaibhav and Lohani, Bharat},
  booktitle     = {Proceedings of the IEEE/CVF Winter Conference on Applications of Computer Vision (WACV)},
  year          = {2027},
  eprint        = {2611.04654},
  archivePrefix = {arXiv},
  primaryClass  = {cs.CV}
}`,
  },
  {
    authors: "**Pyare Lal Chauhan**, Aakash Singh Bais, Vaibhav Kumar",
    title:
      "Performance analysis of subsampled LiDAR point clouds using deep learning based semantic segmentation",
    venue: "Applied Intelligence, vol. 56, Article 273",
    short: "Appl. Intell.",
    year: 2026,
    type: "Journal",
    doi: "10.1007/s10489-026-07282-2",
    url: "https://doi.org/10.1007/s10489-026-07282-2",
    code: "https://github.com/geoai4cities/LiDAR-Subsampling-Benchmark",
    image: "/images/lidar_subsampling_pointclouds.png",
    summary:
      "Benchmarks how point-cloud subsampling and compression strategies trade off semantic-segmentation accuracy against compute cost for airborne and mobile LiDAR.",
    bibtex: `@article{chauhan2026subsampled,
  title   = {Performance analysis of subsampled {LiDAR} point clouds using deep learning based semantic segmentation},
  author  = {Chauhan, Pyare Lal and Bais, Aakash Singh and Kumar, Vaibhav},
  journal = {Applied Intelligence},
  volume  = {56},
  number  = {8},
  pages   = {273},
  year    = {2026},
  doi     = {10.1007/s10489-026-07282-2}
}`,
  },
  {
    authors: "Vaibhav Kumar, Bharat Lohani, **Pyare Lal**, Aakash Singh Bais, Aditya",
    title:
      "Ke-MLS: A large-scale labeled mobile LiDAR data set from Indian urban region",
    venue:
      "Environment and Planning B: Urban Analytics and City Science, vol. 53, no. 8, pp. 1897–1905",
    short: "Env. Plan. B",
    year: 2026,
    type: "Journal",
    doi: "10.1177/23998083261430812",
    url: "https://doi.org/10.1177/23998083261430812",
    data: "https://lidaverse.com/datasets/?id=9",
    image: "/images/kemls_seg.png",
    summary:
      "Introduces Ke-MLS, a large-scale labeled mobile-LiDAR dataset of Indian urban streetscapes for point-cloud segmentation research.",
    bibtex: `@article{kumar2026kemls,
  title   = {{Ke-MLS}: A large-scale labeled mobile {LiDAR} data set from {Indian} urban region},
  author  = {Kumar, Vaibhav and Lohani, Bharat and Lal, Pyare and Bais, Aakash Singh and Aditya, Aditya},
  journal = {Environment and Planning B: Urban Analytics and City Science},
  volume  = {53},
  number  = {8},
  pages   = {1897--1905},
  year    = {2026},
  doi     = {10.1177/23998083261430812}
}`,
  },
  {
    authors: "**Pyare Lal Chauhan**, Tanishq Kumar Baswal, Vaibhav Kumar",
    title:
      "A data-driven framework for pedestrian-oriented route planning leveraging deep learning and spatial perception",
    venue:
      "International Journal of Applied Earth Observation and Geoinformation, vol. 144, Article 104932",
    short: "IJAEOG",
    year: 2025,
    type: "Journal",
    doi: "10.1016/j.jag.2025.104932",
    url: "https://doi.org/10.1016/j.jag.2025.104932",
    code: "https://github.com/geoai4cities/svi_perception",
    image: "/images/pedestrian_route_planning.png",
    summary:
      "Plans pedestrian routes optimized for human perception (safe, lively, beautiful) by combining street-view imagery with deep learning and spatial data.",
    bibtex: `@article{chauhan2025pedestrian,
  title   = {A data-driven framework for pedestrian oriented route planning leveraging deep learning and spatial perception},
  author  = {Chauhan, Pyare Lal and Baswal, Tanishq Kumar and Kumar, Vaibhav},
  journal = {International Journal of Applied Earth Observation and Geoinformation},
  volume  = {144},
  pages   = {104932},
  year    = {2025},
  doi     = {10.1016/j.jag.2025.104932}
}`,
  },
  {
    authors: "Ayush Dabra, **Pyare Lal Chauhan**, Vaibhav Kumar",
    title:
      "Deep learning and multi-source 2D and 3D geospatial data for urban quality of life assessment",
    venue:
      "International Journal of Applied Earth Observation and Geoinformation, vol. 144, Article 104838",
    short: "IJAEOG",
    year: 2025,
    type: "Journal",
    doi: "10.1016/j.jag.2025.104838",
    url: "https://doi.org/10.1016/j.jag.2025.104838",
    image: "/images/uqol_methodology.png",
    summary:
      "Fuses multi-source 2D and 3D geospatial data with deep learning to map and assess urban quality of life.",
    bibtex: `@article{dabra2025uqol,
  title   = {Deep learning and multi source {2D} and {3D} geospatial data for urban quality of life assessment},
  author  = {Dabra, Ayush and Chauhan, Pyare Lal and Kumar, Vaibhav},
  journal = {International Journal of Applied Earth Observation and Geoinformation},
  volume  = {144},
  pages   = {104838},
  year    = {2025},
  doi     = {10.1016/j.jag.2025.104838}
}`,
  },
  {
    authors: "Anurag Nihal*, **Pyare Lal***, Vaibhav Kumar",
    title:
      "Urban multi-domain mixing (UMDMix) based unsupervised domain adaptation for LiDAR semantic segmentation",
    venue: "Neurocomputing, vol. 657, Article 131526",
    short: "Neurocomputing",
    year: 2025,
    type: "Journal",
    doi: "10.1016/j.neucom.2025.131526",
    url: "https://doi.org/10.1016/j.neucom.2025.131526",
    code: "https://github.com/geoai4cities/umdmix-uda",
    image: "/images/umdmix_mixing.png",
    imageFit: "contain",
    summary:
      "Proposes UMDMix, an unsupervised domain-adaptation method that mixes urban LiDAR domains to transfer semantic segmentation across cities.",
    bibtex: `@article{nihal2025umdmix,
  title   = {Urban multi-domain mixing ({UMDMix}) based unsupervised domain adaptation for {LiDAR} semantic segmentation},
  author  = {Nihal, Anurag and Lal, Pyare and Kumar, Vaibhav},
  journal = {Neurocomputing},
  volume  = {657},
  pages   = {131526},
  year    = {2025},
  doi     = {10.1016/j.neucom.2025.131526}
}`,
  },
  {
    authors: "**Pyare Lal Chauhan**, J. Vijaywargiya, A. M. Ramiya",
    title:
      "Addressing class imbalance challenge in semantic segmentation of ALS data through performance analysis of RandLA-Net and PointNet++",
    venue: "IEEE India Geoscience and Remote Sensing Symposium (InGARSS)",
    short: "IEEE InGARSS",
    year: 2023,
    type: "Conference",
    doi: "10.1109/InGARSS59135.2023.10490326",
    url: "https://ieeexplore.ieee.org/document/10490326",
    image: "/images/point_cloud_seg.png",
    summary:
      "Examines class imbalance in airborne-LiDAR (ALS) semantic segmentation, comparing RandLA-Net and PointNet++.",
    bibtex: `@inproceedings{chauhan2023classimbalance,
  title     = {Addressing class imbalance challenge in semantic segmentation of {ALS} data through performance analysis of {RandLA-Net} and {PointNet++}},
  author    = {Chauhan, Pyare Lal and Vijaywargiya, Jayati and Ramiya, Anandakumar M.},
  booktitle = {2023 IEEE India Geoscience and Remote Sensing Symposium (InGARSS)},
  pages     = {1--4},
  year      = {2023},
  doi       = {10.1109/InGARSS59135.2023.10490326}
}`,
  },
];

export interface Patent {
  title: string;
  inventors: string; // **Name** bolds the highlighted inventor, as in Publication.authors
  detail: string;
}

export const patents: Patent[] = [
  {
    title: "A Pedestrian Navigation System Based on Human Perceptions",
    inventors: "Vaibhav Kumar, **Pyare Lal**, Tanishq Kumar Baswal",
    detail:
      "Indian Patent Application No. 202421059925, filed 8 Aug 2024; response to the First Examination Report filed 9 Jul 2026. Applicant: IISER Bhopal.",
  },
];

export const venture = {
  name: "Netrica.AI",
  legalName: "Netrica Pvt. Ltd.",
  url: "https://netrica.co.in/",
  role: "Founder",
  logo: "/images/netrica-logo.png",
  incubator:
    "IISER Bhopal (IICE) and IISER Pune (AIC) incubation centres",
  grants: "the AIC-SEED grant and a Student Innovation Grant",
  period: "Feb 2026 - Present",
  tagline:
    "An early-stage AI venture building applied-intelligence solutions for urban planning.",
  // Photos of the venture's early journey.
  images: [
    {
      src: "/images/netrica-commencement.jpg",
      alt: "Netrica.AI commencement at IICE, IISER Bhopal",
      caption: "Commencement at IICE, IISER Bhopal",
    },
    {
      src: "/images/netrica-sig-grant.jpg",
      alt: "Receiving the SIG grant at the Industry-Academia Conclave",
      caption: "SIG grant, Industry-Academia Conclave",
    },
    {
      src: "/images/netrica-aic-iiserpune.jpg",
      alt: "Recognition at the Atal Incubation Centre (AIC), IISER Pune",
      caption: "Atal Incubation Centre (AIC), IISER Pune",
    },
  ] as { src: string; alt: string; caption?: string }[],
};

export interface Experience {
  title: string;
  org: string;
  orgUrl?: string;
  period: string;
  points: string[];
  advisor?: { name: string; url?: string };
}

export const experience: Experience[] = [
  {
    title: "Founding Chair",
    org: "IEEE GRSS Student Branch Chapter, IISER Bhopal",
    orgUrl: "https://geoai4cities.github.io/grss/",
    period: "Aug 2026 - Present",
    advisor: {
      name: profile.affiliation.advisor,
      url: profile.affiliation.advisorUrl,
    },
    points: [
      "Led the petition to found the chapter under the IEEE Madhya Pradesh Section (Region 10), approved in Aug 2026, and oversaw the election of its first officer team.",
      "Building its first-year programme: distinguished lectures, hands-on workshops in remote sensing and 3D vision, a paper-discussion group and an annual geospatial data challenge.",
    ],
  },
  {
    title: "Doctoral Researcher",
    org: "GeoAI4Cities Lab, IISER Bhopal",
    orgUrl: profile.affiliation.labUrl,
    period: "Aug 2022 - Present",
    advisor: {
      name: profile.affiliation.advisor,
      url: profile.affiliation.advisorUrl,
    },
    points: [
      "Deep learning for LiDAR semantic segmentation in urban environments; emergency-vehicle accessibility mapping using 3D geospatial data.",
      "Cross-city perception modeling (Mumbai-Paris) and multi-source 2D/3D fusion for urban quality-of-life with a Global-South corrective framing.",
      "Unsupervised domain adaptation for cross-domain LiDAR semantic segmentation.",
    ],
  },
  {
    title: "M.Tech. Research",
    org: "IIST Thiruvananthapuram",
    orgUrl: "https://iist.ac.in/",
    period: "2020 - 2022",
    advisor: {
      name: "Dr. A. M. Ramiya",
      url: "https://sites.google.com/view/ramiya-iist",
    },
    points: [
      "Semantic segmentation of airborne LiDAR with deep learning (RandLA-Net, PointNet++); addressed class-imbalance in ALS classification.",
    ],
  },
  {
    title: "Research Intern",
    org: "Indian Institute of Soil & Water Conservation (IISWC), Dehradun",
    orgUrl: "https://iiswc.icar.gov.in/",
    period: "Jun 2022 - Aug 2022",
    points: [
      "Land-use / land-cover classification and change detection on Sentinel-2 and Landsat imagery; NDVI/EVI time-series workflows on Google Earth Engine.",
    ],
  },
  {
    title: "Data Science Intern",
    org: "GalaxEye Pvt. Ltd., Chennai",
    orgUrl: "https://galaxeye.space/",
    period: "Feb 2022 - May 2022",
    points: [
      "Road-network detection and pre-fire risk prediction using Sentinel-1 (SAR) and Sentinel-2 (optical) imagery; vegetation-cover-change pipelines in Python.",
    ],
  },
];

export interface LectureLink {
  label: string;
  href: string;
}

export interface LecturePart {
  label: string;
  title: string;
  links: LectureLink[];
}

// A lecture (or lecture series) published on the site. The pages themselves are static
// HTML under public/teaching/, copied in by scripts/teaching/build-*.sh.
export interface Lecture {
  course: string;
  title: string;
  when: string;
  summary: string;
  url: string;
  parts: LecturePart[];
}

const dse411 = "/teaching/dse411";

export const teaching = {
  role: "Teaching Assistant, IISER Bhopal",
  courses: [
    { name: "Artificial Intelligence (DSE313)", url: "https://github.com/pyarelalchauhan/DSE313_AI" },
    { name: "Spatial Data Science (DSE416)" },
    { name: "Accelerated Applied AI" },
    { name: "Applied Optimization" },
    { name: "3D Deep Learning and Applications (DSE411)", url: `${dse411}/` },
  ] as { name: string; url?: string }[],
  lectures: [
    {
      course: "DSE411 · 3D Deep Learning and Applications, IISER Bhopal",
      title: "Point Transformers",
      when: "Oct 2026",
      summary:
        "Two lectures for the supervised-learning module. Lecture 1 reads Point Transformer V3 from the ground up; Lecture 2 reads six later papers (LitePT, Superpoint Transformer, EZ-SP, Sonata, Concerto, Utonia) as changes to it, with PointROPE in depth. The slides run in the browser, and each ▷ link on a slide opens a step-by-step animation or an interactive lesson that puts the GPT transformer next to PTv3.",
      url: `${dse411}/`,
      parts: [
        {
          label: "Lecture 1",
          title: "Point Transformer V3: simpler, faster, stronger",
          links: [
            { label: "Slides", href: `${dse411}/Lectures/Supervise_Learning/PTv3_lecture1_slides.html` },
            { label: "Paper explainer", href: `${dse411}/Lectures/Supervise_Learning/PTv3_explainer.html` },
          ],
        },
        {
          label: "Lecture 2",
          title: "After PTv3: LitePT, superpoints, self-supervision",
          links: [
            { label: "Slides", href: `${dse411}/Lectures/Supervise_Learning/PTv3_lecture2_slides.html` },
          ],
        },
        {
          label: "Lessons",
          title: "Transformer ↔ Point Transformer: five lessons and seven animations",
          links: [{ label: "Open", href: `${dse411}/concepts/index.html` }],
        },
      ],
    },
  ] as Lecture[],
  workshops: [
    "Led the two-day workshop “3D Modeling: Exploring LiDAR and Point Cloud Data for the Future,” IISER Bhopal (Oct 2024).",
  ],
};

export const service: string[] = [
  "Reviewer, Scientific Data and Discover Artificial Intelligence (Springer Nature), 2026.",
];

export interface Education {
  degree: string;
  institute: string;
  location: string;
  field: string;
  period: string;
  grade: string;
  logo: string;
}

export const education: Education[] = [
  {
    degree: "Ph.D.",
    institute: "Indian Institute of Science Education and Research",
    location: "Bhopal, Madhya Pradesh",
    field: "Data Science and Engineering",
    period: "2022 - Present",
    grade: "CGPA 9.0",
    logo: "/images/iiserb.png",
  },
  {
    degree: "M.Tech.",
    institute: "Indian Institute of Space Science and Technology",
    location: "Thiruvananthapuram, Kerala",
    field: "Geoinformatics",
    period: "2020 - 2022",
    grade: "CGPA 8.69",
    logo: "/images/iisst.png",
  },
  {
    degree: "B.Tech.",
    institute: "SRM University",
    location: "Chennai, Tamil Nadu",
    field: "Civil Engineering",
    period: "2012 - 2016",
    grade: "CGPA 9.17",
    logo: "/images/srm.png",
  },
];

export interface Award {
  title: string;
  detail: string;
  year: string;
  url?: string;
}

export const awards: Award[] = [
  {
    title: "CSIR Foreign Travel Grant, WACV 2027",
    detail:
      "Full airfare from the Council of Scientific and Industrial Research (CSIR-HRDG) to present BhopalMLS at WACV 2027 in Florida, USA.",
    year: "2026",
  },
  {
    title: "Prize Winner, AI Hackathon for Smart Parking Solutions",
    detail: "Prize winner at the AI Hackathon for Smart Parking Solutions, IITTNIF, IIT Tirupati.",
    year: "2025",
  },
  {
    title: "First Prize, IEEE-GRSS Student Hackathon",
    detail: "Winner at the IEEE GRSS Student Hackathon, Bangalore.",
    year: "2023",
    url: "https://www.linkedin.com/posts/pyarelaldse_ieeegrss-banglore-sustainabledevelopmentgoals-activity-7058733838289506304-QLcW",
  },
  {
    title: "Top 5, DST-SOI-Microsoft Geospatial Research Hackathon",
    detail: "Top-5 team in the Geospatial Research Hackathon, IIIT Hyderabad.",
    year: "2023",
    url: "https://www.indianweb2.com/2023/06/winners-of-dst-geospatial-hackathon-2023.html",
  },
  {
    title: "ACM India Anveshan Setu Fellowship",
    detail: "Selected for the ACM India Anveshan Setu Fellowship.",
    year: "2023",
    url: "https://www.linkedin.com/feed/update/urn:li:activity:7024619832989954048",
  },
  {
    title: "Travel Grant, IndoML Symposium",
    detail: "Travel grant for the IndoML Symposium, IIT Gandhinagar.",
    year: "2022",
  },
];

export interface Writing {
  title: string;
  description: string;
  url: string;
}

// Currently on Notion, swap these for your own blog once migrated.
export const writing: Writing[] = [
  {
    title: "Docker setup & NVIDIA toolkit installation",
    description:
      "A practical guide to setting up Docker with GPU support for deep learning workflows.",
    url: "https://pyarelaldse.notion.site/Docker-Documentation-fbc0fecd5a6e42be953a823ae92fc4bd",
  },
  {
    title: "Reasoning from Scratch (code)",
    description: "A from-scratch implementation exploring reasoning in large language models.",
    url: "https://github.com/pyarelalchauhan/reasoning-from-scratch",
  },
  {
    title: "Notes & blog",
    description: "Assorted technical notes and writing.",
    url: "https://pyarelaldse.notion.site/My-Blogs-ef674d95d3cb44c3b318d96e25f33aad",
  },
];

// Google Drive folder with PDFs of all papers (from the CV).
export const allPapersUrl =
  "https://drive.google.com/drive/folders/1M7FkledowRbZmnEr-FXBjfBJQgA9Gkpp";

export const siteUrl = "https://pyarelalchauhan.github.io";
