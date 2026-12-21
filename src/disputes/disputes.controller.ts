import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  ConflictException,
  NotFoundException,
  Forbidden,
  BadRequestException,
  UnauthorizedException
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsBoolean, MaxLength, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateDisputeCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  content: string;

  @IsOptional()
  @IsBoolean()
  internal?: boolean;
}

@ApiTags('disputes')
@Controller('disputes')
@UseGuards(JwtAuthGuard)
export class DisputesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get dispute details including comments' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const userId = req.user?.userId || req.user?.sub;
    const role = req.user?.role;
    const isAdmin = role === 'ADMIN';

    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: {
        initiator: true,
        respondent: true,
        adoption: true,
        custody: true,
      },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

    if (!isAdmin && dispute.initiatorId !== userId && dispute.respondentId !== userId) {
      throw new NotFoundException('Dispute not found');
    }

    const page = pageStr ? parseInt(pageStr, 10) : 1;
    const limit = limitStr ? Math.min(parseInt(limitStr, 10), 500) : 100;
    const skip = (page - 1) * limit;

    const commentWhere: any = {
      disputeId: id,
    };

    if (!isAdmin) {
      commentWhere.internal = false;
    }

    const [comments, total] = await Promise.all([
      this.prisma.disputeComment.findMany({
        where: commentWhere,
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.disputeComment.count({
        where: commentWhere,
      }),
    ]);

    return {
      ...dispute,
      comments,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a comment to a dispute' })
  async addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    const userId = req.user?.userId || req.user?.sub;
    const role = req.user?.role;
    const isAdmin = role === 'ADMIN';

    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

    if (!isAdmin && dispute.initiatorId !== userId && dispute.respondentId !== userId) {
      throw new NotFoundException('Dispute not found');
    }

    const closedStatuses = ['RESOLVED', 'CLOSED', 'REJECTED'];
    if (closedStatuses.includes(dispute.status)) {
      throw new ConflictException('Cannot comment on a closed or resolved dispute');
    }

    const isInternal = dto.internal === true;
    if (isInternal && !isAdmin) {
      throw new ForbiddenException('Only admins can post internal notes');
    }

    const comment = await this.prisma.disputeComment.create({
      data: {
        disputeId: id,
        authorId: userId,
        content: dto.content,
        internal: isInternal,
      },
    });

    return comment;
  }
}
