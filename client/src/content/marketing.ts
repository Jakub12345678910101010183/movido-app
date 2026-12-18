/**
 * Copy shared by the public marketing pages and the structured data built
 * from them (see lib/seo.ts). Keeping it in one place means the FAQ answers in
 * JSON-LD always match the text on the page word for word.
 *
 * Every statement here must describe something the product actually does.
 */

export type Faq = { question: string; answer: string };

export const PRICES = {
  starter: { monthly: 19, annual: 190 },
  professional: { monthly: 35, annual: 350 },
} as const;

export const VAT_NOTE = "No VAT is charged.";

export const PRICING_FAQS: Faq[] = [
  {
    question: "How is pricing calculated?",
    answer:
      "You pay for each vehicle on your subscription, monthly or annually. At checkout the quantity starts at the number of vehicles in your account, and you can adjust it. Drivers and office users are not limited. To add more vehicles later, contact us to increase the quantity on your subscription.",
  },
  {
    question: "Can I change plans later?",
    answer: "Yes. Contact us and we will move your subscription to the plan you need.",
  },
  {
    question: "Is there a free trial?",
    answer:
      "Yes. Every new company account gets a 14 day free trial with all features for up to 5 vehicles. No card is needed to start; you subscribe when you are ready.",
  },
  {
    question: "Does MOViDO handle daily vehicle checks?",
    answer:
      "Yes, on every plan. Drivers complete a DVSA style walkaround check on their phone before they drive, add photos and notes for any defect and sign the check off. Safety critical defects are flagged to the office, and dispatch can view and print the record for your files. You remain responsible for acting on defects and keeping the records your operator licence requires.",
  },
  {
    question: "Do you support UK specific requirements?",
    answer:
      "MOViDO uses miles and UK time, calculates truck routes with TomTom using your vehicle's height and weight, marks clean air and low emission zones in England, and lets you note driving hours per driver by hand. It is not a tachograph and does not replace your legal records.",
  },
  {
    question: "Do you charge VAT?",
    answer: "No VAT is charged. The prices shown are what you pay.",
  },
];

export type FeatureSection = { title: string; points: string[] };

export type FeaturePage = {
  slug: string;
  path: string;
  navLabel: string;
  badge: string;
  /** Plan that includes the feature, shown on the page. */
  plan: string;
  title: string;
  description: string;
  h1: string;
  answer: string;
  sections: FeatureSection[];
  faqs: Faq[];
};

