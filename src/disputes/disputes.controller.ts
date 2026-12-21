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
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DisputesService } from './disputes.service';
import { CreateDisputeCommentDto } from './dto/create-dispute-comment.dto';
import { ListDisputeCommentsDto } from './dto/list-dispute-comments.dto';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

interface AuthRequest extends Request {
  user: { userId?: string; sub?: string; role: string };
}

@ApiTags('Disputes')
@Controller('disputes')
@UseGuards(JwtAuthGuard)
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get dispute details including comments' })
  @ApiResponse({ status: 200, description: 'Dispute details with comments' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Query() query: ListDisputeCommentsDto,
  ) {
    const userId = (req.user.userId || req.user.sub)!;
    return this.disputesService.findOneWithComments(id, userId, req.user.role, query);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a comment to a dispute' })
  @ApiResponse({ status: 201, description: 'Comment added successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Dispute not found' })
  @ApiResponse({ status: 409, description: 'Dispute is resolved/closed' })
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    const userId = (req.user.userId || req.user.sub)!;
    return this.disputesService.addComment(id, userId, req.user.role, dto);
  }
}
