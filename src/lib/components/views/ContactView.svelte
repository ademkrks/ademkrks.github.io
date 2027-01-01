<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';
  import { ContactFormSchema } from '#lib/validation/url.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const contact = PORTFOLIO_SECTIONS.contact;

  let fullName = $state('');
  let email = $state('');
  let company = $state('');
  let subject = $state('');
  let message = $state('');
  let honeypot = $state('');
  let submitting = $state(false);
  let statusKind = $state<'idle' | 'error' | 'success'>('idle');
  let statusText = $state('');

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    statusKind = 'idle';
    statusText = '';

    const parsed = ContactFormSchema.safeParse({
      fullName,
      email,
      company,
      subject,
      message,
      honeypot
    });

    if (!parsed.success) {
      statusKind = 'error';
      statusText = dict.sections.contact.validationError;
      return;
    }

    if (!contact.formspreeEndpoint) {
      statusKind = 'error';
      statusText = dict.sections.contact.unconfiguredError;
      return;
    }

    submitting = true;
    try {
      const response = await fetch(contact.formspreeEndpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: parsed.data.fullName,
          email: parsed.data.email,
          company: parsed.data.company,
          subject: parsed.data.subject,
          message: parsed.data.message,
          _gotcha: parsed.data.honeypot
        })
      });

      if (response.status === 429) {
        statusKind = 'error';
        statusText = dict.sections.contact.rateLimitError;
        return;
      }

      if (!response.ok) {
        statusKind = 'error';
        statusText = dict.sections.contact.networkError;
        return;
      }

      statusKind = 'success';
      statusText = dict.sections.contact.successMessage;
      fullName = '';
      email = '';
      company = '';
      subject = '';
      message = '';
    } catch {
      statusKind = 'error';
      statusText = dict.sections.contact.networkError;
    } finally {
      submitting = false;
    }
  }
</script>

