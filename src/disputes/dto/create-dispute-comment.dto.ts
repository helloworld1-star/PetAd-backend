import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDisputeCommentDto {
  @ApiProperty({ description: 'Comment text (plain text, max 2000 characters)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  content: string;

  @ApiPropertyOptional({ description: 'Flag whether this is an internal admin note' })
  @IsOptional()
  @IsBoolean()
  internal?: boolean;
}
