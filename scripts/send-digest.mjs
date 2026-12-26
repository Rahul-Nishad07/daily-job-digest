import nodemailer from "nodemailer";

const apiKey = process.env.GEMINI_API_KEY;
const gmailUser = process.env.GMAIL_USER;
const gmailPass = process.env.GMAIL_PASS;
const recipientEmail = process.env.RECIPIENT_EMAIL || gmailUser;

if (!apiKey || !gmailUser || !gmailPass || !recipientEmail) {
  throw new Error(
    "Missing required environment variables (GEMINI_API_KEY, GMAIL_USER, GMAIL_PASS, RECIPIENT_EMAIL)."
  );
}

const today = new Date().toLocaleDateString("en-US", {
  timeZone: "Asia/Kolkata",
  month: "short",
  day: "2-digit",
  year: "numeric"
});

const defaultDisclaimer =
  "Active software developer, React Native, full-stack, and ERP leads from the latest search pass (verify posting freshness and open status on each board before applying). Search results do not provide a live, verified past-24-hour feed with exact posting timestamps or confirmed open/closed status for every opening requested.";

const defaultGapsNote =
  "Verify Raipur, Singapore, Canada, and stack-specific SQL Server / PostgreSQL / Enterprise ERP openings directly on the portals below.";

const defaultFilterChecklist = [
  {
    region: "India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote)",
    portal: "Naukri & Indeed React Native/Expo",
    portalUrl: "https://www.naukri.com/typescript-jobs",
    filter: "Set freshness to 1 day; filter by city, ERP, PostgreSQL, or SQL Server."
  },
  {
    region: "Singapore (Remote & Hybrid)",
    portal: "Naukri Singapore Full-Stack",
    portalUrl: "https://www.naukri.com/full-stack-developer-jobs-in-singapore",
    filter: "Sort by newest listing date and filter Remote / Hybrid."
  },
  {
    region: "US, Canada & Global Remote",
    portal: "Weekday US Full-Stack & Boards",
    portalUrl: "https://www.weekday.works/jobs/full-stack-developer-jobs-in-usa-4",
    filter: 'Query ("React Native" OR "Expo") AND ("TypeScript" OR "Node.js" OR "Python") with Past 24 hours.'
  }
];