export const FEATURE_PAGES: FeaturePage[] = [
  {
    slug: "vehicle-checks",
    path: "/features/vehicle-checks",
    navLabel: "Vehicle checks",
    badge: "Daily walkaround checks",
    plan: "Included on every plan",
    title: "HGV Daily Vehicle Check App for Drivers | MOViDO",
    description:
      "DVSA style daily walkaround checks on the driver's phone. Defect photos, driver sign off, safety critical defects flagged to the office and a printable record. Included on every MOViDO plan.",
    h1: "Daily HGV walkaround checks on the driver's phone",
    answer:
      "MOViDO gives HGV drivers a DVSA style daily walkaround checklist in their phone's browser. They tick off each item, photograph and describe any defect and sign the check off. Safety critical defects are flagged to the office, and dispatch can view and print every check. Vehicle checks are included on every plan.",
    sections: [
      {
        title: "What the driver does",
        points: [
          "Opens movidologistics.uk/driver on their phone and signs in. There is nothing to install.",
          "Works through lights, tyres, brakes, mirrors, coupling, load security and the other walkaround items, one by one.",
          "Photographs and describes each defect they find.",
          "Signs the check off with the vehicle, the odometer reading, the date and the time.",
        ],
      },
      {
        title: "What the office sees",
        points: [
          "Every check from every driver, in one list.",
          "Safety critical defects flagged to dispatch, so they are not missed.",
          "A clean printable record of any check, for your files or an inspection.",
          "The printed record reminds you to keep it for at least 15 months, as the DVSA guide to maintaining roadworthiness advises.",
        ],
      },
      {
        title: "What stays your responsibility",
        points: [
          "MOViDO helps you record checks and report defects.",
          "You and your drivers remain responsible for doing the checks properly, acting on defects and keeping the records your operator licence requires.",
          "Never use a vehicle with a defect that makes it unsafe or unroadworthy.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which plan includes vehicle checks?",
        answer: "Every plan, including Starter and the 14 day free trial.",
      },
      {
        question: "Do drivers need to install an app?",
        answer:
          "No. Drivers sign in at movidologistics.uk/driver in their phone's browser. It works on iPhone and Android, and they can add it to the home screen.",
      },
      {
        question: "Can I print a vehicle check?",
        answer: "Yes. Dispatch can open any check and print a clean record for your files or an inspection.",
      },
      {
        question: "Does MOViDO replace my legal duties?",
        answer:
          "No. It records the checks and defects. You remain responsible for acting on defects and keeping the records your operator licence requires.",
      },
    ],
  },
  {
    slug: "proof-of-delivery",
    path: "/features/proof-of-delivery",
    navLabel: "Proof of delivery",
    badge: "Digital POD",
    plan: "Included on every plan",
    title: "Digital Proof of Delivery App for Hauliers | MOViDO",
    description:
      "Drivers capture proof of delivery on their phone: a photo, the recipient's signature and name, with the delivery time. Stored privately for your company and viewable by dispatch. Included on every MOViDO plan.",
    h1: "Digital proof of delivery with photo and signature",
    answer:
      "With MOViDO, drivers capture proof of delivery on their phone: a photo, the recipient's signature and their name, with the delivery time. The POD is stored privately for your company and dispatch can view it straight away. Digital POD is included on every plan.",
    sections: [
      {
        title: "How it works",
        points: [
          "The driver works through the stops on the job in their phone's browser.",
          "At the delivery they take a photo, ask the recipient to sign on the screen and enter the recipient's name.",
          "If the signal drops, the driver screen retries the upload automatically.",
          "Dispatch sees the job as delivered and can open the POD.",
        ],
      },
      {
        title: "Where the POD is kept",
        points: [
          "Photos and signatures are stored in your company's private storage, hosted in London.",
          "They are opened with short lived links, never public addresses.",
          "Every company's data is kept separate from every other company's.",
          "A job that carries proof of delivery cannot be deleted in the app.",
        ],
      },
    ],
    faqs: [
      {
        question: "What does a MOViDO proof of delivery record?",
        answer: "A photo, the recipient's signature and name, and the delivery time.",
      },
      {
        question: "Which plan includes proof of delivery?",
        answer: "Every plan, including Starter and the 14 day free trial.",
      },
      {
        question: "Who can see the POD?",
        answer:
          "Your own dispatch team. Files are private to your company and opened with short lived links.",
      },
      {
        question: "Do drivers need a special device?",
        answer: "No. Any iPhone or Android phone with a browser and a camera will do.",
      },
    ],
  },
  {
    slug: "route-planner",
    path: "/features/route-planner",
    navLabel: "Route planner",
    badge: "Truck routing",
    plan: "Professional plan",
    title: "HGV Route Planner with TomTom Truck Routing | MOViDO",
    description:
      "Put your stops in order for the shortest drive, then plan a TomTom truck route with live traffic and your vehicle's height, weight, width and length. Clean air zones flagged. Part of the MOViDO Professional plan.",
    h1: "HGV route planner with TomTom truck routing",
    answer:
      "The MOViDO route planner puts your stops in order for the shortest drive, then calculates a truck route with TomTom using live traffic and your vehicle's height, weight, width and length. Clean air and low emission zones on the route are flagged. The route planner is part of the Professional plan.",
    sections: [
      {
        title: "How the stops are ordered",
        points: [
          "Add pickups, stops and deliveries by postcode or address.",
          "MOViDO orders them by always driving to the nearest remaining stop.",
          "It shows an estimate of the distance saved compared with the order you entered, based on straight line distance.",
          "You can still drag stops into a different order yourself.",
        ],
      },
      {
        title: "Truck routing by TomTom",
        points: [
          "The route is calculated in truck mode with your vehicle's height, weight, width and length.",
          "Live traffic from TomTom is taken into account.",
          "8 clean air and low emission zones in England are marked. The markings are approximate, so check charges for your vehicle on GOV.UK.",
          "Save the planned route as a job.",
        ],
      },
      {
        title: "On the driver's phone",
        points: [
          "One tap opens the route in the phone's maps app.",
          "Routes are guidance only. Drivers stay responsible for road signs, height, width and weight limits and the law.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which plan includes the route planner?",
        answer: `The Professional plan, at £${PRICES.professional.monthly} per vehicle per month or £${PRICES.professional.annual} per vehicle per year. You can try it free for 14 days with up to 5 vehicles.`,
      },
      {
        question: "Does it use live traffic?",
        answer: "Yes. Truck routes are calculated by TomTom with live traffic.",
      },
      {
        question: "Which clean air zones are marked?",
        answer:
          "London LEZ and ULEZ, and the Birmingham, Bristol, Sheffield, Bradford, Bath, Portsmouth, and Newcastle and Gateshead Clean Air Zones. The markings are approximate.",
      },
      {
        question: "Can I see how it orders stops?",
        answer: "Yes. Try the stop sequencing demo on the home page with an example route out of Northampton.",
      },
    ],
  },
  {
    slug: "customer-tracking",
    path: "/features/customer-tracking",
    navLabel: "Customer tracking",
    badge: "Tracking links",
    plan: "Included on every plan",
    title: "Delivery Tracking Links for Your Customers | MOViDO",
    description:
      "Every MOViDO job gets a private tracking link. Customers see the delivery status, the ETA and the driver's position while the job is in progress, never the driver's phone number. Included on every plan.",
    h1: "Customer tracking links for every delivery",
    answer:
      "Every MOViDO job gets a private tracking link with a long random code. Your customer sees the delivery status, the ETA and, while the job is in progress, the driver's position on a map. They never see the driver's phone number or email address. Tracking links are included on every plan.",
    sections: [
      {
        title: "What your customer sees",
        points: [
          "The job reference, their name and the delivery address.",
          "The delivery status and the ETA.",
          "The vehicle and the driver's first name.",
          "The driver's position on a map, only while the job is in progress.",
          "The page refreshes itself every 15 seconds.",
        ],
      },
      {
        title: "Where the position comes from",
        points: [
          "Drivers share their phone's GPS from the MOViDO driver screen.",
          "Positions update about every 15 seconds while sharing is on.",
          "Phones pause sharing when the screen is off or the browser is closed.",
        ],
      },
      {
        title: "Privacy",
        points: [
          "Driver phone numbers and email addresses are never shown.",
          "Share the link only with the person receiving the delivery.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does my customer need an account?",
        answer: "No. The tracking link opens in any web browser.",
      },
      {
        question: "Can the customer see the driver's phone number?",
        answer: "No. Driver phone numbers and email addresses are never shown on the tracking page.",
      },
      {
        question: "When is the driver's position shown?",
        answer: "Only while the job is in progress and the driver is sharing their location.",
      },
      {
        question: "Which plan includes tracking links?",
        answer: "Every plan, including Starter and the 14 day free trial.",
      },
    ],
  },
];

export const featureByPath = (path: string) => FEATURE_PAGES.find((f) => f.path === path);
