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
Today's date is ${today}. Search the web for recent software developer job openings posted in the last 1-3 days matching this tech stack and locations:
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

const fallbackDigest = {
  quotaFallback: true,
  jobs: [],
  searchLinks: [
    {
      label: "LinkedIn — React Native / TypeScript / Node.js / PostgreSQL",
      url: "https://www.linkedin.com/jobs/search/?keywords=React%20Native%20TypeScript%20Node.js%20PostgreSQL"
    },
    {
      label: "Naukri — Full Stack React & Node Jobs (India)",
      url: "https://www.naukri.com/full-stack-react-developer-jobs"
    },
    {
      label: "Jobstreet Singapore — React Native & Remote Roles",
      url: "https://sg.jobstreet.com/react-native-remote-jobs"
    },
    {
      label: "Indeed — React Native & Full Stack Openings",
      url: "https://www.indeed.com/jobs?q=React+Native+TypeScript+Node+PostgreSQL"
    }
  ]
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractJsonObject(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in model response.");
  }
  return JSON.parse(text.slice(start, end + 1));
}

const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash"];
let parsed = null;
let lastError = null;
let hitQuota = false;

for (const model of models) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }]
      })
    });

    if (res.status === 429) {
      hitQuota = true;
      lastError = new Error(`Gemini ${model} quota/rate limit (429): ${await res.text()}`);
      if (attempt < 2) {
        await sleep(3000);
        continue;
      }
      break;
    }

    if (!res.ok) {
      lastError = new Error(
        `Gemini request failed on ${model} (${res.status}): ${await res.text()}`
      );
      break;
    }

    const data = await res.json();
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("\n")
      .trim();

    try {
      const candidate = extractJsonObject(rawText);
      if (Array.isArray(candidate?.jobs) && candidate.jobs.length > 0) {
        parsed = candidate;
        break;
      }
      lastError = new Error(`Model ${model} returned an empty jobs array.`);
    } catch (err) {
      lastError = new Error(
        `Failed to parse JSON from ${model}: ${err.message}\nRaw: ${rawText.slice(0, 400)}`
      );
    }
    break;
  }

  if (parsed) break;
}

if (!parsed && hitQuota) {
  console.warn("Gemini API returned 429 quota limit; sending fallback search links email.");
  parsed = fallbackDigest;
} else if (!parsed) {
  throw lastError || new Error("No structured job results returned.");
}

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const jobCardsHtml = (parsed.jobs || [])
  .map((job) => {
    const skills = Array.isArray(job.stack) ? job.stack.map(escapeHtml).join(" · ") : "";
    const safeUrl = /^https?:\/\//i.test(job.url || "") ? escapeHtml(job.url) : "";
    return `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:14px;background:#ffffff;">
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-bottom:4px;">
          ${
            safeUrl
              ? `<a href="${safeUrl}" style="color:#1d4ed8;text-decoration:none;">${escapeHtml(
                  job.title
                )}</a>`
              : escapeHtml(job.title)
          }
        </div>
        <div style="font-size:13px;color:#475569;margin-bottom:8px;">
          <strong>${escapeHtml(job.company || "Company")}</strong> &bull; ${escapeHtml(
            job.location || "Remote"
          )}
          ${
            job.posted
              ? ` &bull; <span style="color:#059669;">${escapeHtml(job.posted)}</span>`
              : ""
          }
        </div>
        ${
          skills
            ? `<div style="font-size:12px;color:#334155;background:#f1f5f9;display:inline-block;padding:4px 8px;border-radius:6px;margin-bottom:10px;">${skills}</div>`
            : ""
        }
        <p style="font-size:14px;line-height:1.5;color:#1e293b;margin:0 0 10px 0;">
          ${escapeHtml(job.description || "")}
        </p>
        ${
          safeUrl
            ? `<a href="${safeUrl}" style="font-size:13px;font-weight:600;color:#1d4ed8;text-decoration:none;">View Opening &rarr;</a>`
            : ""
        }
      </div>
    `;
  })
  .join("");

const quotaNoticeHtml = parsed.quotaFallback
  ? `
    <div style="border:1px solid #fcd34d;background:#fffbeb;color:#92400e;padding:12px 14px;border-radius:8px;font-size:13px;margin-bottom:16px;">
      Gemini API quota (HTTP 429) was reached for this run, so direct job-board links for your stack and locations are included below.
    </div>
  `
  : "";

const searchLinksHtml =
  Array.isArray(parsed.searchLinks) && parsed.searchLinks.length
    ? `
    <h3 style="font-size:15px;color:#0f172a;margin:20px 0 8px 0;">Quick Job-Board Searches</h3>
    <ul style="padding-left:18px;margin:0;color:#334155;font-size:13px;line-height:1.7;">
      ${parsed.searchLinks
        .filter((item) => /^https?:\/\//i.test(item.url || ""))
        .map(
          (item) =>
            `<li><a href="${escapeHtml(item.url)}" style="color:#1d4ed8;">${escapeHtml(
              item.label
            )}</a></li>`
        )
        .join("")}
    </ul>
  `
    : "";

const htmlBody = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;">
    <h2 style="margin:0 0 4px 0;font-size:20px;color:#0f172a;">Daily Developer Job Digest</h2>
    <p style="margin:0 0 18px 0;font-size:13px;color:#64748b;">${escapeHtml(
      today
    )} &bull; React Native, Expo, TypeScript, React, Node.js, Python, SQL Server, PostgreSQL &amp; ERP</p>
    ${quotaNoticeHtml}
    ${jobCardsHtml}
    ${searchLinksHtml}
  </div>
`;

const plainTextBody = parsed.quotaFallback
  ? `Daily Developer Job Digest (${today})\nGemini API quota (429) was reached; use these search links:\n` +
    (parsed.searchLinks || []).map((s) => `- ${s.label}: ${s.url}`).join("\n")
  : parsed.jobs
      .map(
        (job, idx) =>
          `${idx + 1}. ${job.title} — ${job.company || "Company"} (${job.location || "Remote"})\n` +
          `   Posted: ${job.posted || "Recent"}\n` +
          `   Stack: ${(job.stack || []).join(", ")}\n` +
          `   ${job.description || ""}\n` +
          `   Link: ${job.url || "N/A"}`
      )
      .join("\n\n");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: gmailUser,
    pass: gmailPass
  }
});

const subjectText = parsed.quotaFallback
  ? `Daily Dev Job Digest (${today}) — Search Links`
  : `Daily Dev Job Digest (${today}) — ${parsed.jobs.length} Roles`;

await transporter.sendMail({
  from: `"Daily Dev Job Digest" <${gmailUser}>`,
  to: recipientEmail,
  subject: subjectText,
  text: plainTextBody,
  html: htmlBody
});

console.log(`Email sent to ${recipientEmail} (${parsed.jobs.length} jobs).`);