const curatedFallbackJobs = [
  {
    title: "Frontend Developer (React/Next.js + TypeScript + Tailwind CSS)",
    company: "Plux Infosystems Noida",
    location: "Noida",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React", "Next.js", "TypeScript", "Tailwind CSS"],
    description: "Frontend role building TypeScript and React/Next.js interfaces.",
    url: "https://www.naukri.com/typescript-jobs"
  },
  {
    title: "Middle Frontend Engineer (React, TypeScript) #6188",
    company: "N-iX LTD",
    location: "Remote",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React", "TypeScript"],
    description: "Remote frontend engineering opening focused on React and TypeScript.",
    url: "https://www.naukri.com/typescript-jobs"
  },
  {
    title: "Frontend Engineer (React.js, TypeScript, GitHub)",
    company: "Infosys",
    location: "Hybrid: Hyderabad, Pune, Bengaluru; 6–11 Yrs",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React.js", "TypeScript", "GitHub"],
    description: "Hybrid enterprise frontend engineering role.",
    url: "https://www.naukri.com/typescript-jobs"
  },
  {
    title: "React Native Mobile App Developer",
    company: "CT Software",
    location: "Gurugram",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React Native", "JavaScript", "TypeScript", "Expo"],
    description: "Mobile app development covering React Native, Expo/CLI workflows, and APIs.",
    url: "https://in.indeed.com/q-react-native-expo-jobs.html"
  },
  {
    title: "React Native Developer",
    company: "KikBak Financial",
    location: "Gurugram",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React Native", "Android", "iOS"],
    description: "Cross-platform React Native engineering and maintenance.",
    url: "https://in.indeed.com/q-react-native-expo-jobs.html"
  },
  {
    title: "FE Developer | React Native",
    company: "Photon / Fiserv",
    location: "Hybrid Remote, India; 3–6 yrs",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React Native", "TypeScript"],
    description: "Hybrid remote React Native role for scalable mobile applications.",
    url: "https://in.indeed.com/q-react-native-expo-jobs.html"
  },
  {
    title: "Mobile Engineer - React Native (100% Remote)",
    company: "Tether Operations Limited",
    location: "Bengaluru / Remote",
    group: "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
    posted: "Unverified snapshot",
    stack: ["React Native", "Mobile"],
    description: "Remote React Native engineer working on native integrations and release builds.",
    url: "https://in.indeed.com/q-react-native-expo-jobs.html"
  },
  {
    title: "Staff Engineer, ERP / ERP Dynamics",
    company: "Nagarro",
    location: "Remote",
    group: "Enterprise ERP & Database-Adjacent",
    posted: "Unverified snapshot",
    stack: ["Enterprise ERP", "Dynamics"],
    description: "Enterprise ERP engineering and customization.",
    url: "https://in.indeed.com/q-erp-software-developer-jobs.html"
  },
  {
    title: "Application Developer – IFS Cloud",
    company: "Wilhelmsen",
    location: "Remote",
    group: "Enterprise ERP & Database-Adjacent",
    posted: "Unverified snapshot",
    stack: ["IFS Cloud", "ERP"],
    description: "Enterprise application development within IFS Cloud.",
    url: "https://in.indeed.com/q-erp-software-developer-jobs.html"
  },
  {
    title: "Odoo / Python Developer – ERPNext & Frappe",
    company: "Tridots Tech",
    location: "Chennai",
    group: "Enterprise ERP & Database-Adjacent",
    posted: "Unverified snapshot",
    stack: ["Python", "Odoo", "ERPNext", "Frappe"],
    description: "Python-based ERP implementation and module customization.",
    url: "https://in.indeed.com/q-erp-software-developer-jobs.html"
  },
  {
    title: "Senior Full-Stack Engineer (Node.js/NestJS/React.js)",
    company: "Curotec",
    location: "Remote, US",
    group: "US & Global Remote",
    posted: "Unverified snapshot",
    stack: ["Node.js", "NestJS", "React.js", "PostgreSQL"],
    description: "Remote full-stack JavaScript/TypeScript engineering.",
    url: "https://www.indeed.com/q-nodejs-postgresql-l-remote-jobs.html"
  },
  {
    title: "Backend Engineer (Node.js & Python)",
    company: "Deepshot Labs",
    location: "Remote",
    group: "US & Global Remote",
    posted: "Unverified snapshot",
    stack: ["Node.js", "Python", "PostgreSQL"],
    description: "Backend API and service development across Node.js and Python.",
    url: "https://www.indeed.com/q-nodejs-postgresql-l-remote-jobs.html"
  },
  {
    title: "PostgreSQL Database DevOps Engineer",
    company: "Pennant Solutions Group",
    location: "Remote, US",
    group: "US & Global Remote",
    posted: "Unverified snapshot",
    stack: ["PostgreSQL", "DevOps"],
    description: "PostgreSQL operations, migrations, and automation.",
    url: "https://www.indeed.com/q-nodejs-postgresql-l-remote-jobs.html"
  }
];

const fallbackSearchLinks = [
  { label: "Naukri TypeScript / React Native", url: "https://www.naukri.com/typescript-jobs" },
  { label: "Naukri Singapore Full-Stack", url: "https://www.naukri.com/full-stack-developer-jobs-in-singapore" },
  { label: "US Full-Stack", url: "https://www.weekday.works/jobs/full-stack-developer-jobs-in-usa-4" }
];

const prompt = `
Today's date is ${today}. Search the web for recent software developer job openings matching this tech stack and locations:
- Tech Stack: React Native, Expo, TypeScript, JavaScript, React, Node.js, Python, SQL Server, PostgreSQL, Enterprise ERP.
- Locations: India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote), Singapore, United States, Canada.

Return ONLY valid JSON (no markdown code fences) matching this exact schema:
{
  "disclaimer": "${defaultDisclaimer}",
  "jobs": [
    {
      "title": "Exact Job Title",
      "company": "Company Name",
      "location": "City / Hybrid / Remote details",
      "group": "India (Hyderabad, Pune, Gurugram, Noida & Remote) | Enterprise ERP & Database-Adjacent | US & Global Remote",
      "posted": "When posted or Unverified",
      "stack": ["Matched skills"],
      "description": "1-2 sentence summary of the role and requirements.",
      "url": "Direct URL from search results"
    }
  ],
  "gapsNote": "Briefly note any missing cities (Raipur, Noida, Hyderabad, Pune, Gurugram), countries (Singapore, US, Canada), or stack items (SQL Server, PostgreSQL, ERP).",
  "filterChecklist": [
    {
      "region": "Target region",
      "portal": "Board name",
      "portalUrl": "https://...",
      "filter": "Exact filter to apply"
    }
  ],
  "searchLinks": [
    {
      "label": "Label (e.g. Naukri TypeScript / React Native)",
      "url": "Direct job board search URL"
    }
  ]
}

Rules:
- Include 8 to 13 real job openings found via Google Search with real company names; never invent URLs.
`.trim();

const extractJsonObject = (text) => {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("No valid JSON object found in response.");
  }
};

