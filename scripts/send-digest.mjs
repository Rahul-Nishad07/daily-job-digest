import nodemailer from "nodemailer";

const apiKey = process.env.GEMINI_API_KEY;
const gmailUser = process.env.GMAIL_USER;
const gmailPass = process.env.GMAIL_PASS;
const recipientEmail = process.env.RECIPIENT_EMAIL || gmailUser;

if (!apiKey || !gmailUser || !gmailPass || !recipientEmail) {
  throw new Error("Missing required environment variables (GEMINI_API_KEY, GMAIL_USER, GMAIL_PASS, RECIPIENT_EMAIL).");
}

const prompt = [
  "Generate a daily developer job-hunting digest based on this stack:",
  "React Native, Expo, TypeScript, JavaScript, React, Node.js, Python, SQL Server, PostgreSQL, Enterprise ERP.",
  "Target locations and modes: India (Hyderabad, Pune, Raipur, Gurugram, Noida, Remote), Singapore, United States, Canada.",
  "Provide high-fit role titles, tailored job-board search queries for LinkedIn, Naukri, Indeed, and Jobstreet, and a short daily outreach/prep checklist.",
  "Do not invent job URLs or claim live real-time openings without search."
].join(" ");

const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash"];
let digestText = "";
let lastError = null;

for (const model of models) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  if (res.ok) {
    const data = await res.json();
    digestText = (data?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("\n")
      .trim();
    if (digestText) break;
  }

  lastError = new Error(`Gemini request failed on ${model} (${res.status}): ${await res.text()}`);
}

if (!digestText) {
  throw lastError || new Error("No job digest content returned.");
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: gmailUser,
    pass: gmailPass
  }
});

const today = new Date().toLocaleDateString("en-US", {
  timeZone: "Asia/Kolkata",
  month: "short",
  day: "2-digit",
  year: "numeric"
});

await transporter.sendMail({
  from: `"Daily Dev Job Digest" <${gmailUser}>`,
  to: recipientEmail,
  subject: `Daily Dev Job Digest (${today})`,
  text: digestText
});

console.log("Email sent to", recipientEmail);
