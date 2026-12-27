import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

export class AddWatchWordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value))
  @IsString()
  @Length(2, 60, { message: 'Use between 2 and 60 characters.' })
  word: string;
}