const normalizeGroup = (job) => {
  const raw = String(job.group || "").toLowerCase();
  const stackText = `${job.title || ""} ${(job.stack || []).join(" ")}`.toLowerCase();
  const locText = String(job.location || "").toLowerCase();

  if (raw.includes("erp") || stackText.includes("erp") || stackText.includes("odoo") || stackText.includes("ifs")) {
    return "Enterprise ERP & Database-Adjacent";
  }
  if (
    raw.includes("us") ||
    raw.includes("global") ||
    raw.includes("canada") ||
    raw.includes("singapore") ||
    locText.includes(", us") ||
    locText.includes("canada") ||
    locText.includes("singapore")
  ) {
    return "US & Global Remote";
  }
  return "India (Hyderabad, Pune, Gurugram, Noida & Remote)";
};

const models = ["gemini-3.6-flash", "gemini-3.5-flash"];
const errors = [];
let parsed = null;

for (const model of models) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }]
      })
    });

    if (!res.ok) {
      const bodyText = await res.text();
      errors.push(`${model} (${res.status}): ${bodyText.slice(0, 180)}`);
      continue;
    }

    const data = await res.json();
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("\n")
      .trim();

    const candidate = extractJsonObject(rawText);
    if (Array.isArray(candidate?.jobs) && candidate.jobs.length > 0) {
      parsed = {
        disclaimer: candidate.disclaimer || defaultDisclaimer,
        jobs: candidate.jobs.map((job) => ({ ...job, group: normalizeGroup(job) })),
        gapsNote: candidate.gapsNote || defaultGapsNote,
        filterChecklist:
          Array.isArray(candidate.filterChecklist) && candidate.filterChecklist.length
            ? candidate.filterChecklist
            : defaultFilterChecklist,
        searchLinks:
          Array.isArray(candidate.searchLinks) && candidate.searchLinks.length
            ? candidate.searchLinks
            : fallbackSearchLinks,
        degraded: false
      };
      break;
    }
    errors.push(`${model}: empty jobs array`);
  } catch (err) {
    errors.push(`${model}: ${err.message}`);
  }
}

if (!parsed) {
  const summary = errors.join(" | ") || "Unknown Gemini error";
  console.warn(`Falling back to curated snapshot digest: ${summary}`);
  parsed = {
    disclaimer: defaultDisclaimer,
    jobs: curatedFallbackJobs,
    gapsNote: `${defaultGapsNote} (Fallback snapshot used due to API quota/error: ${summary})`,
    filterChecklist: defaultFilterChecklist,
    searchLinks: fallbackSearchLinks,
    degraded: true,
    errorNote: summary
  };
}

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const groupOrder = [
  "India (Hyderabad, Pune, Gurugram, Noida & Remote)",
  "Enterprise ERP & Database-Adjacent",
  "US & Global Remote"
];

const groupedJobsHtml = groupOrder
  .map((groupName) => {
    const items = parsed.jobs.filter((job) => normalizeGroup(job) === groupName);
    if (!items.length) return "";

    const rowsHtml = items
      .map((job) => {
        const safeUrl = /^https?:\/\//i.test(job.url || "") ? escapeHtml(job.url) : "";
        const skills = Array.isArray(job.stack) && job.stack.length
          ? ` <span style="color:#475569;">[${escapeHtml(job.stack.join(", "))}]</span>`
          : "";
        return `
          <li style="margin-bottom:10px;line-height:1.5;">
            <strong>${escapeHtml(job.title || "Role")}</strong>
            &mdash; <strong>${escapeHtml(job.company || "Company")}</strong>
            ${job.location ? ` (${escapeHtml(job.location)})` : ""}
            ${safeUrl ? ` &middot; <a href="${safeUrl}" style="color:#1d4ed8;">${safeUrl}</a>` : ""}
            ${skills}
            ${job.description ? `<div style="font-size:12.5px;color:#475569;margin-top:2px;">${escapeHtml(job.description)}</div>` : ""}
          </li>
        `;
      })
      .join("");

    return `
      <h3 style="font-size:15px;color:#0f172a;margin:18px 0 8px 0;">${escapeHtml(groupName)}</h3>
      <ul style="padding-left:18px;margin:0 0 12px 0;font-size:13.5px;color:#1e293b;">
        ${rowsHtml}
      </ul>
    `;
  })
  .join("");

const checklist =
  Array.isArray(parsed.filterChecklist) && parsed.filterChecklist.length
    ? parsed.filterChecklist
    : defaultFilterChecklist;

