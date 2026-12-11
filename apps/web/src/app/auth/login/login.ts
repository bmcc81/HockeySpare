import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { safeReturnUrl } from '../return-url';
import { AuthApi } from '../auth.api';
import { AuthStateService } from '../auth-state.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AlertComponent } from '../../shared/ui/alert';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AlertComponent, CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private api = inject(AuthApi);
  private authState = inject(AuthStateService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private i18n = inject(I18nService);

  loading = false;
  error = '';

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.error = '';

    const { email, password } = this.form.getRawValue();

    this.api.login({
      email: email.trim().toLowerCase(),
      password,
    }).subscribe({
      next: (res) => {
        this.authState.setSession(res);
        this.router.navigateByUrl(
          safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), '/requests'),
        );
      },
      error: (err) => {
        this.error =
          err?.error?.message ||
          this.i18n.t('Login failed. Please check your email and password.');
        this.loading = false;
      },
      complete: () => {
        this.loading = false;
      },
    });
  }
}