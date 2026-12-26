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

const prompt = `
Today's date is ${today}. Search the web for recent software developer job openings posted in the last 1–3 days matching this tech stack and locations:
- Tech Stack: React Native, Expo, TypeScript, JavaScript, React, Node.js, Python, SQL Server, PostgreSQL, Enterprise ERP.
- Locations: India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote), Singapore, United States, Canada.

Return ONLY valid JSON (no markdown code fences) matching this exact schema:
{
  "jobs": [
    {
      "title": "Exact Job Title",
      "company": "Company Name",
      "location": "City, Country (Remote/Hybrid/Onsite)",
      "posted": "When posted (e.g., 1 day ago / Today)",
      "stack": ["Matched skills"],
      "description": "2-3 sentence summary of the role, responsibilities, and key requirements.",
      "url": "Direct URL from search results"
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

const fallbackSearchLinks = [
  { label: "Naukri — React Native Jobs", url: "https://www.naukri.com/react-native-jobs" },
  { label: "Naukri — Full Stack React Jobs", url: "https://www.naukri.com/full-stack-react-developer-jobs" },
  { label: "Indeed India — React Native & Expo", url: "https://in.indeed.com/q-react-native-expo-jobs.html" },
  { label: "Jobstreet Singapore — React Native Remote", url: "https://sg.jobstreet.com/react-native-remote-jobs" },
  { label: "Arc.dev — Remote React Native", url: "https://arc.dev/remote-jobs/react-native" }
];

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
        jobs: candidate.jobs,
        searchLinks: Array.isArray(candidate.searchLinks) && candidate.searchLinks.length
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
    jobs: [],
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

const htmlBody = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;">
    <h2 style="margin:0 0 4px 0;font-size:20px;color:#0f172a;">Daily Developer Job Digest</h2>
    <p style="margin:0 0 18px 0;font-size:13px;color:#64748b;">${escapeHtml(today)} &bull; React Native, Expo, TypeScript, React, Node.js, Python, SQL Server, PostgreSQL &amp; ERP</p>
    ${noticeHtml}
    ${jobCardsHtml}
    ${searchLinksHtml}
  </div>
`;

const plainTextBody = parsed.jobs.length
  ? parsed.jobs
      .map((job, idx) =>
        `${idx + 1}. ${job.title} — ${job.company} (${job.location})\n` +
        `   Posted: ${job.posted || "Recent"}\n` +
        `   Stack: ${(job.stack || []).join(", ")}\n` +
        `   ${job.description}\n` +
        `   Link: ${job.url || "N/A"}`
      )
      .join("\n\n")
  : `Fallback portal links:\n${parsed.searchLinks.map((l) => `- ${l.label}: ${l.url}`).join("\n")}`;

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
