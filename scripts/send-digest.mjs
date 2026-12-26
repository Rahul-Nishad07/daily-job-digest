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
  "Search results do not provide a live, verified past-24-hour feed with exact posting timestamps or confirmed open/closed status for every opening requested, so treat the leads below as active listings to verify directly on each board before applying.";

const defaultGapsNote =
  "Verify any missing city-specific (Raipur, Noida, Hyderabad, Pune, Gurugram), international (Singapore, US, Canada), or stack-specific (SQL Server, PostgreSQL, Enterprise ERP) listings directly on the portals below.";

const defaultFilterChecklist = [
  {
    region: "India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote)",
    portal: "Naukri & Indeed React Native/Expo",
    portalUrl: "https://www.naukri.com/reactnative-jobs",
    filter: "Set freshness to 1 day; filter by city, ERP, PostgreSQL, or SQL Server."
  },
  {
    region: "Singapore (Remote & Hybrid)",
    portal: "Indeed SG Remote React Native",
    portalUrl: "https://sg.indeed.com/q-react-native-developer-l-remote-jobs.html",
    filter: "Sort by newest listing date and filter Remote / Hybrid."
  },
  {
    region: "US, Canada & Global Remote",
    portal: "Instahyre, LinkedIn & Indeed",
    portalUrl: "https://www.instahyre.com/remote-python-full-stack-developer-jobs/?page=3",
    filter: 'Query ("React Native" OR "Expo") AND ("TypeScript" OR "Node.js" OR "Python") with Past 24 hours.'
  }
];

const fallbackSearchLinks = [
  { label: "Naukri — React Native Jobs", url: "https://www.naukri.com/react-native-jobs" },
  { label: "Naukri — Full Stack React Jobs", url: "https://www.naukri.com/full-stack-react-developer-jobs" },
  { label: "Indeed India — React Native & Expo", url: "https://in.indeed.com/q-react-native-expo-jobs.html" },
  { label: "Jobstreet Singapore — React Native Remote", url: "https://sg.jobstreet.com/react-native-remote-jobs" },
  { label: "Arc.dev — Remote React Native", url: "https://arc.dev/remote-jobs/react-native" }
];

