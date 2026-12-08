import { describe, expect, it, vi } from 'vitest';

vi.mock('../config', () => ({ GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret' }));

const { buildAuthUrl, grantsWorkspaceService, WORKSPACE_SCOPES } = await import('./googleOAuth');

const params = (extra?: { extraScopes?: string[] }) =>
  new URL(buildAuthUrl({ redirectUri: 'http://127.0.0.1:1234', codeChallenge: 'c', state: 's', ...extra }))
    .searchParams;

describe('buildAuthUrl', () => {
  // Signing back in must bring back Gmail, Calendar and Drive without reconnecting them.
  it('asks for previously granted permissions on a plain sign-in', () => {
    const query = params();
    expect(query.get('include_granted_scopes')).toBe('true');
    expect(query.get('scope')).not.toContain(WORKSPACE_SCOPES.gmail);
  });

  it('keeps earlier permissions when connecting Google Workspace', () => {
    const query = params({ extraScopes: Object.values(WORKSPACE_SCOPES) });
    expect(query.get('include_granted_scopes')).toBe('true');
    expect(query.get('scope')).toContain(WORKSPACE_SCOPES.gmail);
  });
});

describe('grantsWorkspaceService', () => {
  it('accepts the current calendar.events scope', () => {
    expect(grantsWorkspaceService([WORKSPACE_SCOPES.calendar], 'calendar')).toBe(true);
  });

  // Accounts connected before the switch to calendar.events must not show as disconnected.
  it('accepts the full calendar scope older versions asked for', () => {
    expect(grantsWorkspaceService(['https://www.googleapis.com/auth/calendar'], 'calendar')).toBe(true);
  });

  it("doesn't let one service's scope stand in for another's", () => {
    expect(grantsWorkspaceService(['https://www.googleapis.com/auth/calendar'], 'drive')).toBe(false);
    expect(grantsWorkspaceService([], 'calendar')).toBe(false);
  });
});
