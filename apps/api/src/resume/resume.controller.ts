import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { OnboardingProfileInput, StructuredResume } from '@repo/types';
import { ResumeService } from './resume.service';
import { JwtAuthGuard } from '../auth/jwt.guard';

@Controller('resume')
export class ResumeController {
  constructor(private readonly resumeService: ResumeService) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(@UploadedFile() file: any, @Request() req: any) {
    return this.resumeService.parseAndSave(req.user.id, file);
  }

  @Post('build-from-profile')
  @UseGuards(JwtAuthGuard)
  async buildFromProfile(
    @Body() body: OnboardingProfileInput,
    @Request() req: any,
  ) {
    return this.resumeService.buildFromProfile(req.user.id, body);
  }

  @Patch(':id/structured')
  @UseGuards(JwtAuthGuard)
  async updateStructuredResume(
    @Param('id') id: string,
    @Body() body: { structuredResume: StructuredResume },
    @Request() req: any,
  ) {
    return this.resumeService.updateStructuredResume(
      req.user.id,
      id,
      body.structuredResume,
    );
  }

  @Get('latest')
  @UseGuards(JwtAuthGuard)
  async getLatestResume(@Request() req: any) {
    return this.resumeService.getLatestResume(req.user.id);
  }

  @Get('list')
  @UseGuards(JwtAuthGuard)
  async listResumes(@Request() req: any) {
    return this.resumeService.listResumes(req.user.id);
  }
}