const prompt = `
Today's date is ${today}. Search the web for recent software developer job openings posted in the last 1–3 days matching this tech stack and locations:
- Tech Stack: React Native, Expo, TypeScript, JavaScript, React, Node.js, Python, SQL Server, PostgreSQL, Enterprise ERP.
- Locations: India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote), Singapore, United States, Canada.

Return ONLY valid JSON (no markdown code fences) matching this exact schema:
{
  "disclaimer": "${defaultDisclaimer}",
  "jobs": [
    {
      "title": "Exact Job Title",
      "company": "Company Name",
      "location": "City, Country (Remote/Hybrid/Onsite)",
      "posted": "When posted (e.g., 1 day ago / Today / Unverified)",
      "stack": ["Matched skills"],
      "description": "2-3 sentence summary of the role, responsibilities, and key requirements.",
      "url": "Direct URL from search results"
    }
  ],
  "gapsNote": "Briefly note any requested regions (Raipur, Noida, Singapore, US, Canada) or stack items (SQL Server, PostgreSQL, ERP) without verified individual roles in this pass.",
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
      "label": "Platform & Region label",
      "url": "Direct job board search URL"
    }
  ]
}

Rules:
- Include 8 to 12 real, verifiable job openings found via Google Search across India, Singapore, US, and Canada.
- Never invent or guess URLs; use only URLs returned in search results or valid job-board search query URLs.
- Keep descriptions concise, concrete, and informative.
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

const models = ["gemini-3.6-flash", "gemini-3.5-flash"];
let parsed = null;
let lastError = null;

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
      lastError = new Error(`Gemini request failed on ${model} (${res.status}): ${bodyText.slice(0, 300)}`);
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
        jobs: candidate.jobs,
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
    lastError = new Error(`Model ${model} returned empty jobs array.`);
  } catch (err) {
    lastError = err;
  }
}

if (!parsed) {
  console.warn(`Falling back to portal digest: ${lastError?.message || "Unknown Gemini error"}`);
  parsed = {
    disclaimer: defaultDisclaimer,
    jobs: [],
    gapsNote: defaultGapsNote,
    filterChecklist: defaultFilterChecklist,
    searchLinks: fallbackSearchLinks,
    degraded: true,
    errorNote: lastError?.message || "Gemini API quota or transient error."
  };
}

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const jobCardsHtml = parsed.jobs
  .map((job) => {
    const skills = Array.isArray(job.stack) ? job.stack.map(escapeHtml).join(" · ") : "";
    const safeUrl = /^https?:\/\//i.test(job.url || "") ? escapeHtml(job.url) : "";
    return `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:14px;background:#ffffff;">
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-bottom:4px;">
          ${safeUrl ? `<a href="${safeUrl}" style="color:#1d4ed8;text-decoration:none;">${escapeHtml(job.title)}</a>` : escapeHtml(job.title)}
        </div>
        <div style="font-size:13px;color:#475569;margin-bottom:8px;">
          <strong>${escapeHtml(job.company)}</strong> &bull; ${escapeHtml(job.location)}
          ${job.posted ? ` &bull; <span style="color:#059669;">${escapeHtml(job.posted)}</span>` : ""}
        </div>
        ${skills ? `<div style="font-size:12px;color:#334155;background:#f1f5f9;display:inline-block;padding:4px 8px;border-radius:6px;margin-bottom:10px;">${skills}</div>` : ""}
        <p style="font-size:14px;line-height:1.5;color:#1e293b;margin:0 0 10px 0;">
          ${escapeHtml(job.description)}
        </p>
        ${safeUrl ? `<a href="${safeUrl}" style="font-size:13px;font-weight:600;color:#1d4ed8;text-decoration:none;">View Opening &rarr;</a>` : ""}
      </div>
    `;
  })
  .join("");

const searchLinksHtml = parsed.searchLinks.length
  ? `
    <h3 style="font-size:15px;color:#0f172a;margin:20px 0 8px 0;">Quick Job-Board Searches</h3>
    <ul style="padding-left:18px;margin:0;color:#334155;font-size:13px;line-height:1.7;">
      ${parsed.searchLinks
        .filter((item) => /^https?:\/\//i.test(item.url || ""))
        .map((item) => `<li><a href="${escapeHtml(item.url)}" style="color:#1d4ed8;">${escapeHtml(item.label)}</a></li>`)
        .join("")}
    </ul>
  `
  : "";

const noticeHtml = parsed.degraded
  ? `<div style="border:1px solid #f59e0b;background:#fffbeb;color:#92400e;padding:12px;border-radius:8px;margin-bottom:16px;font-size:13px;">
       Gemini search could not return structured jobs today (${escapeHtml(parsed.errorNote)}). Use the portal links below to check fresh openings.
     </div>`
  : "";

const checklist =
  Array.isArray(parsed.filterChecklist) && parsed.filterChecklist.length
    ? parsed.filterChecklist
    : defaultFilterChecklist;

const disclaimerText = parsed.disclaimer || defaultDisclaimer;

const checklistHtml = `
  <h3 style="font-size:15px;color:#0f172a;margin:22px 0 8px 0;">Direct Filter Checklist</h3>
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

const gapsHtml = parsed.gapsNote?.trim()
  ? `
    <div style="border-left:4px solid #64748b;background:#f1f5f9;padding:10px 14px;margin:16px 0;font-size:13px;color:#334155;">
      <strong>Verification Gaps:</strong> ${escapeHtml(parsed.gapsNote.trim())}
    </div>
  `
  : "";

const htmlBody = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;">
    <h2 style="margin:0 0 4px 0;font-size:20px;color:#0f172a;">Daily Developer Job Digest</h2>
    <p style="margin:0 0 12px 0;font-size:13px;color:#64748b;">${escapeHtml(today)} &bull; React Native, Expo, TypeScript, React, Node.js, Python, SQL Server, PostgreSQL &amp; ERP</p>
    <p style="margin:0 0 16px 0;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:12.5px;line-height:1.5;color:#78350f;">
      ${escapeHtml(disclaimerText)}
    </p>
    ${noticeHtml}
    ${jobCardsHtml}
    ${gapsHtml}
    ${checklistHtml}
    ${searchLinksHtml}
  </div>
`;

const plainTextBody = [
  disclaimerText,
  "",
  parsed.jobs.length
    ? parsed.jobs
        .map(
          (job, idx) =>
            `${idx + 1}. ${job.title} — ${job.company} (${job.location})\n` +
            `   Posted: ${job.posted || "Unverified"}\n` +
            `   Stack: ${(job.stack || []).join(", ")}\n` +
            `   ${job.description}\n` +
            `   Link: ${job.url || "N/A"}`
        )
        .join("\n\n")
    : "No structured jobs returned in this pass.",
  parsed.gapsNote?.trim() ? `\nVerification Gaps: ${parsed.gapsNote.trim()}` : "",
  "\nDirect Filter Checklist:\n" +
    checklist.map((r) => `- ${r.region} | ${r.portal} (${r.portalUrl}): ${r.filter}`).join("\n"),
  parsed.searchLinks.length
    ? "\nQuick Job-Board Searches:\n" +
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
  subject: `Daily Developer Job Digest (${today}) — ${parsed.jobs.length} Roles`,
  text: plainTextBody,
  html: htmlBody
});

console.log(`Email sent to ${recipientEmail} with ${parsed.jobs.length} jobs.`);
