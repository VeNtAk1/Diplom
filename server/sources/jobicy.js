const API_URL = "https://jobicy.com/api/jobs";

function toNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

function toDate(value) {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Преобразуем HTML-описание в обычный текст для PostgreSQL и Groq.
function cleanHtml(html) {
  if (!html || typeof html !== "string") return null;

  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) =>
      String.fromCodePoint(Number(code))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCodePoint(parseInt(code, 16))
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeJob(job) {
  if (!job?.id || !job?.jobTitle || !job?.url) {
    return null;
  }

  const description = cleanHtml(
    job.jobDescription || job.jobExcerpt || ""
  );

  return {
    source: "jobicy",
    externalId: String(job.id),

    title: String(job.jobTitle).trim(),
    company: job.companyName || null,
    city: job.jobGeo || null,

    salaryFrom: toNumber(job.salaryMin),
    salaryTo: toNumber(job.salaryMax),
    currency: job.salaryCurrency || null,
    salaryPeriod: job.salaryPeriod || null,

    experience: job.jobLevel || null,
    employment: Array.isArray(job.jobType)
      ? job.jobType.join(", ")
      : job.jobType || null,

    schedule: null,
    description: description || null,

    originalUrl: job.url,
    publishedAt: toDate(job.pubDate),

    status: "active",
  };
}

export async function fetchJobicyVacancies(limit = 50) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 50));

  const apiUrl = new URL(API_URL);
  apiUrl.searchParams.set("count", String(safeLimit));

  const response = await fetch(apiUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "MarketAI Prototype",
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`Jobicy API вернул HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.jobs)) {
    throw new Error("Jobicy API вернул неожиданный формат данных");
  }

  const uniqueJobs = new Map();

  for (const job of data.jobs) {
    const vacancy = normalizeJob(job);

    if (vacancy) {
      uniqueJobs.set(vacancy.externalId, vacancy);
    }
  }

  return {
    received: data.jobs.length,
    vacancies: Array.from(uniqueJobs.values()),
  };
}
