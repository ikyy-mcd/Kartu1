import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const recentSends = new Map<string, number>();

const responseHeaders = (origin: string | null, allowedOrigins: string[]) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Vary": "Origin"
});

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  headers: Record<string, string>
) {
  return new Response(JSON.stringify(body), { status, headers });
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] || character);
}

function isSubmission(
  value: unknown
): value is { answers: Array<{ answer: string }>; message?: string | null } {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("answers" in value)) return false;
  const answers = value.answers;
  if (!Array.isArray(answers) || answers.length !== 2) return false;
  const answersValid = answers.every((answer) => {
    if (!answer || typeof answer !== "object" || Array.isArray(answer) || !("answer" in answer)) return false;
    return typeof answer.answer === "string";
  });
  return answersValid &&
    (!("message" in value) || value.message === undefined || value.message === null || typeof value.message === "string");
}

Deno.serve(async (request: Request) => {
  const allowedOrigins = (Deno.env.get("ALLOWED_ORIGIN") ||
    "http://localhost:5500,https://ikyy-mcd.github.io")
    .split(",")
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter(Boolean);
  const origin = request.headers.get("origin");
  const headers = responseHeaders(origin, allowedOrigins);

  if (allowedOrigins.length === 0) {
    return jsonResponse(500, { error: "Email service is not configured." }, headers);
  }
  if (!origin || !allowedOrigins.includes(origin)) {
    return jsonResponse(403, { error: "Origin is not allowed." }, headers);
  }
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." }, headers);
  }

  const apiKey = Deno.env.get("MAILERSEND_API_KEY");
  const senderEmail = Deno.env.get("MAILERSEND_FROM_EMAIL") ||
    "noreply@test-69oxl5enppxl785k.mlsender.net";
  const senderName = Deno.env.get("MAILERSEND_FROM_NAME") || "Can We Talk";
  const recipient = Deno.env.get("MAILERSEND_RECIPIENT_EMAIL") ||
    "mr.x.198773@gmail.com";
  if (!apiKey || !senderEmail || !recipient) {
    return jsonResponse(500, { error: "Email service is not configured." }, headers);
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp = forwardedFor?.split(",")[0].trim() || "unknown";
  const now = Date.now();
  const lastSent = recentSends.get(clientIp);
  if (lastSent && now - lastSent < 60_000) {
    return jsonResponse(429, { error: "Please wait before sending another response." }, headers);
  }
  if (recentSends.size > 2000) {
    for (const [ip, timestamp] of recentSends) {
      if (now - timestamp > 10 * 60_000) recentSends.delete(ip);
    }
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: "Invalid request body." }, headers);
  }

  if (!isSubmission(payload)) {
    return jsonResponse(400, { error: "Invalid response data." }, headers);
  }
  const firstAnswer = payload.answers[0].answer;
  const secondAnswer = payload.answers[1].answer;
  const message = payload.message ?? "";
  if (
    !["Iya, ingat.", "Hmm, sedikit lupa."].includes(firstAnswer) ||
    !["Iya, marah.", "Enggak kok."].includes(secondAnswer) ||
    message.length > 2000
  ) {
    return jsonResponse(400, { error: "Invalid response data." }, headers);
  }

  const cleanMessage = message.trim();
  const escapedMessage = escapeHtml(cleanMessage).replace(/\r?\n/g, "<br>");
  const emailText = [
    "Jawaban kartu Can We Talk for a Moment?",
    "",
    `Masih ingat tentang LIVE TikTok? ${firstAnswer}`,
    `Kamu marah ga? ${secondAnswer}`,
    "",
    "Pesan:",
    cleanMessage || "(Tidak ada pesan tambahan)"
  ].join("\n");
  const emailHtml = [
    "<h2>Jawaban kartu Can We Talk for a Moment?</h2>",
    `<p><strong>Masih ingat tentang LIVE TikTok?</strong> ${escapeHtml(firstAnswer)}</p>`,
    `<p><strong>Kamu marah ga?</strong> ${escapeHtml(secondAnswer)}</p>`,
    `<p><strong>Pesan:</strong><br>${escapedMessage || "(Tidak ada pesan tambahan)"}</p>`
  ].join("");

  recentSends.set(clientIp, now);
  let mailerSendResponse: Response;
  try {
    mailerSendResponse = await fetch("https://api.mailersend.com/v1/email", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: { email: senderEmail, name: senderName },
        to: [{ email: recipient }],
        subject: "Jawaban kartu: Can We Talk for a Moment?",
        text: emailText,
        html: emailHtml
      })
    });
  } catch (error) {
    console.error("Could not reach MailerSend:", error);
    if (recentSends.get(clientIp) === now) recentSends.delete(clientIp);
    return jsonResponse(502, { error: "Email provider is unavailable." }, headers);
  }

  if (mailerSendResponse.headers.get("x-send-paused") === "true") {
    console.error("MailerSend accepted the request but paused sending.");
    if (recentSends.get(clientIp) === now) recentSends.delete(clientIp);
    return jsonResponse(502, { error: "Email sending is paused in MailerSend." }, headers);
  }

  if (!mailerSendResponse.ok) {
    console.error("MailerSend rejected an email with status:", mailerSendResponse.status);
    if (recentSends.get(clientIp) === now) recentSends.delete(clientIp);
    return jsonResponse(502, { error: "Email provider could not send the message." }, headers);
  }

  return jsonResponse(200, {
    ok: true,
    messageId: mailerSendResponse.headers.get("x-message-id")
  }, headers);
});
