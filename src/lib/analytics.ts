import { firebase } from './firebase';

const SESSION_KEY = 'nextmarga_analytics_session';

function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return 'session-unavailable';
  }
}

export async function trackEvent(
  eventName: string,
  options: {
    screen?: string;
    opportunityId?: string;
    applicationId?: string;
    metadata?: Record<string, unknown>;
  } = {}
): Promise<void> {
  try {
    const { data: { user } } = await firebase.auth.getUser();
    if (!user) return;
    const { error } = await firebase.from('analytics_events').insert({
      user_id: user.id,
      event_name: eventName,
      screen: options.screen ?? null,
      opportunity_id: options.opportunityId ?? null,
      application_id: options.applicationId ?? null,
      session_id: getSessionId(),
      metadata: options.metadata ?? {},
      created_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  } catch (error) {
    // Analytics must never block the product experience.
    console.warn('Analytics event failed:', error);
  }
}