const checklistHtml = `
  <h3 style="font-size:15px;color:#0f172a;margin:20px 0 8px 0;">Direct Filter Checklist</h3>
  <table style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #e2e8f0;font-size:12px;color:#1e293b;">
    <thead>
      <tr style="background:#f1f5f9;text-align:left;">
        <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Region / Focus</th>
        <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Portal</th>
        <th style="padding:8px 10px;border-bottom:1px solid #cbd5e1;">Filter to Apply</th>
      </tr>
    </thead>
    <tbody>
      ${checklist
        .map((row) => {
          const safePortalUrl = /^https?:\/\//i.test(row.portalUrl || "")
            ? `<a href="${escapeHtml(row.portalUrl)}" style="color:#1d4ed8;">${escapeHtml(row.portal)}</a>`
            : escapeHtml(row.portal || "");
          return `
            <tr>
              <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;"><strong>${escapeHtml(row.region || "")}</strong></td>
              <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${safePortalUrl}</td>
              <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(row.filter || "")}</td>
            </tr>
          `;
        })
        .join("")}
    </tbody>
  </table>
`;

const searchLinksHtml = parsed.searchLinks.length
  ? `
    <h3 style="font-size:15px;color:#0f172a;margin:20px 0 8px 0;">Portals to check for 24h filters (Raipur, Singapore, Canada)</h3>
    <ul style="padding-left:18px;margin:0;color:#334155;font-size:13px;line-height:1.7;">
      ${parsed.searchLinks
        .filter((item) => /^https?:\/\//i.test(item.url || ""))
        .map((item) => `<li>${escapeHtml(item.label)}: <a href="${escapeHtml(item.url)}" style="color:#1d4ed8;">${escapeHtml(item.url)}</a></li>`)
        .join("")}
    </ul>
  `
  : "";

const noticeHtml = parsed.degraded
  ? `<div style="border:1px solid #f59e0b;background:#fffbeb;color:#92400e;padding:10px 12px;border-radius:8px;margin-bottom:14px;font-size:12.5px;">
       Live Gemini search hit a quota/error limit today (${escapeHtml(parsed.errorNote)}), so saved snapshot leads are shown below.
     </div>`
  : "";

const gapsHtml = parsed.gapsNote?.trim()
  ? `
    <div style="border-left:4px solid #64748b;background:#f1f5f9;padding:10px 14px;margin:16px 0;font-size:13px;color:#334155;">
      <strong>Verification Gaps:</strong> ${escapeHtml(parsed.gapsNote.trim())}
    </div>
  `
  : "";

const htmlBody = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;padding:20px;background:#ffffff;color:#0f172a;">
    <p style="margin:0 0 10px 0;font-size:14px;">Hi Rahul,</p>
    <p style="margin:0 0 14px 0;font-size:13.5px;line-height:1.5;color:#334155;">
      ${escapeHtml(parsed.disclaimer || defaultDisclaimer)}
    </p>
    ${noticeHtml}
    ${groupedJobsHtml}
    ${gapsHtml}
    ${checklistHtml}
    ${searchLinksHtml}
  </div>
`;

const plainTextGroups = groupOrder
  .map((groupName) => {
    const items = parsed.jobs.filter((job) => normalizeGroup(job) === groupName);
    if (!items.length) return "";
    const lines = items.map((job) => {
      const stackStr = Array.isArray(job.stack) && job.stack.length ? ` [${job.stack.join(", ")}]` : "";
      const descStr = job.description ? `\n  ${job.description}` : "";
      return `- ${job.title} — ${job.company} (${job.location})${stackStr} · ${job.url || "N/A"}${descStr}`;
    });
    return `${groupName}\n\n${lines.join("\n")}`;
  })
  .filter(Boolean)
  .join("\n\n");

const plainTextBody = [
  "Hi Rahul,",
  "",
  parsed.disclaimer || defaultDisclaimer,
  parsed.degraded ? `\nNote: Live Gemini search hit quota/error (${parsed.errorNote}); showing snapshot leads.` : "",
  "",
  plainTextGroups,
  parsed.gapsNote?.trim() ? `\nVerification Gaps: ${parsed.gapsNote.trim()}` : "",
  "\nDirect Filter Checklist:\n" +
    checklist.map((r) => `- ${r.region} | ${r.portal} (${r.portalUrl}): ${r.filter}`).join("\n"),
  parsed.searchLinks.length
    ? "\nPortals to check for 24h filters (Raipur, Singapore, Canada):\n" +
      parsed.searchLinks.map((l) => `- ${l.label}: ${l.url}`).join("\n")
    : ""
]
  .filter(Boolean)
  .join("\n");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: gmailUser,
    pass: gmailPass
  }
});

await transporter.sendMail({
  from: `"Daily Developer Job Digest" <${gmailUser}>`,
  to: recipientEmail,
  subject: `Daily Dev Job Leads — React Native, TypeScript, Node.js, Python & ERP (${today})`,
  text: plainTextBody,
  html: htmlBody
});

console.log(`Email sent to ${recipientEmail} with ${parsed.jobs.length} jobs.`);
