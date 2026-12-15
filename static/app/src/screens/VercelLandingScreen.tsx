import React from 'react';
import { ArrowRight, ExternalLink, PlayCircle, ShieldCheck } from 'lucide-react';
import { STRINGS } from '../i18n/en';
import { UnderstudyBrandMark } from '../components/BackstagePrimitives';

const FORGE_INSTALL_URL =
  'https://developer.atlassian.com/console/install/bdc8d76e-4bdc-405a-a726-aa869f4352db';
const REPO_URL =
  'https://github.com/Krishna757-Cyber/UNDERSTUDY-The-Enterprise-Change-Rehearsal-Engine';

export const VercelLandingScreen: React.FC<{ onEnterSandbox: () => void }> = ({
  onEnterSandbox,
}) => {
  return (
    <div
      style={{
        minBlockSize: '100dvh',
        backgroundColor: '#05070C',
        color: '#F3F7FC',
        padding: 'clamp(20px, 4vw, 48px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          maxInlineSize: '920px',
          inlineSize: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <UnderstudyBrandMark />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '28px', lineHeight: 1 }}>
              {STRINGS.appName}
            </div>
            <div className="cue-label" style={{ color: '#A5B4FC' }}>
              The Enterprise Change Rehearsal Engine · Atlassian Forge
            </div>
          </div>
        </div>

        <div className="surface-card" style={{ padding: 'clamp(20px, 3.5vw, 36px)' }}>
          <div className="cue-label" style={{ color: 'var(--accent-cyan)' }}>
            HOSTED PREVIEW & INSTALL HUB
          </div>
          <h1
            className="display-l"
            style={{ margin: '10px 0 12px', fontSize: 'clamp(30px, 4.4vw, 56px)' }}
          >
            Don&apos;t just ship change. <em className="story-cue-em">Rehearse it.</em>
          </h1>
          <p className="measure-readable" style={{ margin: '0 0 20px', color: 'var(--text-300)' }}>
            {STRINGS.positioning} Understudy runs executable readiness rehearsals across Jira,
            Confluence, JSM, Teamwork Graph, and Rovo before releases or decisions go live.
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-aurora-pill" onClick={onEnterSandbox}>
              Try the Interactive Sandbox <ArrowRight size={15} aria-hidden="true" />
            </button>
            <a href="/trailer" className="btn btn-primary" style={{ textDecoration: 'none' }}>
              <PlayCircle size={15} aria-hidden="true" /> Watch 20s Trailer
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="btn"
              style={{ textDecoration: 'none' }}
            >
              GitHub Repository <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="surface-card" style={{ padding: '24px' }}>
          <div className="cue-label" style={{ color: '#48D9A0' }}>
            <ShieldCheck
              size={13}
              aria-hidden="true"
              style={{ verticalAlign: 'middle', marginInlineEnd: '6px' }}
            />
            Install the Real Atlassian Forge App (For Judges & Teams)
          </div>
          <p style={{ margin: '8px 0 12px', fontSize: '14px', color: 'var(--text-300)' }}>
            This hosted site runs a simulated preview sandbox. To run Understudy against live Jira,
            Confluence, Rovo, and Teamwork Graph, install the Forge app onto a Jira Cloud site:
          </p>
          <ol
            style={{
              margin: '0 0 14px',
              paddingInlineStart: '20px',
              fontSize: '13.5px',
              color: 'var(--text-300)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <li>
              Open the Atlassian Developer Console app distribution page or use your site&apos;s
              Forge installation link.
            </li>
            <li>
              Approve requested least-privilege scopes on Jira Cloud (and Confluence if enabled).
            </li>
            <li>
              Open <strong>Jira → Apps → Understudy</strong> and click{' '}
              <strong>Load Demo Workspace</strong>.
            </li>
          </ol>
          <a
            href={FORGE_INSTALL_URL}
            target="_blank"
            rel="noreferrer"
            className="btn"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            Open Forge App Console <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
};
