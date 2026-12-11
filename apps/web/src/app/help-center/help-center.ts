import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../core/i18n/i18n.service';
import { TranslatePipe } from '../core/i18n/t.pipe';
import { AiHelpService, HelpArticle } from '../core/services/ai-help.service';
import { AlertComponent } from '../shared/ui/alert';
import { filterHelpArticles, groupHelpArticles, HELP_CATEGORY_ORDER } from './help-center-utils';

/** A browsable Help page: categories, search, and every article in the chosen language. */
@Component({
  selector: 'app-help-center',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, AlertComponent],
  templateUrl: './help-center.html',
})
export class HelpCenterComponent {
  private readonly api = inject(AiHelpService);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  readonly articles = signal<HelpArticle[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly query = signal('');
  /** Slug of the article to open and scroll to, from `?article=`. */
  readonly openSlug = signal<string | null>(this.route.snapshot.queryParamMap.get('article'));

  readonly groups = computed(() =>
    groupHelpArticles(filterHelpArticles(this.articles(), this.query())),
  );
  readonly hasResults = computed(() => this.groups().length > 0);
  readonly categories = HELP_CATEGORY_ORDER;

  constructor() {
    // Reload whenever the language changes, so the page follows the language toggle.
    effect(() => {
      const lang = this.i18n.lang();
      this.loading.set(true);
      this.failed.set(false);
      this.api.listHelpArticles(lang).subscribe({
        next: (list) => {
          this.articles.set(list);
          this.loading.set(false);
          this.scrollToOpenArticle();
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
    });
  }

  onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  isOpen(article: HelpArticle): boolean {
    // While searching, open everything that matched so the answer is visible.
    return this.openSlug() === article.slug || this.query().trim().length > 0;
  }

  /** Splits an article into paragraphs on blank lines. */
  paragraphs(article: HelpArticle): string[] {
    return article.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  private scrollToOpenArticle(): void {
    const slug = this.openSlug();
    if (!slug) return;
    setTimeout(() => document.getElementById(`help-${slug}`)?.scrollIntoView({ block: 'start' }));
  }
}
