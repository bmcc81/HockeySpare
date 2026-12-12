import { Body, Controller, Get, Headers, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PushService } from './push.service';

type AuthRequest = { user?: { id?: string; sub?: string } };

class PushKeysDto {
  @IsString() @IsNotEmpty() @MaxLength(200) p256dh!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) auth!: string;
}

class SubscribeDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) endpoint!: string;

  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}

class UnsubscribeDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) endpoint!: string;
}

@Controller('push')
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  /** Whether push is set up on the server, and the public key a browser subscribes with. */
  @Get('config')
  config() {
    return this.push.config();
  }

  @Post('subscriptions')
  subscribe(@Req() req: AuthRequest, @Body() dto: SubscribeDto, @Headers('user-agent') userAgent?: string) {
    return this.push.subscribe(this.userId(req), { endpoint: dto.endpoint, keys: dto.keys, userAgent });
  }

  @Post('subscriptions/remove')
  unsubscribe(@Req() req: AuthRequest, @Body() dto: UnsubscribeDto) {
    return this.push.unsubscribe(this.userId(req), dto.endpoint);
  }

  /** Sends a test push to the signed-in user's own devices. */
  @Post('test')
  async test(@Req() req: AuthRequest) {
    const delivered = await this.push.sendToUser(this.userId(req), {
      title: 'HockeySpare',
      body: 'Push notifications are on. This is a test.',
      link: '/',
    });
    return { delivered };
  }

  private userId(req: AuthRequest): string {
    const id = req.user?.id ?? req.user?.sub;
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
