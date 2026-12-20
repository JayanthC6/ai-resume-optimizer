import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
// @ts-ignore
import PDFParser from 'pdf2json';
import { getDocumentProxy } from 'unpdf';
import {
  ExtractedLink,
  OnboardingProfileInput,
  StructuredResume,
} from '@repo/types';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class ResumeService {
  private readonly logger = new Logger(ResumeService.name);

  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  private flattenStructuredResumeToText(resume: StructuredResume): string {
    const lines: string[] = [];
    const p = resume.personalInfo;

    if (p?.name) lines.push(p.name);
    const contactParts = [
      p?.email,
      p?.phone,
      p?.location,
      p?.linkedin,
      p?.github,
      p?.portfolio,
      ...(p?.additionalLinks || []).map((l) =>
        l?.label && l?.url ? `${l.label}: ${l.url}` : l?.url,
      ),
    ].filter(Boolean);
    if (contactParts.length > 0) lines.push(contactParts.join(' | '));

    if (resume.summary) {
      lines.push('', 'PROFESSIONAL SUMMARY', resume.summary);
    }

    if (resume.skills?.length) {
      lines.push('', 'SKILLS');
      for (const s of resume.skills) {
        if (s.items?.length) {
          lines.push(`${s.category}: ${s.items.join(', ')}`);
        }
      }
    }

    if (resume.experience?.length) {
      lines.push('', 'EXPERIENCE');
      for (const exp of resume.experience) {
        lines.push(
          `${exp.title} — ${exp.company}${exp.location ? ` (${exp.location})` : ''} [${exp.startDate || ''} - ${exp.endDate || 'Present'}]`,
        );
        for (const b of exp.bullets || []) {
          lines.push(`• ${b.replace(/\*\*/g, '')}`);
        }
      }
    }

    if (resume.projects?.length) {
      lines.push('', 'PROJECTS');
      for (const proj of resume.projects) {
        const tech = proj.technologies?.length
          ? ` | ${proj.technologies.join(', ')}`
          : '';
        lines.push(`${proj.name}${tech}${proj.link ? ` (${proj.link})` : ''}`);
        if (proj.description && (!proj.bullets || proj.bullets.length === 0)) {
          lines.push(`• ${proj.description.replace(/\*\*/g, '')}`);
        }
        for (const b of proj.bullets || []) {
          lines.push(`• ${b.replace(/\*\*/g, '')}`);
        }
      }
    }

    if (resume.education?.length) {
      lines.push('', 'EDUCATION');
      for (const ed of resume.education) {
        lines.push(
          `${ed.degree} — ${ed.institution}${ed.endDate ? ` (${ed.startDate ? `${ed.startDate} - ` : ''}${ed.endDate})` : ''}${ed.gpa ? ` | GPA: ${ed.gpa}` : ''}`,
        );
      }
    }

    if (resume.achievements?.length) {
      lines.push('', 'ACHIEVEMENTS');
      for (const ach of resume.achievements) {
        lines.push(`• ${ach.label ? `${ach.label}: ` : ''}${ach.text}`);
      }
    }

    return lines.join('\n').trim();
  }

  private extractLinksFromProfile(
    profile: OnboardingProfileInput,
  ): ExtractedLink[] {
    const links: ExtractedLink[] = [];
    if (profile.linkedin?.trim()) {
      links.push({ label: 'LinkedIn', url: profile.linkedin.trim() });
    }
    if (profile.github?.trim()) {
      links.push({ label: 'GitHub', url: profile.github.trim() });
    }
    if (profile.portfolio?.trim()) {
      links.push({ label: 'Portfolio', url: profile.portfolio.trim() });
    }
    for (const extra of profile.additionalLinks || []) {
      if (extra?.url?.trim()) {
        links.push({
          label: extra.label?.trim() || 'Profile',
          url: extra.url.trim(),
        });
      }
    }
    for (const proj of profile.projects || []) {
      if (proj.link?.trim()) {
        links.push({
          label: proj.name || 'Project',
          url: proj.link.trim(),
        });
      }
    }
    return links;
  }

  async buildFromProfile(userId: string, profile: OnboardingProfileInput) {
    if (!profile?.fullName?.trim()) {
      throw new BadRequestException('Full name is required to build a resume.');
    }

    const structuredResume = await this.aiService.buildResumeFromProfile(profile);
    const rawText = this.flattenStructuredResumeToText(structuredResume);
    const extractedLinks = this.extractLinksFromProfile(profile);

    const safeName = profile.fullName
      .trim()
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '');
    const originalFilename = `${safeName || 'Candidate'}_Built_Resume.pdf`;

    const resume = await this.prisma.resume.create({
      data: {
        userId,
        originalFilename,
        s3Key: `generated/${userId}/${Date.now()}_profile.json`,
        rawText,
        parsedData: {
          structuredResume,
          extractedLinks,
          source: 'profile_builder',
          targetRoles: profile.targetRoles || [],
        } as any,
      },
    });

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: profile.fullName.trim(),
        onboardingCompleted: true,
        profileData: profile as any,
      },
    });

    return {
      resumeId: resume.id,
      originalFilename: resume.originalFilename,
      rawText,
      structuredResume,
      targetRoles: profile.targetRoles || [],
      createdAt: resume.createdAt,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        fullName: updatedUser.fullName,
        subscription: updatedUser.subscription,
        onboardingCompleted: true,
        profileData: updatedUser.profileData,
      },
    };
  }

  async updateStructuredResume(
    userId: string,
    resumeId: string,
    structuredResume: StructuredResume,
  ) {
    const existing = await this.prisma.resume.findFirst({
      where: { id: resumeId, userId },
    });

    if (!existing) {
      throw new NotFoundException('Resume not found');
    }

    const rawText = this.flattenStructuredResumeToText(structuredResume);
    const prevParsed = (existing.parsedData as Record<string, any>) || {};

    const updated = await this.prisma.resume.update({
      where: { id: existing.id },
      data: {
        rawText,
        parsedData: {
          ...prevParsed,
          structuredResume,
        } as any,
      },
    });

    return {
      resumeId: updated.id,
      originalFilename: updated.originalFilename,
      rawText: updated.rawText,
      structuredResume,
      targetRoles: prevParsed.targetRoles || [],
      createdAt: updated.createdAt,
    };
  }

  async getLatestResume(userId: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!resume) return null;

    const parsed = (resume.parsedData as Record<string, any>) || {};
    return {
      resumeId: resume.id,
      originalFilename: resume.originalFilename,
      rawText: resume.rawText || '',
      structuredResume: parsed.structuredResume ?? null,
      targetRoles: parsed.targetRoles ?? [],
      source: parsed.source ?? 'pdf_upload',
      createdAt: resume.createdAt,
    };
  }

  async listResumes(userId: string) {
    const resumes = await this.prisma.resume.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return resumes.map((resume) => {
      const parsed = (resume.parsedData as Record<string, any>) || {};
      return {
        resumeId: resume.id,
        originalFilename: resume.originalFilename,
        rawText: resume.rawText || '',
        structuredResume: parsed.structuredResume ?? null,
        targetRoles: parsed.targetRoles ?? [],
        source: parsed.source ?? 'pdf_upload',
        createdAt: resume.createdAt,
      };
    });
  }

  async parseAndSave(userId: string, file: any) {
    try {
      // Basic text extraction for PDF. In a real app, buffer streams are safer.
      const rawText = await this.extractText(file.buffer);
      const extractedLinks = await this.extractPdfLinks(file.buffer);

      const resume = await this.prisma.resume.create({
        data: {
          userId,
          originalFilename: file.originalname,
          s3Key: `local-storage/${Date.now()}_${file.originalname}`,
          rawText,
          parsedData: {
            extractedLinks: extractedLinks as any,
          },
        },
      });

      return { resumeId: resume.id, status: 'completed' };
    } catch (e) {
      this.logger.error('Failed to parse resume', e);
      throw new Error('Failed to parse resume document');
    }
  }

  async extractPdfLinks(buffer: Buffer): Promise<ExtractedLink[]> {
    try {
      const doc = await getDocumentProxy(new Uint8Array(buffer));
      const extracted: ExtractedLink[] = [];
      const seen = new Set<string>();

      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        const page = await doc.getPage(pageNum);
        const [annotations, textContent] = await Promise.all([
          page.getAnnotations(),
          page.getTextContent(),
        ]);

        const textItems = (textContent?.items || []).filter(
          (item: any) =>
            typeof item?.str === 'string' &&
            item.str.trim().length > 0 &&
            Array.isArray(item?.transform),
        );

        for (const annot of annotations) {
          if (
            annot.subtype !== 'Link' ||
            !annot.url ||
            typeof annot.url !== 'string'
          ) {
            continue;
          }

          const rawUrl = annot.url.trim();
          const lowerUrl = rawUrl.toLowerCase();
          // Keep only https, http and mailto
          if (
            !lowerUrl.startsWith('https://') &&
            !lowerUrl.startsWith('http://') &&
            !lowerUrl.startsWith('mailto:')
          ) {
            continue;
          }

          const label = this.matchAnnotationLabel(annot, textItems);
          const pairKey = `${label.toLowerCase()}:::${rawUrl.toLowerCase()}`;
          if (!seen.has(pairKey)) {
            seen.add(pairKey);
            extracted.push({ label, url: rawUrl });
          }
        }
      }

      return extracted;
    } catch (err) {
      this.logger.warn('Failed to extract PDF links with unpdf', err);
      return [];
    }
  }

  private matchAnnotationLabel(annot: any, textItems: any[]): string {
    const rect = annot.rect;
    if (!rect || !Array.isArray(rect) || rect.length < 4) {
      return (annot.overlaidText || annot.contentsObj?.str || '').trim();
    }

    const annotLeft = Math.min(rect[0], rect[2]);
    const annotRight = Math.max(rect[0], rect[2]);
    const annotBottom = Math.min(rect[1], rect[3]);
    const annotTop = Math.max(rect[1], rect[3]);

    const tolerance = 4;
    const matched: Array<{ str: string; x: number; y: number }> = [];

    for (const item of textItems) {
      if (!item.str || !item.str.trim()) continue;
      const tx = Number(item.transform[4]);
      const ty = Number(item.transform[5]);
      const fontHeight = Math.abs(
        Number(item.transform[0] || item.transform[3] || item.height || 10),
      );
      const itemWidth = Number(item.width || 0);

      const textLeft = tx;
      const textRight = tx + itemWidth;
      const textBottom = ty - fontHeight * 0.35;
      const textTop = ty + fontHeight * 1.1;

      const overlapsX =
        textLeft <= annotRight + tolerance &&
        textRight >= annotLeft - tolerance;
      const overlapsY =
        textBottom <= annotTop + tolerance &&
        textTop >= annotBottom - tolerance;

      if (overlapsX && overlapsY) {
        matched.push({
          str: item.str,
          x: tx,
          y: ty,
        });
      }
    }

    if (matched.length > 0) {
      matched.sort((a, b) => {
        if (Math.abs(b.y - a.y) > 2) {
          return b.y - a.y;
        }
        return a.x - b.x;
      });
      const label = matched
        .map((m) => m.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (label) return label;
    }

    const fallback = (
      annot.overlaidText ||
      annot.contentsObj?.str ||
      ''
    ).trim();
    if (fallback) return fallback;

    // Derive label from url if no text matched
    const url = annot.url || '';
    if (url.startsWith('mailto:')) return url.replace(/^mailto:/i, '');
    if (/linkedin\.com/i.test(url)) return 'LinkedIn';
    if (/github\.com/i.test(url)) return 'GitHub';
    if (/leetcode\.com/i.test(url)) return 'LeetCode';
    if (/hackerrank\.com/i.test(url)) return 'HackerRank';
    return url;
  }

  private extractText(buffer: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      // @ts-ignore
      const pdfParser = new PDFParser(this, 1);

      // Temporarily suppress noisy pdf2json warnings
      const originalWarn = console.warn;
      console.warn = (...args: any[]) => {
        const msg = args?.[0]?.toString?.() || '';
        if (
          msg.includes('Unsupported: field.type of Link') ||
          msg.includes('NOT valid form element')
        ) {
          return;
        }
        originalWarn(...args);
      };

      pdfParser.on('pdfParser_dataError', (errData: any) => {
        console.warn = originalWarn;
        const parserError = errData?.parserError;
        reject(
          parserError instanceof Error
            ? parserError
            : new Error(String(parserError ?? 'PDF parsing failed')),
        );
      });

      pdfParser.on('pdfParser_dataReady', () => {
        console.warn = originalWarn;
        resolve(pdfParser.getRawTextContent());
      });

      pdfParser.parseBuffer(buffer);
    });
  }
}
