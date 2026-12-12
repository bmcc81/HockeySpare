import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LeagueQualificationsService } from './league-qualifications.service';

const TICK_MS = 60 * 60 * 1000;
const FIRST_TICK_DELAY_MS = 3 * 60 * 1000;

/** Looks hourly for qualifications that expire within a month. Each expiry date is reminded once. */
@Injectable()
export class LeagueQualificationReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeagueQualificationReminderScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly qualifications: LeagueQualificationsService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.REMINDERS_DISABLED === 'true') {
      return;
    }
    this.first = setTimeout(() => void this.tick(), FIRST_TICK_DELAY_MS);
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.first.unref();
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const sent = await this.qualifications.sendExpiryReminders();
      if (sent > 0) this.logger.log(`Sent ${sent} qualification reminder(s).`);
    } catch (err) {
      this.logger.error(`Qualification reminder run failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
