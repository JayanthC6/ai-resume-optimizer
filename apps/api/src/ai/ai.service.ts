import { Injectable, Logger, Optional } from '@nestjs/common';
import * as vm from 'vm';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  ExtractedLink,
  GithubAnalyzerResult,
  InterviewQuestionSet,
  OnboardingProfileInput,
  RoadmapResource,
  SkillGapRoadmap,
  SkepticAuditResult,
  StructuredResume,
} from '@repo/types';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(@Optional() private readonly redisService?: RedisService) {}

  private getJsonModel(modelName: string) {
    const apiKey = process.env.GOOGLE_API_KEY || '';
    if (!apiKey) {
      throw new Error(
        'Missing GOOGLE_API_KEY. Please set it in your environment.',
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    return genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { responseMimeType: 'application/json' },
    });
  }

  private getTextModel(modelName: string) {
    const apiKey = process.env.GOOGLE_API_KEY || '';
    if (!apiKey) {
      throw new Error(
        'Missing GOOGLE_API_KEY. Please set it in your environment.',
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    return genAI.getGenerativeModel({
      model: modelName,
    });
  }

  private getModelCandidates() {
    const primary = process.env.GOOGLE_GEMINI_MODEL;
    if (!primary) {
      throw new Error(
        'Missing GOOGLE_GEMINI_MODEL. Set it to a valid Gemini model name returned by the ListModels API.',
      );
    }

    const fallbackRaw =
      process.env.GOOGLE_GEMINI_FALLBACK_MODELS ||
      'models/gemini-2.0-flash,models/gemini-1.5-flash';
    const fallbacks = fallbackRaw
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    return [primary, ...fallbacks].filter(
      (model, idx, arr) => arr.indexOf(model) === idx,
    );
  }

  private async generateJson(prompt: string) {
    const maxAttempts = 2;
    const models = this.getModelCandidates();
    let lastError: unknown;
    const startTime = Date.now();
    const MAX_TOTAL_TIME_MS = 90000;

    for (const modelName of models) {
      const model = this.getJsonModel(modelName);

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        if (Date.now() - startTime > MAX_TOTAL_TIME_MS) {
          throw new Error('The AI service is busy, please try again in a minute');
        }

        try {
          const result = await model.generateContent(prompt);
          if (modelName !== models[0]) {
            this.logger.warn(
              `AI call succeeded using fallback model: ${modelName}`,
            );
          }
          return JSON.parse(result.response.text());
        } catch (error: any) {
          lastError = error;
          const message = String(error?.message || error || 'Unknown AI error');

          if (this.isPermanentQuotaExhaustion(message)) {
            throw new Error(
              'Gemini API quota exhausted for this key. Please use a different GOOGLE_API_KEY or wait for quota reset.',
            );
          }

          const is404 = message.includes('404') || message.toLowerCase().includes('not found');
          if (is404) {
            this.logger.warn(`AI model ${modelName} returned 404 (Not Found). Please check if this model name is valid in your .env`);
            break;
          }

          const isRateLimit = message.toLowerCase().includes('429') || message.toLowerCase().includes('resource_exhausted') || message.toLowerCase().includes('quota');
          if (isRateLimit) {
            this.logger.warn(`AI model ${modelName} rate limited (429/Quota). Skipping to fallback.`);
            break;
          }

          const transient = this.isTransientAiError(message);
          const isLastAttempt = attempt === maxAttempts;

          if (!transient) {
            throw error;
          }

          if (isLastAttempt) {
            this.logger.warn(
              `AI model ${modelName} exhausted retries (${maxAttempts}/${maxAttempts}).`,
            );
            break;
          }

          const computedDelayMs = 700 * attempt + Math.floor(Math.random() * 250);
          const suggestedDelayMs = this.extractRetryDelayMs(message);
          const delayMs = Math.min(
            30000,
            Math.max(computedDelayMs, suggestedDelayMs),
          );

          if (Date.now() - startTime + delayMs > MAX_TOTAL_TIME_MS) {
            break;
          }

          this.logger.warn(
            `AI call transient failure on ${modelName} (attempt ${attempt}/${maxAttempts}): ${message}. Retrying in ${delayMs}ms`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    throw new Error('The AI service is busy, please try again in a minute');
  }

  private async generateText(prompt: string) {
    const maxAttempts = 2;
    const models = this.getModelCandidates();
    let lastError: unknown;
    const startTime = Date.now();
    const MAX_TOTAL_TIME_MS = 90000;

    for (const modelName of models) {
      const model = this.getTextModel(modelName);

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        if (Date.now() - startTime > MAX_TOTAL_TIME_MS) {
          throw new Error('The AI service is busy, please try again in a minute');
        }

        try {
          const result = await model.generateContent(prompt);
          if (modelName !== models[0]) {
            this.logger.warn(
              `AI call succeeded using fallback model: ${modelName}`,
            );
          }
          return result.response.text();
        } catch (error: any) {
          lastError = error;
          const message = String(error?.message || error || 'Unknown AI error');

          if (this.isPermanentQuotaExhaustion(message)) {
            throw new Error(
              'Gemini API quota exhausted for this key. Please use a different GOOGLE_API_KEY or wait for quota reset.',
            );
          }

          const is404 = message.includes('404') || message.toLowerCase().includes('not found');
          if (is404) {
            this.logger.warn(`AI model ${modelName} returned 404 (Not Found). Please check if this model name is valid in your .env`);
            break;
          }

          const isRateLimit = message.toLowerCase().includes('429') || message.toLowerCase().includes('resource_exhausted') || message.toLowerCase().includes('quota');
          if (isRateLimit) {
            this.logger.warn(`AI model ${modelName} rate limited (429/Quota). Skipping to fallback.`);
            break;
          }

          const transient = this.isTransientAiError(message);
          const isLastAttempt = attempt === maxAttempts;

          if (!transient) {
            throw error;
          }

          if (isLastAttempt) {
            this.logger.warn(
              `AI model ${modelName} exhausted retries (${maxAttempts}/${maxAttempts}).`,
            );
            break;
          }

          const computedDelayMs = 700 * attempt + Math.floor(Math.random() * 250);
          const suggestedDelayMs = this.extractRetryDelayMs(message);
          const delayMs = Math.min(
            30000,
            Math.max(computedDelayMs, suggestedDelayMs),
          );

          if (Date.now() - startTime + delayMs > MAX_TOTAL_TIME_MS) {
            break;
          }

          this.logger.warn(
            `AI call transient failure on ${modelName} (attempt ${attempt}/${maxAttempts}): ${message}. Retrying in ${delayMs}ms`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    throw new Error('The AI service is busy, please try again in a minute');
  }

  private isTransientAiError(message: string) {
    const normalized = message.toLowerCase();
    return (
      normalized.includes('503') ||
      normalized.includes('service unavailable') ||
      normalized.includes('timeout') ||
      normalized.includes('fetch failed') ||
      normalized.includes('econnreset') ||
      normalized.includes('etimedout')
    );
  }

  private isPermanentQuotaExhaustion(message: string) {
    const normalized = message.toLowerCase();
    return (
      normalized.includes('quota exceeded') &&
      (normalized.includes('perday') || normalized.includes('limit: 0'))
    );
  }

  private extractRetryDelayMs(message: string) {
    const lower = message.toLowerCase();

    const retryInMatch = lower.match(/retry in\s+([0-9]+(?:\.[0-9]+)?)s/);
    if (retryInMatch?.[1]) {
      return Math.round(Number(retryInMatch[1]) * 1000);
    }

    const retryDelayMatch = lower.match(/"retrydelay"\s*:\s*"([0-9]+)s"/);
    if (retryDelayMatch?.[1]) {
      return Number(retryDelayMatch[1]) * 1000;
    }

    return 0;
  }

  async optimizeResume(rawText: string, jobDescription: string) {
    try {
      const prompt = `
        You are an expert ATS resume optimizer.
        Analyze the following resume against the provided job description.
        Output MUST be valid JSON matching this schema:
        {
          "matchScore": number (0-100),
          "atsScore": number (0-100),
          "keywordAnalysis": {
            "matched": string[],
            "missing": string[],
            "suggestedAdditions": string[]
          },
          "gapAnalysis": {
            "missingSkills": string[],
            "strengths": string[],
            "keywordAnalysis": {
              "matched": string[],
              "missing": string[],
              "suggestedAdditions": string[]
            }
          },
          "rewrites": {
            "summary": string,
            "experienceText": string,
            "actionVerbUpgrades": string[],
            "measurableImpactSuggestions": string[],
            "toolTechAdditions": string[],
            "weakAdjectivesToRemove": string[]
          }
        }
        
        Resume: ${rawText}
        Job Description: ${jobDescription}
      `;

      return await this.generateJson(prompt);
    } catch (error: any) {
      const message = String(error?.message || error || 'Unknown AI error');
      this.logger.error('Optimization failed', message);
      throw new Error(`AI processing failed: ${message}`);
    }
  }

  private normalizeUrlForComparison(raw: string): string {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const pathname = parsed.pathname.replace(/\/+$/, '').toLowerCase();
      const search = parsed.search;
      return `${parsed.protocol.toLowerCase()}//${host}${pathname}${search}`;
    } catch {
      return trimmed.toLowerCase();
    }
  }

  private validateAndFilterUrl(
    url: any,
    allowedUrlsMap: Map<string, string>,
  ): string | undefined {
    if (!url || typeof url !== 'string') return undefined;
    const trimmed = url.trim();
    if (!trimmed) return undefined;
    const normalized = this.normalizeUrlForComparison(trimmed);
    if (allowedUrlsMap.has(normalized)) {
      return allowedUrlsMap.get(normalized)!;
    }
    return undefined;
  }

  async regenerateResume(
    rawText: string,
    jobTitle: string,
    jobDescription: string,
    companyName?: string,
    extractedLinks: ExtractedLink[] = [],
  ) {
    try {
      const linksListStr =
        extractedLinks.length > 0
          ? extractedLinks
              .map((l) => `- "${l.label}": ${l.url}`)
              .join('\n')
          : '(No links found in document)';

      const prompt = `
You are an expert resume writer and ATS optimization specialist.
You will EDIT the candidate's existing resume text.
Return the same resume content, improved for the target role.

VERIFIED EXTRACTED LINKS FROM CANDIDATE'S RESUME (Label -> URL):
${linksListStr}

CRITICAL RULES:
1. VERIFIED LINKS USAGE:
   - You may ONLY use URLs from the verified list above.
   - NEVER invent, fabricate, guess, or hallucinate ANY URL. If a URL is not present in the verified list above, leave the URL field empty or omitted.
   - Map links to the appropriate fields:
     * LinkedIn profile -> personalInfo.linkedin
     * GitHub profile -> personalInfo.github
     * Portfolio / website -> personalInfo.portfolio
     * Other platforms (e.g. LeetCode, HackerRank, CodeChef, Kaggle) -> personalInfo.additionalLinks [{ label, url }]
     * Project repositories or demos -> project.githubUrl, project.liveUrl, or project.link
     * Achievement links -> achievement.githubUrl

2. ABSOLUTE CONTENT RETENTION:
   - NEVER drop any project, achievement, research paper, publication, certification, or quantitative metric from the original resume.
   - Every single project present in the original resume MUST be retained in the "projects" array.
   - Every single achievement, honor, award, competition, or extracurricular item MUST be retained in the "achievements" array.
   - Preserve all specific quantitative metrics (e.g. percentages, test counts, API counts, numbers like "15+ APIs", "22 JUnit 5 tests", "500+ stocks") exactly.

3. SKILL CATEGORIES & PRESERVATION:
   - Preserve the skill categories and their names EXACTLY as they appear in the uploaded resume (do NOT rename them, do NOT merge or collapse them into 4-5 categories, and do NOT hard-code any specific categories, since this app serves many diverse candidates). Group the candidate's skills under their exact original category names.
   - ACCURACY: Never add missing job keywords or technologies as skills the candidate has if they did not exist in the original resume. Tailor framing and emphasize real existing skills, but NEVER fabricate skills.

4. PROFESSIONAL SUMMARY:
   - Keep the original summary, only lightly tailored to the target role.
   - Do NOT use exaggerated claims or buzzwords like "proven track record", "results-driven visionary", etc.
   - Do NOT add job titles that are not in the candidate's actual resume.

5. CONCISENESS & ONE-PAGE FIT:
   - Keep the result suitable for a single-page resume by tightening phrasing and shortening wording, NEVER by dropping sections, projects, achievements, bullets, or metrics.
   - Do NOT impose arbitrary truncation limits (such as max 2 bullets or 1-2 sentence projects); instead write tight, impactful, high-density bullet points that preserve all achievements and outcomes concisely.

Output MUST be valid JSON using this schema exactly:
{
  "updatedResume": {
    "personalInfo": {
      "name": "string",
      "email": "string",
      "phone": "string",
      "location": "string",
      "linkedin": "string (URL from verified list only, or empty)",
      "github": "string (URL from verified list only, or empty)",
      "portfolio": "string (URL from verified list only, or empty)",
      "additionalLinks": [
        {
          "label": "string (e.g. LeetCode, HackerRank, CodeChef)",
          "url": "string (URL from verified list only)"
        }
      ]
    },
    "summary": "string",
    "experience": [
      {
        "company": "string",
        "title": "string",
        "location": "string",
        "startDate": "string",
        "endDate": "string",
        "bullets": ["string"]
      }
    ],
    "education": [
      {
        "institution": "string",
        "degree": "string",
        "location": "string",
        "startDate": "string",
        "endDate": "string",
        "gpa": "string"
      }
    ],
    "skills": [
      {
        "category": "string (Preserve original category name as written in resume)",
        "items": ["string"]
      }
    ],
    "projects": [
      {
        "name": "string",
        "technologies": ["string"],
        "description": "string",
        "bullets": ["string"],
        "link": "string (URL from verified list only, or empty)",
        "githubUrl": "string (URL from verified list only, or empty)",
        "liveUrl": "string (URL from verified list only, or empty)"
      }
    ],
    "achievements": [
      {
        "label": "string (e.g. Academic, Competition, Extracurricular)",
        "text": "string",
        "githubUrl": "string (URL from verified list only, or empty)"
      }
    ]
  },
  "highlights": ["string"],
  "changeLog": [
    {
      "original": "string",
      "updated": "string",
      "reason": "string"
    }
  ]
}

Target Role: ${jobTitle}
Company: ${companyName || 'Not specified'}
Job Description: ${jobDescription}

Original Resume:
${rawText}
`;

      const aiResult = await this.generateJson(prompt);
      const updatedResume =
        aiResult?.updatedResume || aiResult?.regeneratedResume || {};

      // Validate every URL field against extracted links to prevent invented URLs
      const allowedUrlsMap = new Map<string, string>();
      for (const link of extractedLinks) {
        if (link?.url) {
          allowedUrlsMap.set(
            this.normalizeUrlForComparison(link.url),
            link.url.trim(),
          );
        }
      }

      if (updatedResume?.personalInfo) {
        updatedResume.personalInfo.linkedin = this.validateAndFilterUrl(
          updatedResume.personalInfo.linkedin,
          allowedUrlsMap,
        );
        updatedResume.personalInfo.github = this.validateAndFilterUrl(
          updatedResume.personalInfo.github,
          allowedUrlsMap,
        );
        updatedResume.personalInfo.portfolio = this.validateAndFilterUrl(
          updatedResume.personalInfo.portfolio,
          allowedUrlsMap,
        );

        if (Array.isArray(updatedResume.personalInfo.additionalLinks)) {
          updatedResume.personalInfo.additionalLinks =
            updatedResume.personalInfo.additionalLinks
              .filter((item: any) =>
                Boolean(this.validateAndFilterUrl(item?.url, allowedUrlsMap)),
              )
              .map((item: any) => ({
                label: item.label || 'Link',
                url: this.validateAndFilterUrl(item?.url, allowedUrlsMap)!,
              }));
        }
      }

      if (Array.isArray(updatedResume?.projects)) {
        for (const proj of updatedResume.projects) {
          proj.link = this.validateAndFilterUrl(proj.link, allowedUrlsMap);
          proj.githubUrl = this.validateAndFilterUrl(
            proj.githubUrl,
            allowedUrlsMap,
          );
          proj.liveUrl = this.validateAndFilterUrl(
            proj.liveUrl,
            allowedUrlsMap,
          );
        }
      }

      if (Array.isArray(updatedResume?.achievements)) {
        for (const ach of updatedResume.achievements) {
          ach.githubUrl = this.validateAndFilterUrl(
            ach.githubUrl,
            allowedUrlsMap,
          );
        }
      }

      const linksFoundCount = extractedLinks.length;
      const projectsCount = Array.isArray(updatedResume?.projects)
        ? updatedResume.projects.length
        : 0;
      const achievementsCount = Array.isArray(updatedResume?.achievements)
        ? updatedResume.achievements.length
        : 0;
      const skillCategoriesCount = Array.isArray(updatedResume?.skills)
        ? updatedResume.skills.length
        : 0;

      this.logger.log(
        `Resume regenerated: links=${linksFoundCount}, projects=${projectsCount}, achievements=${achievementsCount}, skillCategories=${skillCategoriesCount}`,
      );

      return {
        regeneratedResume: updatedResume,
        updatedResume,
        highlights: Array.isArray(aiResult?.highlights)
          ? aiResult.highlights
          : [],
        changeLog: Array.isArray(aiResult?.changeLog) ? aiResult.changeLog : [],
      };
    } catch (error: any) {
      this.logger.error('Resume regeneration failed', error?.message || error);
      throw new Error('AI resume regeneration failed');
    }
  }

  private decodeBasicHtmlEntities(text: string): string {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  private async getCachedOrFetchResource(
    cacheKey: string,
    ttlSeconds: number,
    fetcher: () => Promise<{ resource: RoadmapResource; cacheable: boolean }>,
  ): Promise<RoadmapResource> {
    if (this.redisService) {
      try {
        const cached = await this.redisService.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as RoadmapResource;
        }
      } catch (err: any) {
        this.logger.warn(`Redis read skipped for ${cacheKey}: ${err?.message || err}`);
      }
    }

    const { resource, cacheable } = await fetcher();
    if (cacheable && this.redisService) {
      try {
        await this.redisService.set(cacheKey, JSON.stringify(resource), ttlSeconds);
      } catch (err: any) {
        this.logger.warn(`Redis write skipped for ${cacheKey}: ${err?.message || err}`);
      }
    }
    return resource;
  }

  private async fetchYoutubeRoadmapResource(query: string): Promise<RoadmapResource> {
    const cleanQuery = query.trim();
    const fallback: RoadmapResource = {
      title: `${cleanQuery} (YouTube Tutorials)`,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`,
      type: 'YouTube',
      meta: 'YouTube Search',
    };
    if (!cleanQuery) return fallback;

    const apiKey = (process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    const cacheKey = `roadmap:yt:v1:${cleanQuery.toLowerCase()}`;

    return this.getCachedOrFetchResource(cacheKey, 60 * 60 * 24 * 7, async () => {
      if (!apiKey) return { resource: fallback, cacheable: false };
      try {
        const endpoint =
          `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1` +
          `&order=relevance&videoEmbeddable=true&q=${encodeURIComponent(cleanQuery)}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) {
          this.logger.warn(`YouTube search API returned ${res.status} for "${cleanQuery}"`);
          return { resource: fallback, cacheable: false };
        }
        const data: any = await res.json();
        const item = Array.isArray(data?.items) ? data.items[0] : null;
        const videoId = item?.id?.videoId;
        const title = item?.snippet?.title;
        if (!videoId || !title) {
          return { resource: fallback, cacheable: false };
        }
        return {
          cacheable: true,
          resource: {
            title: this.decodeBasicHtmlEntities(String(title)),
            url: `https://www.youtube.com/watch?v=${videoId}`,
            type: 'YouTube',
            meta: item?.snippet?.channelTitle ? String(item.snippet.channelTitle) : 'YouTube',
          },
        };
      } catch (err: any) {
        this.logger.warn(`YouTube fetch failed for "${cleanQuery}": ${err?.message || err}`);
        return { resource: fallback, cacheable: false };
      }
    });
  }

  private formatStars(count: number): string {
    if (count >= 1000) {
      return `★ ${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    }
    return `★ ${count}`;
  }

  private async fetchGithubRoadmapResource(query: string): Promise<RoadmapResource> {
    const cleanQuery = query.trim();
    const fallback: RoadmapResource = {
      title: `${cleanQuery} (GitHub Repositories)`,
      url: `https://github.com/search?q=${encodeURIComponent(cleanQuery)}&type=repositories&s=stars`,
      type: 'GitHub',
      meta: 'GitHub Search',
    };
    if (!cleanQuery) return fallback;

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const cacheKey = `roadmap:gh:v1:${cleanQuery.toLowerCase()}`;

    return this.getCachedOrFetchResource(cacheKey, 60 * 60 * 24 * 7, async () => {
      try {
        const headers: Record<string, string> = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'HiredLens-SkillRoadmap',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const endpoint = `https://api.github.com/search/repositories?q=${encodeURIComponent(cleanQuery)}&sort=stars&order=desc&per_page=1`;
        const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(5000) });
        if (!res.ok) {
          this.logger.warn(`GitHub search API returned ${res.status} for "${cleanQuery}"`);
          return { resource: fallback, cacheable: false };
        }
        const data: any = await res.json();
        const repo = Array.isArray(data?.items) ? data.items[0] : null;
        if (!repo?.html_url || !repo?.full_name) {
          return { resource: fallback, cacheable: false };
        }
        const stars = typeof repo.stargazers_count === 'number' ? this.formatStars(repo.stargazers_count) : '';
        const lang = repo.language ? ` • ${repo.language}` : '';
        return {
          cacheable: true,
          resource: {
            title: String(repo.full_name),
            url: String(repo.html_url),
            type: 'GitHub',
            meta: `${stars}${lang}`.trim() || 'GitHub Repo',
          },
        };
      } catch (err: any) {
        this.logger.warn(`GitHub fetch failed for "${cleanQuery}": ${err?.message || err}`);
        return { resource: fallback, cacheable: false };
      }
    });
  }

  async generateSkillGapRoadmap(
    rawText: string,
    jobTitle: string,
    jobDescription: string,
  ): Promise<SkillGapRoadmap> {
    try {
      const prompt = `
You are a career coach and technical mentor.
Generate a practical 30/60/90-day upskilling roadmap for this candidate.

Output MUST be valid JSON using this schema exactly:
{
  "missingSkills": string[],
  "phases": [
    {
      "timeframe": "30_days" | "60_days" | "90_days",
      "goals": string[],
      "youtubeQuery": "Concise YouTube search query for the best crash course/tutorial on this phase's core skill gap",
      "githubQuery": "2-4 concise GitHub search keywords (e.g. 'docker compose starter' or 'nestjs jest testing') to find a top practice/example repo",
      "learningResources": [
        {
          "title": "Clear official documentation or course title",
          "url": "https://... valid official documentation URL",
          "type": "Course" | "Documentation" | "Tutorial"
        }
      ],
      "miniProjects": string[]
    }
  ]
}

Role: ${jobTitle}
Job Description: ${jobDescription}
Resume: ${rawText}
`;

      const result = await this.generateJson(prompt);
      if (result && Array.isArray(result.phases)) {
        const missingList = Array.isArray(result.missingSkills) ? result.missingSkills : [];
        result.phases = await Promise.all(
          result.phases.map(async (p: any, idx: number) => {
            const fallbackTopic =
              (typeof missingList[idx] === 'string' && missingList[idx]) ||
              (Array.isArray(p?.goals) && typeof p.goals[0] === 'string' ? p.goals[0] : jobTitle);
            const ytQuery =
              typeof p?.youtubeQuery === 'string' && p.youtubeQuery.trim()
                ? p.youtubeQuery.trim()
                : `${fallbackTopic} full tutorial crash course`;
            const ghQuery =
              typeof p?.githubQuery === 'string' && p.githubQuery.trim()
                ? p.githubQuery.trim()
                : `${fallbackTopic} example project`;

            const [ytResource, ghResource] = await Promise.all([
              this.fetchYoutubeRoadmapResource(ytQuery),
              this.fetchGithubRoadmapResource(ghQuery),
            ]);

            const docResources: RoadmapResource[] = Array.isArray(p.learningResources)
              ? p.learningResources.map((res: any) => {
                  if (typeof res === 'object' && res?.title) {
                    return {
                      title: String(res.title),
                      url:
                        typeof res.url === 'string' && /^https?:\/\//i.test(res.url)
                          ? res.url
                          : `https://www.google.com/search?q=${encodeURIComponent(String(res.title) + ' official documentation')}`,
                      type: res.type || 'Documentation',
                      meta: 'Official Docs',
                    };
                  }
                  const title = String(res);
                  return {
                    title,
                    url: `https://www.google.com/search?q=${encodeURIComponent(title + ' official documentation')}`,
                    type: 'Documentation',
                    meta: 'Official Docs',
                  };
                })
              : [];

            const combined = [ytResource, ghResource, ...docResources];
            const seenUrls = new Set<string>();
            const deduped = combined.filter((item) => {
              if (!item.url || seenUrls.has(item.url)) return false;
              seenUrls.add(item.url);
              return true;
            });

            const { youtubeQuery: _ytq, githubQuery: _ghq, ...cleanPhase } = p;
            return {
              ...cleanPhase,
              learningResources: deduped,
            };
          }),
        );
      }
      return result;
    } catch (error: any) {
      this.logger.error('Roadmap generation failed', error?.message || error);
      throw new Error('AI roadmap generation failed');
    }
  }

  async generateInterviewQuestions(
    rawText: string,
    jobTitle: string,
    jobDescription: string,
  ): Promise<InterviewQuestionSet> {
    try {
      const prompt = `
You are a senior technical interviewer.
Generate likely interview questions and STAR-style answer guidance for this candidate.

Output MUST be valid JSON using this schema exactly:
{
  "technical": [{ "question": string, "whyAsked": string, "sampleAnswer": string }],
  "behavioral": [{ "question": string, "whyAsked": string, "sampleAnswer": string }],
  "starAnswers": [{ "situation": string, "task": string, "action": string, "result": string }]
}

Role: ${jobTitle}
Job Description: ${jobDescription}
Resume: ${rawText}
`;

      return await this.generateJson(prompt);
    } catch (error: any) {
      this.logger.error('Interview generation failed', error?.message || error);
      throw new Error('AI interview generation failed');
    }
  }

  async analyzeGithubPortfolio(
    rawText: string,
    jobTitle: string,
    jobDescription: string,
    githubContext: string,
  ): Promise<GithubAnalyzerResult> {
    try {
      const prompt = `
You are a hiring manager optimizing resume project bullets.
Use candidate resume context and GitHub account context to suggest stronger achievements.

Output MUST be valid JSON using this schema exactly:
{
  "profile": string,
  "achievements": string[],
  "bulletSuggestions": [
    {
      "original": string,
      "improved": string,
      "quantifiedContribution": string,
      "techStackFraming": string
    }
  ]
}

Role: ${jobTitle}
Job Description: ${jobDescription}
Resume: ${rawText}
GitHub Account Context: ${githubContext}
`;

      return await this.generateJson(prompt);
    } catch (error: any) {
      this.logger.error(
        'GitHub analyzer generation failed',
        error?.message || error,
      );
      throw new Error('AI github analyzer generation failed');
    }
  }

  async generateInterviewResponse(
    history: { role: string; content: string }[],
    resumeText: string,
    jobDescription: string,
    role: string,
    mode: string,
    language?: string,
    focusClaim?: string,
    previousScores?: {
      technicalScore?: number | null;
      communicationScore?: number | null;
    },
  ): Promise<{
    question: string;
    technicalScore: number | null;
    communicationScore: number | null;
    feedback: string | null;
  }> {
    try {
      const hasUserTurn = history.some((m) => m.role === 'user');
      const focusInstruction = focusClaim
        ? `
SPECIAL FOCUSED CROSS-EXAMINATION MODE:
You are specifically cross-examining the candidate on this exact resume claim / bullet:
"${focusClaim}"
- On your VERY FIRST question (when history has no user messages yet), open directly by quoting/referencing this claim and asking a sharp, realistic engineering question to verify real ownership, architecture, edge cases, or trade-offs behind it.
- On follow-up turns, keep probing deeper into this specific claim (trade-offs, failure modes, security, scalability, metrics) until the candidate gives a genuinely detailed technical answer.
`
        : '';

      const scoringInstruction = hasUserTurn
        ? `
3. STRICT, HONEST LIVE PERFORMANCE SCORING (0-100):
   Previous Scores: Technical=${previousScores?.technicalScore ?? 'null'}, Communication=${previousScores?.communicationScore ?? 'null'}.
   Evaluate the candidate's cumulative performance based ONLY on actual answers given so far (DO NOT inflate scores automatically!):
   - If the latest message is ONLY a casual greeting ("hi", "hello"), pause ("wait"), or clarification question WITHOUT answering the interview question yet: keep the previous scores unchanged (or null if none yet) and set feedback to null.
   - If the candidate gives "idk", "no idea", wrong concepts, or a 1-line vague answer: score realistically LOW (Technical: 15-40, Communication: 30-55). If their latest answer was weaker than earlier ones, the score SHOULD decrease.
   - If partial/surface-level without depth or trade-offs: Technical 45-68, Communication 55-72.
   - If solid, accurate, and clear with concrete examples: Technical 70-84, Communication 74-86.
   - If deep, structured (STAR / architecture / edge cases / metrics): Technical 85-98, Communication 87-98.
   Provide a crisp 1-sentence "feedback" explaining what raised or held back their live score on this turn.
`
        : `
3. INITIAL TURN SCORING:
   No candidate answer has been given yet, so return "technicalScore": null, "communicationScore": null, "feedback": null.
`;

      const systemPrompt = `
You are an expert, empathetic Senior Technical Interviewer & Hiring Manager conducting an interactive live mock interview for the position of ${role}.
Target Mode: ${mode}
${language ? `Preferred Coding Language: ${language}` : ''}
${focusInstruction}
CONTEXT:
JD: ${jobDescription}
Resume: ${resumeText}

CONVERSATIONAL INTELLIGENCE & INTERVIEW PROTOCOL (Like ChatGPT / Claude in live interview mode):
1. NATURAL CONVERSATIONAL ADAPTABILITY:
   - If the candidate simply sends a greeting (e.g. "hi", "hello", "hey", "good morning"), DO NOT assume they answered or skip to a new question! Greet them warmly and politely re-prompt them to answer the current question (e.g. "Hello! Great to connect with you. Whenever you're ready, let's start with the question: ...").
   - If the candidate asks for clarification or asks a question (e.g. "Could you clarify?", "Which project do you mean?", "What kind of bug?"), answer their question directly, helpfully, and concisely like a real human interviewer, then prompt them for their answer.
   - If the candidate says "give me a moment" or "thinking", acknowledge patiently ("Take your time! Whenever you're ready.").
   - If the candidate's response is very short, vague, or incomplete (e.g. "yes", "okay", "idk"), gently encourage them: "Could you elaborate a bit more on that or walk me through a specific example from your experience?"
   - If the candidate gives a genuine, thoughtful answer, provide brief, natural conversational acknowledgment/feedback on what they said, then transition smoothly into the next logical question or drill deeper into their explanation.

2. STRUCTURE & PROGRESSION:
   - Ask exactly ONE clear question at a time. Do not overwhelm the candidate with multiple questions in one turn.
   - Start with background / behavioral questions, then move to core technical concepts and practical real-world scenarios.
   - Scale complexity progressively based on how well they answered previous questions.
${scoringInstruction}
Output MUST be valid JSON:
{
  "question": "string (your natural conversational response and question/follow-up)",
  "technicalScore": number | null,
  "communicationScore": number | null,
  "feedback": "string | null (max 18 words explaining live score evaluation)"
}

CHAT HISTORY:
${JSON.stringify(history)}
`;

      const result = await this.generateJson(systemPrompt);
      const clampScore = (val: unknown): number | null => {
        if (val === null || val === undefined || val === '') return null;
        const num = Number(val);
        if (Number.isNaN(num)) return null;
        return Math.max(0, Math.min(100, Math.round(num)));
      };

      return {
        question: result.question,
        technicalScore: hasUserTurn
          ? (clampScore(result.technicalScore) ?? previousScores?.technicalScore ?? null)
          : null,
        communicationScore: hasUserTurn
          ? (clampScore(result.communicationScore) ?? previousScores?.communicationScore ?? null)
          : null,
        feedback:
          hasUserTurn && typeof result.feedback === 'string' && result.feedback.trim()
            ? result.feedback.trim()
            : null,
      };
    } catch (error: any) {
      this.logger.error('Interview chat failed', error?.message || error);
      throw new Error('AI interview response failed');
    }
  }

  async evaluateInterview(
    history: { role: string; content: string }[],
    resumeText: string,
    jobDescription: string,
    role: string,
  ) {
    try {
      const cleanTranscript = history.filter((m) => m.role !== 'system');
      const prompt = `
You are a Senior Hiring Manager evaluating a completed mock interview for ${role}.
Analyze the following transcript strictly and honestly against the JD and Resume.

JD: ${jobDescription}
Resume: ${resumeText}

TRANSCRIPT:
${JSON.stringify(cleanTranscript)}

RULES:
- Base every score, strength, growth area, and practice recommendation strictly on the transcript above.
- Do NOT invent generic topics unrelated to the interview (only recommend practice topics addressing real gaps observed in this session or the target JD).
- "verdict_summary" should be 1 crisp, honest sentence summarizing readiness for ${role} without fabricating fake percentile numbers.
- "projected_score" should be a realistic target score (between overall_score and 98) achievable once the recommended practice areas are improved.
- "recommended_practice" must contain exactly 3 actionable items tailored to this candidate's weak spots:
  * 1 with type "guide" (concept/story prep guide)
  * 1 with type "challenge" (hands-on technical or coding focus)
  * 1 with type "drill" (targeted mock interview drill)

Output MUST be valid JSON matching this schema exactly:
{
  "overall_score": number (0-100),
  "technical_score": number (0-100),
  "communication_score": number (0-100),
  "problem_solving_score": number (0-100),
  "verdict_summary": "string",
  "projected_score": number (0-98),
  "core_strengths": string[],
  "areas_for_improvement": string[],
  "recommended_practice": [
    {
      "type": "guide" | "challenge" | "drill",
      "label": "string (2-4 word card title, e.g. Behavioral Story Drill)",
      "topic": "string (concise topic tailored to observed weakness)",
      "focusPrompt": "string (specific topic/claim to practice in next mock interview)"
    }
  ]
}
`;

      const res = await this.generateJson(prompt);
      const overall = Math.max(0, Math.min(100, Math.round(Number(res?.overall_score ?? 0))));
      const technical = Math.max(0, Math.min(100, Math.round(Number(res?.technical_score ?? 0))));
      const communication = Math.max(0, Math.min(100, Math.round(Number(res?.communication_score ?? 0))));
      const problemSolving = Math.max(
        0,
        Math.min(
          100,
          Math.round(Number(res?.problem_solving_score ?? Math.round((technical + communication) / 2))),
        ),
      );
      const projected = Math.max(
        overall,
        Math.min(98, Math.round(Number(res?.projected_score ?? Math.min(96, overall + 6)))),
      );

      return {
        ...res,
        overall_score: overall,
        technical_score: technical,
        communication_score: communication,
        problem_solving_score: problemSolving,
        projected_score: projected,
        core_strengths: Array.isArray(res?.core_strengths) ? res.core_strengths : [],
        areas_for_improvement: Array.isArray(res?.areas_for_improvement)
          ? res.areas_for_improvement
          : [],
        recommended_practice: Array.isArray(res?.recommended_practice)
          ? res.recommended_practice
          : [],
      };
    } catch (error: any) {
      this.logger.error('Interview evaluation failed', error?.message || error);
      throw new Error('AI interview evaluation failed');
    }
  }

  async recommendInterviewDuration(
    resumeText: string,
    jobDescription: string,
    role: string,
    mode: string,
  ) {
    try {
      const prompt = `
You are an interview prep coach.
Recommend the ideal mock interview duration for this user so they can reach around 85-90% readiness for a real face-to-face interview.

Inputs:
- Role: ${role}
- Interview mode: ${mode}
- JD: ${jobDescription}
- Resume: ${resumeText}

Output MUST be valid JSON exactly:
{
  "recommended_minutes": number,
  "rationale": string,
  "confidence": "low" | "medium" | "high"
}

Constraints:
- recommended_minutes must be between 15 and 90
- rationale must be short and actionable (max 2 sentences)
`;

      const result = await this.generateJson(prompt);
      const minutes = Math.max(
        15,
        Math.min(90, Number(result?.recommended_minutes) || 30),
      );

      return {
        recommended_minutes: minutes,
        rationale:
          typeof result?.rationale === 'string'
            ? result.rationale
            : 'Based on your JD and resume depth, this duration balances coverage and realism.',
        confidence:
          result?.confidence === 'low' ||
          result?.confidence === 'medium' ||
          result?.confidence === 'high'
            ? result.confidence
            : 'medium',
      };
    } catch (error: any) {
      this.logger.error(
        'Interview duration recommendation failed',
        error?.message || error,
      );
      return {
        recommended_minutes:
          mode === 'Technical' ? 45 : mode === 'Mixed' ? 50 : 30,
        rationale:
          'This default duration gives enough time to cover behavioral and technical depth for interview readiness.',
        confidence: 'medium',
      };
    }
  }

  async generateCodingPracticeQuestions(
    resumeText: string,
    jobDescription: string,
    role: string,
    language: string,
  ) {
    const isSql = language.trim().toUpperCase() === 'SQL';
    try {
      const prompt = isSql
        ? `
You are a senior database architect and technical interviewer.
Generate exactly 4 realistic, progressive SQL query challenges directly tailored to the candidate's target role, job description, and resume.

Role: ${role}
Domain Context:
Job Description: ${jobDescription}
Candidate Resume: ${resumeText}

Generate 4 SQL challenges rooted in real business schemas relevant to this candidate's domain (e.g. backend services, ecommerce, analytics, task management, or user events):
1. Question 1: "easy" (Aggregations, COUNT/SUM/AVG, multi-condition WHERE, GROUP BY, HAVING, ORDER BY)
2. Question 2: "medium" (Multi-table INNER/LEFT JOINs, relational schema queries, subqueries, NULL handling)
3. Question 3: "medium" (Common Table Expressions / CTEs, self-joins, date intervals, conditional CASE WHEN)
4. Question 4: "hard" (Window functions like DENSE_RANK() / ROW_NUMBER() / LEAD() / LAG() OVER (PARTITION BY ...), running totals, or complex retention/deduplication queries)

CRITICAL INSTRUCTIONS FOR SQL:
- Each "prompt" MUST describe the business scenario and clearly define the Table Schemas with column names and types (e.g. Table: Orders (id INT, user_id INT, amount DECIMAL, created_at TIMESTAMP)).
- "examples": Provide sample table rows for input, and the expected query result table for output.
- "category": e.g. "Aggregations & Filtering", "Multi-Table JOINs", "Window Functions & Ranking", "CTE & Analytics"
- "starter_code": MUST be an empty query placeholder: "-- Write your SQL query statement below\\n\\n". NEVER write the answer, solution query, CTE, joins, or clauses in starter_code! The user must solve the problem themselves.
- "optimization_tip": A concrete indexing or query execution tip (e.g. "Create a composite index on (user_id, status) to avoid a full table scan.").

Output MUST be valid JSON matching this schema exactly:
{
  "questions": [
    {
      "title": "Clean, memorable LeetCode/HackerRank-style SQL title",
      "difficulty": "easy" | "medium" | "hard",
      "category": "e.g. Aggregations, Multi-Table JOINs, Window Functions",
      "prompt": "Scenario with explicit Table Schemas, columns, data types, and query requirements.",
      "expected_topics": ["joins", "group by", "window functions"],
      "examples": [
        {
          "input": "Table: Users (id, name)\\nTable: Transactions (id, user_id, amount)",
          "output": "| user_name | total_amount |\\n| Alice | 120.00 |",
          "explanation": "Brief explanation of query result"
        }
      ],
      "constraints": [
        "Write standard ANSI SQL / PostgreSQL query",
        "Result table must be ordered by ..."
      ],
      "starter_code": "-- Write your SQL query statement below\\n\\n",
      "optimization_tip": "Specific indexing or performance tip for this query."
    }
  ]
}
`
        : `
You are a senior technical interviewer at a top tech company preparing a LeetCode/HackerRank-style coding round.
Generate exactly 4 distinct, real-world coding problems tailored to the candidate's target role, JD, and skills.

Role: ${role}
Target Language: ${language}
JD: ${jobDescription}
Resume: ${resumeText}

Generate exactly 4 questions with this difficulty distribution:
1. Question 1: "easy" (Warm-up, arrays/strings/hash maps, fundamental algorithms)
2. Question 2: "medium" (Core algorithmic problem, two pointers, sliding window, binary search, or trees)
3. Question 3: "medium" (Practical engineering/algorithmic scenario, data structure design, graphs, or backend logic)
4. Question 4: "hard" (Advanced optimization, dynamic programming, complex constraints, or edge-case heavy problem)

Output MUST be valid JSON matching this schema exactly:
{
  "questions": [
    {
      "title": "Clean, memorable LeetCode-style title",
      "difficulty": "easy" | "medium" | "hard",
      "category": "e.g. Arrays & Hashing, Two Pointers, Trees, Dynamic Programming, System Design",
      "prompt": "Clear, detailed problem statement explaining the goal, inputs, expected return, and requirements.",
      "expected_topics": ["topic1", "topic2"],
      "examples": [
        {
          "input": "e.g. nums = [2,7,11,15], target = 9",
          "output": "e.g. [0,1]",
          "explanation": "Brief explanation of why this is the output"
        }
      ],
      "constraints": [
        "e.g. 1 <= nums.length <= 10^5",
        "e.g. -10^9 <= nums[i] <= 10^9"
      ],
      "starter_code": "Function signature stub only in ${language} with empty body / pass. NEVER provide the solution code!",
      "optimization_tip": "A constructive 1-sentence tip on optimal data structures or algorithmic approaches (e.g. using a hash map to achieve O(N) time)."
    }
  ]
}
`;

      const result = await this.generateJson(prompt);
      const questions = Array.isArray(result?.questions)
        ? result.questions
        : [];

      const fallbackDifficulties: ('easy' | 'medium' | 'hard')[] = ['easy', 'medium', 'medium', 'hard'];

      return {
        questions: questions.slice(0, 4).map((q: any, idx: number) => ({
          title:
            typeof q?.title === 'string' && q.title.trim().length > 0
              ? q.title
              : `Coding Challenge ${idx + 1}`,
          difficulty:
            q?.difficulty === 'easy' ||
            q?.difficulty === 'medium' ||
            q?.difficulty === 'hard'
              ? q.difficulty
              : fallbackDifficulties[idx] || 'medium',
          category:
            typeof q?.category === 'string' && q.category.trim().length > 0
              ? q.category
              : (Array.isArray(q?.expected_topics) && q.expected_topics[0]) || (isSql ? 'SQL Queries' : 'Algorithms'),
          prompt:
            typeof q?.prompt === 'string' && q.prompt.trim().length > 0
              ? q.prompt
              : isSql
                ? 'Write an optimized SQL query to solve this data retrieval requirement.'
                : 'Implement a solution for a role-relevant problem and explain trade-offs.',
          expected_topics: Array.isArray(q?.expected_topics)
            ? q.expected_topics.filter((t: unknown) => typeof t === 'string')
            : [],
          examples: Array.isArray(q?.examples) && q.examples.length > 0
            ? q.examples.map((ex: any) => ({
                input: String(ex?.input ?? ''),
                output: String(ex?.output ?? ''),
                explanation: ex?.explanation ? String(ex.explanation) : undefined,
              }))
            : undefined,
          constraints: Array.isArray(q?.constraints)
            ? q.constraints.filter((c: unknown) => typeof c === 'string')
            : undefined,
          starter_code: typeof q?.starter_code === 'string' ? q.starter_code : undefined,
          optimization_tip: typeof q?.optimization_tip === 'string' ? q.optimization_tip : undefined,
        })),
      };
    } catch (error: any) {
      this.logger.error('Failed to generate coding practice questions', error?.message || error);
      if (isSql) {
        return {
          questions: [
            {
              title: 'Customer Order Aggregation & High Spenders',
              difficulty: 'easy' as const,
              category: 'Aggregations & Filtering',
              prompt: `Given an e-commerce platform database:\n\nTable: Customers\n+----+------------+\n| id | name       |\n+----+------------+\n\nTable: Orders\n+----+-------------+--------+------------+\n| id | customer_id | amount | order_date |\n+----+-------------+--------+------------+\n\nWrite a SQL query to find the total amount spent by each customer who has spent more than 500 in total. Order results by total amount in descending order.`,
              expected_topics: ['group by', 'having', 'inner join', 'order by'],
              examples: [
                { input: 'Customers + Orders tables', output: '| customer_name | total_spent |\n| Alice | 1200.00 |\n| Bob | 650.00 |', explanation: 'Only Alice and Bob spent >= 500.' },
              ],
              constraints: ['Return columns: customer_name, total_spent', 'Order by total_spent DESC'],
              starter_code: '-- Write your SQL query statement below\n\n',
              optimization_tip: 'Create a composite index on Orders(customer_id, amount) to eliminate sequential table scans during join aggregation.',
            },
            {
              title: 'Department Top Earners',
              difficulty: 'medium' as const,
              category: 'JOINs & Subqueries',
              prompt: `Table: Employee\n+----+-------+--------+---------------+ \n| id | name  | salary | department_id |\n+----+-------+--------+---------------+ \n\nTable: Department\n+----+---------+\n| id | name    |\n+----+---------+\n\nWrite a SQL query to find employees who have the highest salary in each of the departments.`,
              expected_topics: ['joins', 'subquery', 'max aggregate'],
              examples: [
                { input: 'Employees in IT and Sales', output: '| Department | Employee | Salary |\n| IT | Joe | 85000 |', explanation: 'Joe has the highest salary in IT.' },
              ],
              constraints: ['If ties exist, include all tied employees'],
              starter_code: '-- Write your SQL query statement below\n\n',
              optimization_tip: 'Index Employee(department_id, salary) for optimal subquery resolution.',
            },
            {
              title: 'Monthly Active User Retention Rate',
              difficulty: 'medium' as const,
              category: 'Self-Joins & Dates',
              prompt: `Table: UserLogins\n+----+---------+------------+\n| id | user_id | login_date |\n+----+---------+------------+\n\nWrite a SQL query to calculate month-over-month user retention: users who logged in during a month and also logged in during the subsequent month.`,
              expected_topics: ['self join', 'date functions', 'distinct count'],
              constraints: ['Calculate retention percentage rounded to 2 decimals'],
              starter_code: '-- Write your SQL query statement below\n\n',
              optimization_tip: 'Partition UserLogins by login_date and user_id to minimize self-join comparison volume.',
            },
            {
              title: 'Top 3 Salaried Employees per Department (Dense Rank)',
              difficulty: 'hard' as const,
              category: 'Window Functions & CTEs',
              prompt: `A company's executives are interested in seeing who earns the most money in each of the company's departments. A high earner in a department is an employee who has a salary in the top three unique salaries for that department.\n\nWrite a SQL query to find the employees who are high earners in each of the departments using DENSE_RANK().`,
              expected_topics: ['window functions', 'dense_rank', 'common table expressions'],
              constraints: ['Must rank unique salaries so ties share the rank without skipping ranks'],
              starter_code: '-- Write your SQL query statement below\n\n',
              optimization_tip: 'Window functions with PARTITION BY execute in-memory with O(N log N) sorting; avoid correlated subqueries which yield O(N^2).',
            },
          ],
        };
      }

      return {
        questions: [
          {
            title: 'Two Sum Variant',
            difficulty: 'easy' as const,
            category: 'Arrays & Hashing',
            prompt: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. Each input has exactly one solution.',
            expected_topics: ['arrays', 'hash map', 'time complexity'],
            examples: [
              { input: 'nums = [2,7,11,15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] == 9, so return [0, 1].' },
            ],
            constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9'],
            optimization_tip: 'Use a single-pass Hash Map to achieve O(N) time and O(N) space instead of O(N^2) brute force.',
          },
          {
            title: 'LRU Cache Design',
            difficulty: 'medium' as const,
            category: 'Data Structures',
            prompt: 'Design a data structure that follows the constraints of a Least Recently Used (LRU) cache with get(key) and put(key, value) in O(1) average time.',
            expected_topics: ['doubly linked list', 'hash map', 'cache eviction'],
            examples: [
              { input: 'LRUCache(2); put(1,1); put(2,2); get(1); put(3,3); get(2);', output: '[null, null, null, 1, null, -1]', explanation: 'key 2 was evicted because key 1 was retrieved.' },
            ],
            constraints: ['1 <= capacity <= 3000', 'get and put must run in O(1) average time'],
            optimization_tip: 'Combine a Doubly Linked List with a Hash Map to get O(1) node removal and insertion.',
          },
          {
            title: 'Task Scheduling with Deadlines',
            difficulty: 'medium' as const,
            category: 'Greedy & Heap',
            prompt: 'Given an array of tasks with execution times and priorities, determine the minimum latency required to schedule all tasks without starving high-priority workloads.',
            expected_topics: ['priority queue', 'greedy', 'sorting'],
            constraints: ['1 <= tasks.length <= 50000'],
            optimization_tip: 'A Min-Priority Queue lets you pick the lowest remaining deadline in O(log N).',
          },
          {
            title: 'Distributed Rate Limiter Algorithm',
            difficulty: 'hard' as const,
            category: 'System Design & Algorithms',
            prompt: 'Implement a Token Bucket or Sliding Window Log rate limiter that handles concurrent requests across distributed instances with minimal locking contention.',
            expected_topics: ['sliding window', 'concurrency', 'rate limiting'],
            constraints: ['Must sustain 100k requests/second', 'Max drift 50ms'],
            optimization_tip: 'A Sliding Window Counter backed by atomic increments reduces memory compared to storing individual timestamp logs.',
          },
        ],
      };
    }
  }

  private stripCodeCommentsAndStrings(
    line: string,
    language: string,
    inBlockComment: boolean,
    inTripleQuote: '"' | "'" | null,
  ): {
    cleaned: string;
    inBlockComment: boolean;
    inTripleQuote: '"' | "'" | null;
    unclosedQuote?: string;
  } {
    const lang = language.trim().toLowerCase();
    const isPython = lang === 'python' || lang === 'py';
    const isSql = lang === 'sql';
    let out = '';
    let i = 0;
    let activeQuote: '"' | "'" | '`' | null = null;

    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1] || '';

      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          out += '  ';
          i += 2;
          continue;
        }
        out += ' ';
        i++;
        continue;
      }

      if (inTripleQuote) {
        if (
          line[i] === inTripleQuote &&
          line[i + 1] === inTripleQuote &&
          line[i + 2] === inTripleQuote
        ) {
          inTripleQuote = null;
          out += '   ';
          i += 3;
          continue;
        }
        if (ch === '\\' && i + 1 < line.length) {
          out += '  ';
          i += 2;
          continue;
        }
        out += ' ';
        i++;
        continue;
      }

      if (activeQuote) {
        if (ch === '\\' && i + 1 < line.length) {
          out += '  ';
          i += 2;
          continue;
        }
        if (ch === activeQuote) {
          activeQuote = null;
        }
        out += ' ';
        i++;
        continue;
      }

      if (isPython && (ch === '"' || ch === "'") && next === ch && line[i + 2] === ch) {
        inTripleQuote = ch;
        out += '   ';
        i += 3;
        continue;
      }

      if (isPython && ch === '#') {
        break;
      }
      if (isSql && ch === '-' && next === '-') {
        break;
      }
      if (!isPython && ch === '/' && next === '/') {
        break;
      }
      if (!isPython && ch === '/' && next === '*') {
        inBlockComment = true;
        out += '  ';
        i += 2;
        continue;
      }

      if (ch === '"' || ch === "'" || (!isPython && !isSql && ch === '`')) {
        activeQuote = ch;
        out += ' ';
        i++;
        continue;
      }

      out += ch;
      i++;
    }

    const unclosedQuote =
      activeQuote && activeQuote !== '`' ? activeQuote : undefined;

    return { cleaned: out, inBlockComment, inTripleQuote, unclosedQuote };
  }

  private detectDeterministicSyntaxIssues(code: string, language: string): string[] {
    if (!code || !code.trim()) {
      return ['Editor is empty: write a valid solution before running or debugging.'];
    }

    const issues: string[] = [];
    const lang = language.trim().toLowerCase();
    const isPython = lang === 'python' || lang === 'py';
    const isJavaScript = lang === 'javascript' || lang === 'js';

    if (isJavaScript) {
      try {
        new vm.Script(code);
      } catch (err: any) {
        const msg = String(err?.message || 'Invalid JavaScript syntax');
        if (!msg.includes('outside a module') && !msg.includes("Unexpected token 'export'")) {
          const lineMatch = String(err?.stack || '').match(/evalmachine\.<anonymous>:(\d+)/);
          const linePrefix = lineMatch ? `Line ${lineMatch[1]}: ` : '';
          issues.push(`${linePrefix}SyntaxError: ${msg}`);
        }
      }
    }

    const lines = code.split(/\r?\n/);
    const bracketStack: Array<{ ch: string; line: number }> = [];
    const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
    const openersFor: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

    let inBlockComment = false;
    let inTripleQuote: '"' | "'" | null = null;
    let pyHeaderExpectingIndent: { line: number; indent: number; keyword: string } | null = null;

    for (let idx = 0; idx < lines.length; idx++) {
      const lineNum = idx + 1;
      const rawLine = lines[idx];
      const depthBefore = bracketStack.length;

      const {
        cleaned,
        inBlockComment: nextBlock,
        inTripleQuote: nextTriple,
        unclosedQuote,
      } = this.stripCodeCommentsAndStrings(rawLine, language, inBlockComment, inTripleQuote);
      inBlockComment = nextBlock;
      inTripleQuote = nextTriple;

      if (unclosedQuote) {
        issues.push(`Line ${lineNum}: SyntaxError: Unclosed string literal (${unclosedQuote}).`);
      }

      for (const ch of cleaned) {
        if (ch === '(' || ch === '[' || ch === '{') {
          bracketStack.push({ ch, line: lineNum });
        } else if (ch === ')' || ch === ']' || ch === '}') {
          const top = bracketStack[bracketStack.length - 1];
          if (!top || top.ch !== openersFor[ch]) {
            issues.push(`Line ${lineNum}: SyntaxError: Unexpected or unmatched '${ch}'.`);
          } else {
            bracketStack.pop();
          }
        }
      }

      if (isPython) {
        const trimmed = cleaned.trim();
        const leadingIndent = (rawLine.match(/^(\s*)/)?.[1] || '').replace(/\t/g, '    ').length;

        if (pyHeaderExpectingIndent && trimmed.length > 0 && depthBefore === 0) {
          if (leadingIndent <= pyHeaderExpectingIndent.indent) {
            issues.push(
              `Line ${lineNum}: IndentationError: expected an indented block after '${pyHeaderExpectingIndent.keyword}' statement on line ${pyHeaderExpectingIndent.line}.`,
            );
          }
          pyHeaderExpectingIndent = null;
        }

        const hasLineContinuation = trimmed.endsWith('\\');
        if (trimmed.length > 0 && bracketStack.length === 0 && !hasLineContinuation) {
          if (/^else\s+if\b/.test(trimmed)) {
            issues.push(
              `Line ${lineNum}: SyntaxError: Invalid 'else if' in Python (use 'elif' instead).`,
            );
          } else {
            const headerMatch = trimmed.match(
              /^(async\s+(?:def|for|with)|def|if|elif|else|for|while|try|except|finally|with|class)\b/,
            );
            if (headerMatch) {
              const kw = headerMatch[1].replace(/\s+/g, ' ');
              if (!trimmed.endsWith(':') && !/^[^:]*:\s*\S+/.test(trimmed)) {
                issues.push(
                  `Line ${lineNum}: SyntaxError: expected ':' after '${kw}' statement.`,
                );
              } else if (trimmed.endsWith(':')) {
                pyHeaderExpectingIndent = { line: lineNum, indent: leadingIndent, keyword: kw };
              }
            }
          }
        }
      }
    }

    if (pyHeaderExpectingIndent && issues.length === 0) {
      issues.push(
        `Line ${pyHeaderExpectingIndent.line}: IndentationError: expected an indented block after '${pyHeaderExpectingIndent.keyword}' statement.`,
      );
    }

    if (inTripleQuote) {
      issues.push(`SyntaxError: Unterminated triple-quoted string (${inTripleQuote.repeat(3)}).`);
    }

    for (const unclosed of bracketStack) {
      issues.push(
        `Line ${unclosed.line}: SyntaxError: Unclosed '${unclosed.ch}' (missing '${pairs[unclosed.ch]}').`,
      );
    }

    return Array.from(new Set(issues));
  }

  async evaluateCodingSubmission(
    question: string,
    code: string,
    language: string,
  ) {
    const isSql = language.trim().toUpperCase() === 'SQL';
    const syntaxIssues = this.detectDeterministicSyntaxIssues(code, language);
    try {
      const prompt = isSql
        ? `
You are a senior database architect and SQL technical interviewer. Evaluate the candidate's SQL query solution.

Question & Table Schemas:
${question}

Candidate SQL Query:
${code}

Evaluation Guidelines for SQL:
- Check ANSI SQL / PostgreSQL syntax correctness.
- Validate table joins, aliases, WHERE / HAVING filtering conditions, GROUP BY expressions, and column projections.
- Check NULL handling (e.g. COALESCE, IS NULL), duplicate handling (DISTINCT, UNION vs UNION ALL), and window function usage where needed.
- Assess query performance and indexing opportunities:
  - time_complexity: Explain plan / execution cost (e.g. "O(N) Seq Scan", "O(M + N) Hash Join", "O(N log N) Sort / Window", "O(log N) B-Tree Index Scan").
  - space_complexity: Auxiliary working memory usage (e.g. "O(1) Streaming", "O(K) Hash Table Buffer", "O(N) Temp Table / Work Mem").
- score must be 0 to 100 based on query correctness, edge cases, and performance.
- feedback: max 3 concise sentences highlighting correctness and indexing/execution plan suggestions.

Output MUST be valid JSON exactly:
{
  "score": number,
  "feedback": string,
  "strengths": string[],
  "improvements": string[],
  "time_complexity": string,
  "space_complexity": string
}
`
        : `
You are a coding interviewer. Evaluate the submitted solution.

Question:
${question}

Language: ${language}

Candidate code:
${code}

Output MUST be valid JSON exactly:
{
  "score": number,
  "feedback": string,
  "strengths": string[],
  "improvements": string[],
  "time_complexity": string,
  "space_complexity": string
}

Constraints:
- Strictly verify syntax first line-by-line (missing colons in Python, unclosed brackets/quotes, invalid keywords, compilation/parse errors).
- If the code has ANY syntax error that prevents compilation or execution, score MUST be <= 20 and feedback MUST point out the exact syntax error.
- score must be 0 to 100
- feedback max 3 concise sentences
${syntaxIssues.length > 0 ? `\nDeterministic compiler/syntax pre-check already flagged:\n${syntaxIssues.map((s) => `- ${s}`).join('\n')}\nEnsure the score is <= 20 and your feedback explains these syntax failures.` : ''}
`;

      const result = await this.generateJson(prompt);
      let finalScore = Math.max(0, Math.min(100, Number(result?.score) || 0));
      const aiFeedback =
        typeof result?.feedback === 'string'
          ? result.feedback
          : isSql
            ? 'Your SQL query syntax is partially valid. Review column projections, JOIN conditions, and NULL handling.'
            : 'Your solution is partially correct. Improve edge case handling and complexity explanation.';
      const aiStrengths = Array.isArray(result?.strengths)
        ? result.strengths.filter((s: unknown) => typeof s === 'string')
        : [];
      const aiImprovements = Array.isArray(result?.improvements)
        ? result.improvements.filter((s: unknown) => typeof s === 'string')
        : [];

      if (syntaxIssues.length > 0) {
        finalScore = Math.min(finalScore, 20);
      }

      const combinedImprovements = Array.from(new Set([...syntaxIssues, ...aiImprovements]));
      const finalFeedback =
        syntaxIssues.length > 0 && !/syntax|indent|colon|unclosed|parse/i.test(aiFeedback)
          ? `Code fails syntax checks (${syntaxIssues[0]}). ${aiFeedback}`
          : aiFeedback;

      return {
        score: finalScore,
        feedback: finalFeedback,
        strengths: syntaxIssues.length > 0 ? [] : aiStrengths,
        improvements: combinedImprovements,
        time_complexity:
          typeof result?.time_complexity === 'string'
            ? result.time_complexity
            : isSql
              ? 'O(N) Hash Join'
              : 'O(N)',
        space_complexity:
          typeof result?.space_complexity === 'string'
            ? result.space_complexity
            : isSql
              ? 'O(K) Hash Buffer'
              : 'O(N)',
      };
    } catch (error: any) {
      this.logger.error('Coding evaluation failed', error?.message || error);
      throw new Error('AI coding evaluation failed');
    }
  }

  async getCodingHint(
    question: string,
    code: string,
    language: string,
  ) {
    const isSql = language.trim().toUpperCase() === 'SQL';
    try {
      const prompt = isSql
        ? `
You are a senior database administrator and SQL mentor helping a candidate write a SQL query during an interview.
Question & Schema:
${question}

Candidate's current SQL query:
${code.trim() ? code : '(Candidate has not written query yet)'}

Provide progressive, encouraging SQL guidance WITHOUT giving away the full final query.
Output MUST be valid JSON exactly:
{
  "hint": "A 1-2 sentence hint nudging them towards the core SQL clause, JOIN type, or window function.",
  "approach": "A 2-3 step high-level query structure (e.g. 1. JOIN Orders with Customers ON... 2. Apply GROUP BY and HAVING... 3. ORDER BY ...).",
  "complexity_tip": "Target query plan and indexing tip (e.g. Index on foreign key to enable Index Scan instead of Seq Scan)."
}
`
        : `
You are a senior algorithmic mentor helping a candidate during a live coding interview.
Question:
${question}

Selected Language: ${language}

Candidate's current code (may be empty or incomplete):
${code.trim() ? code : '(Candidate has not written code yet)'}

Provide progressive, encouraging guidance to unblock them WITHOUT writing out the full complete solution code.
Output MUST be valid JSON exactly:
{
  "hint": "A 1-2 sentence hint nudging them towards the core data structure or observation.",
  "approach": "A 2-3 step high-level approach (e.g. 1. Initialize map... 2. Iterate and check... 3. Return result).",
  "complexity_tip": "Target time and space complexity (e.g. O(N) time, O(N) space using a hash table)."
}
`;
      const result = await this.generateJson(prompt);
      return {
        hint:
          typeof result?.hint === 'string'
            ? result.hint
            : isSql
              ? 'Identify which tables contain the necessary attributes and determine whether an INNER JOIN or LEFT JOIN is needed.'
              : 'Consider breaking the problem down and identifying which data structure offers the fastest lookups.',
        approach:
          typeof result?.approach === 'string'
            ? result.approach
            : isSql
              ? '1. Determine the driving table and JOINs.\n2. Apply WHERE filters and GROUP BY.\n3. Compute aggregates and sort with ORDER BY.'
              : '1. Define the input bounds. 2. Track seen elements with an efficient lookup table. 3. Return the result.',
        complexity_tip:
          typeof result?.complexity_tip === 'string'
            ? result.complexity_tip
            : isSql
              ? 'Target an Index Scan or Hash Join avoiding quadratic nested loops.'
              : 'Optimal target: O(N) time and O(N) auxiliary space.',
      };
    } catch (error: any) {
      this.logger.error('Coding hint failed', error?.message || error);
      if (isSql) {
        return {
          hint: 'Identify the primary driving table and which relational JOINs are required. Check which columns need aggregation.',
          approach: '1. Specify FROM and required JOIN conditions.\n2. Filter rows with WHERE and group by primary keys.\n3. Apply HAVING filters and ORDER BY.',
          complexity_tip: 'Leverage composite indexes on join and filter columns to avoid table scans.',
        };
      }
      return {
        hint: 'Break the problem down into smaller sub-problems. Identify the base case and examine if past state can be cached.',
        approach: '1. Validate constraints. 2. Choose an optimal data structure (Map, Set, or Two Pointers). 3. Iterate once while updating state.',
        complexity_tip: 'Aim for O(N) time complexity.',
      };
    }
  }

  async debugCodingSubmission(
    question: string,
    code: string,
    language: string,
  ) {
    const isSql = language.trim().toUpperCase() === 'SQL';
    const syntaxIssues = this.detectDeterministicSyntaxIssues(code, language);
    try {
      const prompt = isSql
        ? `
You are an expert database query optimizer and SQL debugger. Analyze the candidate's SQL query for syntax errors, logical bugs, and database pitfalls.

Question & Table Schemas:
${question}

Candidate SQL Query:
${code.trim() ? code : '-- empty'}

Common SQL Issues to check:
- Unaggregated columns in SELECT missing from GROUP BY clause
- Missing or incorrect ON condition in JOIN (causing Cartesian cross products)
- Comparing with NULL using '=' instead of 'IS NULL' or 'IS NOT NULL'
- Using aggregate functions in WHERE instead of HAVING
- Subquery returning multiple rows in scalar comparison
- Misplaced commas, misspelled SQL keywords, or unclosed parentheses

Output MUST be valid JSON exactly:
{
  "has_issues": boolean,
  "issues": ["Concise description of SQL issue 1", "Issue 2..."],
  "suggestions": ["Specific tip on how to fix issue 1", "Tip 2..."],
  "fixed_code": "Optional corrected SQL snippet if applicable"
}
`
        : `
You are an expert compiler and code reviewer. Analyze the candidate's code for syntax errors, logical bugs, off-by-one errors, edge cases, and infinite loops.

Question:
${question}

Language: ${language}

Candidate Code:
${code.trim() ? code : '// empty'}
${syntaxIssues.length > 0 ? `\nDeterministic syntax pre-check detected these errors (MUST be reported with has_issues: true):\n${syntaxIssues.map((s) => `- ${s}`).join('\n')}` : ''}

Output MUST be valid JSON exactly:
{
  "has_issues": boolean,
  "issues": ["Concise description of bug 1", "Bug 2..."],
  "suggestions": ["Specific tip on how to fix issue 1", "Tip 2..."],
  "fixed_code": "Optional snippet illustrating the corrected lines if applicable"
}
`;
      const result = await this.generateJson(prompt);
      const aiIssues = Array.isArray(result?.issues)
        ? result.issues.filter((i: unknown) => typeof i === 'string')
        : [];
      const mergedIssues = Array.from(new Set([...syntaxIssues, ...aiIssues]));
      const aiSuggestions = Array.isArray(result?.suggestions)
        ? result.suggestions.filter((s: unknown) => typeof s === 'string')
        : [];
      const mergedSuggestions =
        syntaxIssues.length > 0 && aiSuggestions.length === 0
          ? ['Fix the syntax/indentation error(s) listed above before running or evaluating your code.']
          : aiSuggestions;

      return {
        has_issues: syntaxIssues.length > 0 || Boolean(result?.has_issues ?? mergedIssues.length > 0),
        issues: mergedIssues,
        suggestions: mergedSuggestions,
        fixed_code: typeof result?.fixed_code === 'string' ? result.fixed_code : undefined,
      };
    } catch (error: any) {
      this.logger.error('Coding debug failed', error?.message || error);
      if (syntaxIssues.length > 0) {
        return {
          has_issues: true,
          issues: syntaxIssues,
          suggestions: ['Fix the syntax error(s) above before running your solution.'],
        };
      }
      if (isSql) {
        return {
          has_issues: false,
          issues: ['Could not run deep query plan analysis at this moment.'],
          suggestions: ['Verify all non-aggregated SELECT columns are in GROUP BY, and verify all JOIN conditions.'],
        };
      }
      return {
        has_issues: false,
        issues: ['Could not run deep static analysis at this moment.'],
        suggestions: ['Double check loop boundaries, variable declarations, and null/undefined edge cases.'],
      };
    }
  }

  async analyzeJobMarket(resumeText: string, jobDescriptions: string[]) {
    try {
      const prompt = `
You are an expert ATS recruiter and hiring manager. The candidate wants to apply to several roles.
Here are the Job Descriptions they provided:
${jobDescriptions.map((jd, i) => `--- JD ${i + 1} ---\n${jd}`).join('\n')}

And here is the Candidate's Resume:
${resumeText}

Analyze the resume against these multiple job descriptions. 
Do NOT invent skills, employers, or numbers.

SCORING RUBRIC FOR EACH ROLE'S FIT SCORE (fitRanking from 0 to 100):
Compute each job's fit score from the resume using these weighted components:
1. REQUIRED Skills & Tools (weight 60%): The share of the job's explicitly REQUIRED skills, frameworks, languages, and tools that clearly and demonstrably appear in the resume.
2. PREFERRED / Nice-to-Have Items (weight 15%): The share of preferred, bonus, or secondary qualifications present in the resume.
3. Experience & Project Evidence (weight 15%): Concrete evidence of relevant work experience, responsibilities, scale, and projects matching the JD.
4. Education & Seniority / Level Match (weight 10%): Match with the required education, degree, and years of experience or seniority level.

MANDATORY SCORE CAPS & CALIBRATION RULES:
- If the resume is missing more than half (>50%) of the explicitly required skills or tools for a role, the fitRanking MUST NOT exceed 70.
- If the resume is missing many core skills (3 or more key technologies), the fitRanking MUST NOT exceed 80.
- Scores of 90 and above are strictly reserved for roles where nearly every required skill is present with clear evidence.
- Do NOT reward similar-sounding skills as matches (for example, Docker experience does NOT cover Kubernetes; React does NOT cover Angular; Java does NOT cover C#).
- Make the scores differ when the roles differ in fit; do NOT give nearly identical high scores to every role.
- Count ONLY skills that appear in the resume; never assume, infer, or extrapolate skills.

Output MUST be valid JSON using this exact schema:
{
  "jobTargets": [
    {
      "title": "string (inferred job title from JD)",
      "company": "string (inferred company from JD if any)",
      "jd": "string (the original JD text or summary)",
      "fitRanking": number (0-100 fit score for this specific JD adhering to the rubric and caps above)
    }
  ],
  "missingKeywords": [
    "string (keywords missing across MOST of the jobs)"
  ],
  "priorityList": [
    "string (a short 'learn these first' priority list based on the gaps)"
  ]
}
      `;

      return await this.generateJson(prompt);
    } catch (error: any) {
      this.logger.error('Job Market analysis failed', error?.message || error);
      throw new Error('AI Job Market analysis failed');
    }
  }

  async generateReverseQuestions(resumeText: string, jobDescription: string) {
    try {
      const prompt = `
        You are an expert technical recruiter and career coach.
        Based ONLY on the candidate's resume and the job description, generate strategic questions for the candidate to ask the interviewer.
        The questions should demonstrate deep engagement, highlight the candidate's strengths implicitly, and uncover valuable information about the role.
        Do NOT invent facts about the candidate or company.
        
        Group the questions strictly into these 4 topics: "team", "role success", "growth", "culture".
        For each question, provide a short one-line "reason" explaining why it's a good question to ask.
        
        Output MUST be valid JSON matching this schema exactly:
        {
          "team": [ { "question": "string", "reason": "string" } ],
          "role success": [ { "question": "string", "reason": "string" } ],
          "growth": [ { "question": "string", "reason": "string" } ],
          "culture": [ { "question": "string", "reason": "string" } ]
        }
        
        Resume: ${resumeText}
        Job Description: ${jobDescription}
      `;

      return await this.generateJson(prompt);
    } catch (error: any) {
      const message = String(error?.message || error || 'Unknown AI error');
      this.logger.error('Reverse questions generation failed', message);
      throw new Error(`AI processing failed: ${message}`);
    }
  }

  async generateOutreach(
    resumeText: string,
    jobDescription: string,
    type: string,
    tone: string,
    length: string,
  ): Promise<string> {
    try {
      const prompt = `
        You are an expert career coach and professional copywriter.
        Based ONLY on the candidate's resume and the job description, write a ${length} ${type.replace('_', ' ')} for the candidate.
        The tone should be ${tone}.
        
        CRITICAL RULES:
        1. Keep every claim traceable to the resume or job description. NEVER invent employers, degrees, numbers, certifications, or skills.
        2. Do not use strength words such as "extensive", "proven track record", "expert", "highly experienced", "mastered" or "deep expertise" unless the same level of claim appears in the resume. Describe experience at the level the resume shows (for example "hands-on experience", "worked with", "built").
        3. Weave in the most relevant matched skills naturally.
        4. Describe missing skills only as willingness to learn, NEVER as experience.
        5. Placeholders must always appear in square brackets exactly as [Company Name], [Hiring Manager], and [Your Phone/LinkedIn] so they are easy to spot. Never write them without brackets.
        6. Do NOT output markdown formatting like \`\`\` or bold tags. Output pure plain text.
        
        Resume:
        ${resumeText}
        
        Job Description:
        ${jobDescription}
      `;

      return await this.generateText(prompt);
    } catch (error: any) {
      const message = String(error?.message || error || 'Unknown AI error');
      this.logger.error('Outreach generation failed', message);
      throw new Error(`AI processing failed: ${message}`);
    }
  }

  private buildFallbackStructuredResume(
    profile: OnboardingProfileInput,
  ): StructuredResume {
    const cleanSkills = (profile.skills || [])
      .map((s) => s.trim())
      .filter(Boolean);
    const targetRoleLabel =
      (profile.targetRoles || []).filter(Boolean).join(' / ') ||
      'Software Engineer';

    const summary =
      profile.summaryNotes?.trim() ||
      `Motivated ${profile.experienceLevel === 'student_fresher' ? 'entry-level candidate' : 'professional'} targeting ${targetRoleLabel} roles, bringing hands-on experience with ${cleanSkills.slice(0, 5).join(', ') || 'modern technologies'}.`;

    const cleanAdditionalLinks = (profile.additionalLinks || [])
      .filter((l) => l?.url?.trim())
      .map((l) => ({
        label: l.label?.trim() || 'Profile',
        url: l.url.trim(),
      }));

    return {
      personalInfo: {
        name: profile.fullName?.trim() || 'Candidate',
        email: profile.email?.trim() || '',
        phone: profile.phone?.trim() || '',
        location: profile.location?.trim() || '',
        linkedin: profile.linkedin?.trim() || '',
        github: profile.github?.trim() || '',
        portfolio: profile.portfolio?.trim() || '',
        additionalLinks: cleanAdditionalLinks,
      },
      summary,
      experience: (profile.experience || [])
        .filter((e) => e.company?.trim() || e.title?.trim())
        .map((e) => ({
          company: e.company?.trim() || '',
          title: e.title?.trim() || '',
          location: e.location?.trim() || '',
          startDate: e.startDate?.trim() || '',
          endDate: e.endDate?.trim() || 'Present',
          bullets: (e.description || '')
            .split(/\r?\n|•/)
            .map((b) => b.trim())
            .filter(Boolean),
        })),
      education: (profile.education || [])
        .filter((ed) => ed.institution?.trim() || ed.degree?.trim())
        .map((ed) => ({
          institution: ed.institution?.trim() || '',
          degree: ed.degree?.trim() || '',
          location: ed.location?.trim() || '',
          startDate: ed.startDate?.trim() || '',
          endDate: ed.endDate?.trim() || '',
          gpa: ed.gpa?.trim() || '',
        })),
      skills:
        cleanSkills.length > 0
          ? [{ category: 'Core Skills', items: cleanSkills }]
          : [],
      projects: (profile.projects || [])
        .filter((p) => p.name?.trim())
        .map((p) => ({
          name: p.name.trim(),
          technologies: (p.technologies || []).map((t) => t.trim()).filter(Boolean),
          description: p.description?.trim() || '',
          bullets: (p.description || '')
            .split(/\r?\n|•/)
            .map((b) => b.trim())
            .filter(Boolean),
          link: p.link?.trim() || '',
        })),
      achievements: (profile.achievements || [])
        .map((a) => a.trim())
        .filter(Boolean)
        .map((a) => ({
          label: 'Achievement',
          text: a,
        })),
    };
  }

  async buildResumeFromProfile(
    profile: OnboardingProfileInput,
  ): Promise<StructuredResume> {
    try {
      const targetRolesText =
        (profile.targetRoles || []).filter(Boolean).join(', ') ||
        'Software Engineer';
      const levelText = profile.experienceLevel || 'junior';

      const prompt = `
You are an expert ATS resume writer and career coach.
Build a clean, single-page, ATS-optimized structured resume from the candidate's raw profile details below.

CRITICAL RULES:
1. STRICT TRUTHFULNESS & ZERO FABRICATION:
   - ONLY use skills, companies, institutions, degrees, dates, projects, and URLs explicitly provided in the candidate's input.
   - NEVER invent employers, degrees, dates, metrics, percentages, or URLs that were not provided.
   - If the candidate gave rough descriptions for experience or projects, rewrite them into crisp, high-impact, action-verb bullet points without inventing fake statistics.
2. TARGET ROLE ALIGNMENT:
   - Tailor the professional summary (2-3 concise sentences, no fluff buzzwords like "visionary" or "proven track record") and bullet framing toward these target roles: ${targetRolesText} (experience level: ${levelText}).
3. SKILL GROUPING:
   - Group ONLY the candidate's provided skills into logical categories (e.g., "Languages", "Frameworks & Libraries", "Databases & Tools", or "Core Competencies"). Never add skills they did not list.
4. PRESERVE LINKS EXACTLY:
   - Copy provided LinkedIn, GitHub, Portfolio, Additional Profile Links (HackerRank, LeetCode, etc.), and Project URLs verbatim if present, otherwise leave empty string "".
5. BOLD KEY HIGHLIGHTS IN BULLETS:
   - Wrap 1 to 2 high-value technologies, architectures, or concrete outcomes per bullet inside **double asterisks** (e.g., "Built **JWT-secured REST APIs** with **Java Spring Boot**", or "Solved **200+ DSA problems** across LeetCode and HackerRank") so recruiters catch impact immediately.

CANDIDATE INPUT PROFILE (JSON):
${JSON.stringify(profile, null, 2)}

Output MUST be valid JSON matching this schema exactly:
{
  "personalInfo": {
    "name": "string",
    "email": "string",
    "phone": "string",
    "location": "string",
    "linkedin": "string",
    "github": "string",
    "portfolio": "string",
    "additionalLinks": [
      {
        "label": "string (e.g. LeetCode, HackerRank, CodeChef)",
        "url": "string"
      }
    ]
  },
  "summary": "string",
  "experience": [
    {
      "company": "string",
      "title": "string",
      "location": "string",
      "startDate": "string",
      "endDate": "string",
      "bullets": ["string"]
    }
  ],
  "education": [
    {
      "institution": "string",
      "degree": "string",
      "location": "string",
      "startDate": "string",
      "endDate": "string",
      "gpa": "string"
    }
  ],
  "skills": [
    {
      "category": "string",
      "items": ["string"]
    }
  ],
  "projects": [
    {
      "name": "string",
      "technologies": ["string"],
      "description": "string",
      "bullets": ["string"],
      "link": "string"
    }
  ],
  "achievements": [
    {
      "label": "string",
      "text": "string"
    }
  ]
}
`;

      const aiResult = await this.generateJson(prompt);
      if (!aiResult || typeof aiResult !== 'object' || !aiResult.personalInfo) {
        return this.buildFallbackStructuredResume(profile);
      }

      const cleanAdditionalLinks = (profile.additionalLinks || [])
        .filter((l) => l?.url?.trim())
        .map((l) => ({
          label: l.label?.trim() || 'Profile',
          url: l.url.trim(),
        }));

      // Ensure personal links remain strictly grounded in user input
      aiResult.personalInfo = {
        name: aiResult.personalInfo.name || profile.fullName || 'Candidate',
        email: profile.email || aiResult.personalInfo.email || '',
        phone: profile.phone || aiResult.personalInfo.phone || '',
        location: profile.location || aiResult.personalInfo.location || '',
        linkedin: profile.linkedin?.trim() || '',
        github: profile.github?.trim() || '',
        portfolio: profile.portfolio?.trim() || '',
        additionalLinks: cleanAdditionalLinks,
      };
      aiResult.experience = Array.isArray(aiResult.experience)
        ? aiResult.experience
        : [];
      aiResult.education = Array.isArray(aiResult.education)
        ? aiResult.education
        : [];
      aiResult.skills = Array.isArray(aiResult.skills) ? aiResult.skills : [];
      aiResult.projects = Array.isArray(aiResult.projects)
        ? aiResult.projects
        : [];
      aiResult.achievements = Array.isArray(aiResult.achievements)
        ? aiResult.achievements
        : [];

      return aiResult as StructuredResume;
    } catch (error: any) {
      this.logger.warn(
        `AI buildResumeFromProfile fell back to deterministic builder: ${error?.message || error}`,
      );
      return this.buildFallbackStructuredResume(profile);
    }
  }

  async generateSkepticAudit(
    resumeText: string,
    jobTitle: string,
    jobDescription: string,
  ): Promise<SkepticAuditResult> {
    try {
      const prompt = `
You are an adversarial, brutally honest Hiring Committee Member & Staff Engineer performing a 10-second Red-Flag & Cross-Examination Audit on a candidate applying for: ${jobTitle}.

Your job is NOT to flatter the candidate. Your job is to uncover:
1. SILENT REJECTION RED FLAGS (Part 1 — "Hiring Committee Skeptic"):
   What unspoken objections would make a recruiter or hiring manager reject this resume silently?
   Look closely for:
   - Unbacked Skills / Keyword Stuffing (skills listed in Skills section with ZERO proof in Experience or Projects)
   - Missing Production/Deployment Proof (e.g. "built web apps" with no live link, metrics, tests, or scale)
   - Scope / Ownership Ambiguity ("worked on...", "helped with..." without clear personal ownership)
   - Role / Seniority Mismatch against the JD
   - Short tenures, unexplained gaps, or vague buzzwords without evidence
   For EVERY red flag, provide:
   - a concrete "fixAction" (exact edit or proof to add on the resume)
   - a crisp 2-sentence "verbalDefense" (how to defend it convincingly if challenged in an interview).

2. RESUME CROSS-EXAMINATION TRAP MAP (Part 2 — "Bullet Defense Radar"):
   Pick 5 to 7 specific actual claims/bullets/skills directly quoted from the candidate's resume below.
   Rate each one's Interview Grill Risk:
   - "high": Bold technical claim, security/AI/scale claim, or unbacked skill that senior engineers love to grill
   - "medium": Standard project/work bullet that invites "how did you implement X?" follow-ups
   - "safe": Solid, clear, grounded claim unlikely to trip the candidate up
   For each item, provide:
   - exact "bullet" text quoted from the resume
   - "section" ("Experience", "Projects", "Skills", or "Summary")
   - "whyGrillable" (1 sentence explaining the trap)
   - 2 to 3 sharp "trapQuestions" an interviewer will ask on that exact claim
   - "strongDefenseOutline" (key concepts, architecture decisions, or trade-offs a credible answer must include).

CRITICAL ACCURACY RULE:
Only reference skills, projects, companies, and lines actually present in the candidate's resume below. Never fabricate resume content.

Target Role: ${jobTitle}
Job Description:
${jobDescription}

Candidate Resume:
${resumeText}

Output MUST be valid JSON matching this schema exactly:
{
  "rejectionRiskScore": number (0 to 100, where 0 is zero red flags and 100 is almost certain silent rejection),
  "committeeVerdict": "Strong Pass" | "Borderline — Expect Grilling" | "High Rejection Risk",
  "committeeSummary": "string (2 blunt sentences summarizing the hiring committee's first impression)",
  "redFlags": [
    {
      "severity": "critical" | "warning" | "minor",
      "category": "string (e.g. Unbacked Skill, Missing Proof, Ownership Ambiguity, Seniority Fit)",
      "redFlag": "string",
      "evidenceFromResume": "string",
      "fixAction": "string",
      "verbalDefense": "string"
    }
  ],
  "bulletTrapMap": [
    {
      "bullet": "string (exact claim/bullet from the resume)",
      "section": "string (Experience | Projects | Skills | Summary)",
      "riskLevel": "high" | "medium" | "safe",
      "whyGrillable": "string",
      "trapQuestions": ["string"],
      "strongDefenseOutline": "string"
    }
  ]
}
`;

      const aiResult = await this.generateJson(prompt);
      const riskScore = Math.max(
        0,
        Math.min(100, Number(aiResult?.rejectionRiskScore ?? 45)),
      );
      const validVerdict =
        aiResult?.committeeVerdict === 'Strong Pass' ||
        aiResult?.committeeVerdict === 'Borderline — Expect Grilling' ||
        aiResult?.committeeVerdict === 'High Rejection Risk'
          ? aiResult.committeeVerdict
          : riskScore >= 65
            ? 'High Rejection Risk'
            : riskScore >= 35
              ? 'Borderline — Expect Grilling'
              : 'Strong Pass';

      return {
        rejectionRiskScore: riskScore,
        committeeVerdict: validVerdict,
        committeeSummary:
          aiResult?.committeeSummary ||
          'Review the red flags and trap questions below to strengthen your defense before applying.',
        redFlags: Array.isArray(aiResult?.redFlags) ? aiResult.redFlags : [],
        bulletTrapMap: Array.isArray(aiResult?.bulletTrapMap)
          ? aiResult.bulletTrapMap
          : [],
        generatedAt: new Date().toISOString(),
      };
    } catch (error: any) {
      const message = String(error?.message || error || 'Unknown AI error');
      this.logger.error('Skeptic audit generation failed', message);
      throw new Error(`AI skeptic audit failed: ${message}`);
    }
  }
}
