import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LeagueRegistrationsService } from './league-registrations.service';

const TICK_MS = 60 * 60 * 1000;
const FIRST_TICK_DELAY_MS = 2 * 60 * 1000;

/**
 * Looks hourly for sign-up payments that are due within a few days and sends the reminder.
 * The service records each reminder, so restarts and overlapping runs never repeat one.
 */
@Injectable()
export class LeagueRegistrationReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeagueRegistrationReminderScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly registrations: LeagueRegistrationsService) {}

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
      const sent = await this.registrations.sendDueReminders();
      if (sent > 0) this.logger.log(`Sent ${sent} league payment reminder(s).`);
    } catch (err) {
      this.logger.error(`League payment reminder run failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
