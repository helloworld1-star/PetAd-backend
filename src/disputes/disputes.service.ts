import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDisputeCommentDto } from './dto/create-dispute-comment.dto';
import { ListDisputeCommentsDto } from './dto/list-dispute-comments.dto';
import { PaginatedResponseDto, PaginationMetaDto } from '../common/dto/paginated-response.dto';

@Injectable()
export class DisputesService {
  constructor(private readonly prisma: PrismaService) {}

  async findOneWithComments(
    disputeId: string,
    userId: string,
    userRole: string,
    query: ListDisputeCommentsDto,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      include: {
        pet: true,
      },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

    const isAdmin = userRole === 'ADMIN';
    const isParty = dispute.initiatorId === userId || dispute.respondentId === userId;
    const isAssignedAdmin = dispute.assignedAdminId === userId;

    if (!isAdmin && !isParty && !isAssignedAdmin) {
      throw new NotFoundException('Dispute not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 100;
    const skip = (page - 1) * limit;

    const commentWhere: any = {
      disputeId,
    };

    if (!isAdmin) {
      commentWhere.internal = false;
    }

    const [comments, total] = await Promise.all([
      this.prisma.disputeComment.findMany({
        where: commentWhere,
        skip,
        take: limit,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.disputeComment.count({
        where: commentWhere,
      }),
    ]);

    return {
      ...dispute,
      comments: new PaginatedResponseDto(comments, new PaginationMetaDto(page, limit, total)),
    };
  }

  async addComment(
    disputeId: string,
    userId: string,
    userRole: string,
    dto: CreateDisputeCommentDto,
  ) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }

    const isAdmin = userRole === 'ADMIN';
    const isParty = dispute.initiatorId === userId || dispute.respondentId === userId;
    const isAssignedAdmin = dispute.assignedAdminId === userId;

    if (!isAdmin && !isParty && !isAssignedAdmin) {
      throw new NotFoundException('Dispute not found');
    }

    if (dispute.status === 'RESOLVED' || dispute.status === 'CLOSED') {
      throw new ConflictException('Cannot comment on a resolved or closed dispute');
    }

    const isInternal = dto.internal ?? false;
    if (isInternal && !isAdmin) {
      throw new ForbiddenException('Only admins can create internal notes');
    }

    const comment = await this.prisma.disputeComment.create({
      data: {
        disputeId,
        authorId: userId,
        content: dto.content,
        internal: isInternal,
      },
    });

    return comment;
  }
}
