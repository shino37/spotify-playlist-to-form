import { afterAll, beforeEach, expect, jest, test } from "@jest/globals";

const originalFetch = globalThis.fetch;
const fetchMock = jest.fn<typeof fetch>();
let spotifyApi: typeof import("../src/spotifyApi.js");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function playlistItem(index: number) {
  return {
    added_by: { id: `user-${index}` },
    track: {
      artists: [{ name: `artist-${index}` }],
      name: `track-${index}`,
    },
  };
}

beforeEach(async () => {
  process.env.SPOTIFY_CLIENT_ID = "test-client-id";
  process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
  globalThis.fetch = fetchMock;
  fetchMock.mockReset();
  jest.resetModules();
  spotifyApi = await import("../src/spotifyApi.js");
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

test("nextを辿って101曲すべてを取得する", async () => {
  const firstPage = Array.from({ length: 100 }, (_, index) =>
    playlistItem(index + 1),
  );
  const secondPage = [playlistItem(101)];
  const nextUrl =
    "https://api.spotify.com/v1/playlists/test-playlist/tracks?offset=100&limit=100";

  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ access_token: "test-token", expires_in: 3600 }),
    )
    .mockResolvedValueOnce(jsonResponse({ name: "test-playlist" }))
    .mockResolvedValueOnce(jsonResponse({ items: firstPage, next: nextUrl }))
    .mockResolvedValueOnce(jsonResponse({ items: secondPage, next: null }));

  const playlist = await spotifyApi.getPlaylist("test-playlist");

  expect(playlist.name).toBe("test-playlist");
  expect(playlist.tracks.items).toHaveLength(101);
  expect(playlist.tracks.items[100]?.track.name).toBe("track-101");
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(fetchMock.mock.calls[3]?.[0]).toBe(nextUrl);
});

test("アクセストークンを再利用してユーザー情報を取得する", async () => {
  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ access_token: "test-token", expires_in: 3600 }),
    )
    .mockResolvedValueOnce(jsonResponse({ name: "test-playlist" }))
    .mockResolvedValueOnce(jsonResponse({ items: [], next: null }))
    .mockResolvedValueOnce(jsonResponse({ display_name: "Test User" }));

  await spotifyApi.getPlaylist("test-playlist");
  const user = await spotifyApi.getUser("test-user");

  expect(user).toEqual({ display_name: "Test User" });
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(fetchMock.mock.calls[3]?.[0]).toBe(
    "https://api.spotify.com/v1/users/test-user",
  );
});

test("401の場合はトークンを再取得してリクエストを再試行する", async () => {
  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ access_token: "expired-token", expires_in: 3600 }),
    )
    .mockResolvedValueOnce(jsonResponse({ error: "unauthorized" }, 401))
    .mockResolvedValueOnce(
      jsonResponse({ access_token: "refreshed-token", expires_in: 3600 }),
    )
    .mockResolvedValueOnce(jsonResponse({ name: "test-playlist" }))
    .mockResolvedValueOnce(jsonResponse({ items: [], next: null }));

  const playlist = await spotifyApi.getPlaylist("test-playlist");

  expect(playlist.name).toBe("test-playlist");
  expect(fetchMock).toHaveBeenCalledTimes(5);
  expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({
    Authorization: "Bearer expired-token",
  });
  expect(fetchMock.mock.calls[3]?.[1]?.headers).toEqual({
    Authorization: "Bearer refreshed-token",
  });
});

test("Spotify APIがエラーを返した場合はステータスと本文を通知する", async () => {
  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ access_token: "test-token", expires_in: 3600 }),
    )
    .mockResolvedValueOnce(
      new Response("server error", {
        status: 500,
        statusText: "Internal Server Error",
      }),
    );

  await expect(spotifyApi.getPlaylist("test-playlist")).rejects.toThrow(
    "500 Internal Server Error: server error",
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Spotifyの認証情報がない場合はAPIを呼び出さず失敗する", async () => {
  delete process.env.SPOTIFY_CLIENT_ID;

  await expect(spotifyApi.getUser("test-user")).rejects.toThrow(
    "Missing env: SPOTIFY_CLIENT_ID",
  );
  expect(fetchMock).not.toHaveBeenCalled();
});
