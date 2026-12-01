import { IsOptional, IsString, IsIn, IsBoolean } from 'class-validator';

export class UpdateWebhookConfigDto {
  @IsOptional()
  @IsString()
  slackWebhookUrl?: string;

  @IsOptional()
  @IsString()
  discordWebhookUrl?: string;

  @IsOptional()
  @IsIn(['HIGH', 'MEDIUM', 'LOW'])
  minSeverity?: 'HIGH' | 'MEDIUM' | 'LOW';

  @IsOptional()
  @IsBoolean()
  slackEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  discordEnabled?: boolean;
}

export class TestWebhookDto {
  @IsIn(['slack', 'discord'])
  provider: 'slack' | 'discord';

  @IsOptional()
  @IsString()
  webhookUrl?: string;
}