<article class="view-pane" aria-labelledby="contact-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.contact.paneTitle}</span>
  </header>

  <div class="pane-body">
    <h1 id="contact-heading" class="page-heading">{dict.sections.contact.heading}</h1>
    <p class="intro">{dict.sections.contact.intro}</p>

    <section class="section" aria-labelledby="channels-heading">
      <div class="section-header">
        <h2 id="channels-heading" class="section-title">{dict.sections.contact.channelsHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      <dl class="channels-dl" data-testid="contact-channels">
        <div class="channel-row">
          <dt>{dict.sections.contact.emailLabel}</dt>
          <dd>
            {#if contact.email}
              <a href={`mailto:${contact.email}`} data-testid="contact-email-link">
                {contact.email}
              </a>
            {:else}
              <span class="muted">{dict.sections.contact.notPublished}</span>
            {/if}
          </dd>
        </div>
        <div class="channel-row">
          <dt>LinkedIn</dt>
          <dd>
            {#if contact.linkedinUrl}
              <a
                href={contact.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="contact-linkedin-link"
              >
                {contact.linkedinUrl}
              </a>
            {:else}
              <span class="muted">{dict.sections.contact.notPublished}</span>
            {/if}
          </dd>
        </div>
        <div class="channel-row">
          <dt>GitHub</dt>
          <dd>
            <a
              href={contact.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="contact-github-link"
            >
              {contact.githubUrl}
            </a>
          </dd>
        </div>
        <div class="channel-row">
          <dt>{dict.sections.contact.portfolioLabel}</dt>
          <dd>
            <a
              href={contact.portfolioUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="contact-portfolio-link"
            >
              {contact.portfolioUrl}
            </a>
          </dd>
        </div>
      </dl>
    </section>

    <section class="section" aria-labelledby="form-heading">
      <div class="section-header">
        <h2 id="form-heading" class="section-title">{dict.sections.contact.formHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      {#if !contact.formspreeEndpoint}
        <div class="notice-box" data-testid="contact-unconfigured-notice">
          <p class="notice-warn">{dict.sections.contact.endpointPending}</p>
        </div>
      {/if}

      <form class="contact-form" onsubmit={handleSubmit} novalidate data-testid="contact-form">
        <div class="honeypot" aria-hidden="true">
          <label for="contact-gotcha">Leave empty</label>
          <input
            id="contact-gotcha"
            name="_gotcha"
            type="text"
            tabindex="-1"
            autocomplete="off"
            bind:value={honeypot}
          />
        </div>

        <div class="field">
          <label for="contact-fullname">{dict.sections.contact.fullName} *</label>
          <input
            id="contact-fullname"
            name="fullName"
            type="text"
            required
            bind:value={fullName}
            autocomplete="name"
            aria-invalid={statusKind === 'error' && fullName.trim().length < 2}
          />
        </div>

        <div class="field">
          <label for="contact-email">{dict.sections.contact.email} *</label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            bind:value={email}
            autocomplete="email"
            aria-invalid={statusKind === 'error' && !email.includes('@')}
          />
        </div>

        <div class="field">
          <label for="contact-company">{dict.sections.contact.companyOptional}</label>
          <input
            id="contact-company"
            name="company"
            type="text"
            bind:value={company}
            autocomplete="organization"
          />
        </div>

        <div class="field">
          <label for="contact-subject">{dict.sections.contact.subject} *</label>
          <input
            id="contact-subject"
            name="subject"
            type="text"
            required
            bind:value={subject}
            aria-invalid={statusKind === 'error' && subject.trim().length < 3}
          />
        </div>

        <div class="field">
          <label for="contact-message">{dict.sections.contact.message} *</label>
          <textarea
            id="contact-message"
            name="message"
            rows="4"
            required
            bind:value={message}
            aria-invalid={statusKind === 'error' && message.trim().length < 10}></textarea>
        </div>

        <p class="privacy-note">{dict.sections.contact.privacyNotice}</p>

        {#if statusKind !== 'idle'}
          <p
            class={['status-msg', statusKind === 'error' ? 'status-msg--err' : 'status-msg--ok']}
            role="status"
            aria-live="polite"
            data-testid="contact-status"
          >
            {statusText}
          </p>
        {/if}

        <div class="submit-row">
          <button
            type="submit"
            class="submit-btn"
            disabled={submitting || !contact.formspreeEndpoint}
            data-testid="contact-submit"
          >
            [ {submitting
              ? dict.sections.contact.submittingLabel
              : dict.sections.contact.submitLabel} ]
          </button>
          {#if contact.email}
            <a
              href={`mailto:${contact.email}`}
              class="alt-email-link"
              data-testid="contact-direct-email-btn"
            >
              [ {dict.sections.contact.directEmailFallback}: {contact.email} ]
            </a>
          {/if}
        </div>
      </form>
    </section>
  </div>
</article>

<style>
  .view-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .pane-header {
    padding: 0.55rem 1rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .pane-title {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-secondary);
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .intro {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    max-width: 66ch;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    max-width: 66ch;
  }

  .section-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .section-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
  }

  .section-rule {
    flex: 1;
    height: 1px;
    background-color: var(--border-subtle);
  }

  .channels-dl {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .channel-row {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 0.5rem;
    font-size: var(--text-sm);
  }

  dt {
    color: var(--text-muted);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }

  .notice-box {
    border: 1px dashed var(--border-primary);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem 0.9rem;
  }

  .notice-warn {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--status-warn);
    line-height: 1.55;
  }

  .alt-email-link {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0.25rem 0.6rem;
    border: 1px solid var(--border-primary);
    color: var(--accent-strong);
    font-size: var(--text-xs);
  }

  .alt-email-link:hover {
    text-decoration: none;
    background-color: var(--bg-hover);
    border-color: var(--accent);
  }

  .contact-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .honeypot {
    position: absolute;
    left: -9999px;
    width: 1px;
    height: 1px;
    overflow: hidden;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .field input,
  .field textarea {
    width: 100%;
    background-color: var(--bg-panel-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-primary);
    padding: 0.5rem 0.65rem;
    font-size: var(--text-sm);
  }

  .field input:hover,
  .field textarea:hover {
    border-color: var(--border-primary);
  }

  .privacy-note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
    line-height: 1.55;
  }

  .status-msg {
    margin: 0;
    font-size: var(--text-xs);
  }

  .status-msg--err {
    color: var(--status-err);
  }

  .status-msg--ok {
    color: var(--status-ok);
  }

  .submit-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
  }

  .submit-btn {
    background: transparent;
    border: 1px solid var(--border-primary);
    color: var(--accent-strong);
    font-size: var(--text-sm);
    padding: 0.4rem 0.85rem;
    min-height: 36px;
    cursor: pointer;
  }

  .submit-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .submit-btn:not(:disabled):hover {
    background-color: var(--bg-hover);
    border-color: var(--accent);
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .channel-row {
      grid-template-columns: 1fr;
    }
  }
</style>
