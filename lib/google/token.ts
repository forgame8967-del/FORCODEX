import { env, getGoogleRedirectUri } from "@/lib/env";

export type GoogleTokenPayload = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
};

export type GoogleCalendarListItem = {
  id: string;
  summary?: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole?: string;
};

export type GoogleCalendarEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  recurringEventId?: string;
  originalStartTime?: {
    date?: string;
    dateTime?: string;
  };
  start?: {
    date?: string;
    dateTime?: string;
  };
  end?: {
    date?: string;
    dateTime?: string;
  };
 };

async function parseGoogleResponse<T>(response: Response, message: string): Promise<T> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${message}: ${text}`);
  }

  return (await response.json()) as T;
}

export async function exchangeGoogleCode(code: string) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new Error("Missing Google OAuth environment variables");
  }

  const redirectUri = getGoogleRedirectUri();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });

  return parseGoogleResponse<GoogleTokenPayload>(response, "Google token exchange failed");
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new Error("Missing Google OAuth environment variables");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    }),
    cache: "no-store"
  });

  return parseGoogleResponse<GoogleTokenPayload>(response, "Google token refresh failed");
}

export async function fetchGoogleCalendarList(accessToken: string) {
  const response = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    cache: "no-store"
  });

  const payload = await parseGoogleResponse<{ items?: GoogleCalendarListItem[] }>(
    response,
    "Google calendar fetch failed"
  );

  return payload.items ?? [];
}

export async function fetchGoogleCalendarEvents(params: {
  accessToken: string;
  calendarId: string;
  timeMin: string;
  timeMax: string;
}) {
  const items: GoogleCalendarEvent[] = [];
  let pageToken = "";

  do {
    const url = new URL(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events`
    );
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("showDeleted", "false");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("timeMin", params.timeMin);
    url.searchParams.set("timeMax", params.timeMax);
    url.searchParams.set("maxResults", "250");
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${params.accessToken}`
      },
      cache: "no-store"
    });

    const payload = await parseGoogleResponse<{
      items?: GoogleCalendarEvent[];
      nextPageToken?: string;
    }>(response, "Google calendar event fetch failed");

    items.push(...(payload.items ?? []));
    pageToken = payload.nextPageToken ?? "";
  } while (pageToken);

  return items;
}

export async function fetchGoogleUserInfo(accessToken: string) {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    cache: "no-store"
  });

  return parseGoogleResponse<{
    email?: string;
    name?: string;
    sub?: string;
  }>(response, "Google user info fetch failed");
}
