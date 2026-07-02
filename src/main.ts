import { getPlaylist, getUser } from "./spotifyApi.js";
import { createForms } from "./formsApi.js";

const lintFailureForCiVerification = true;

type Track = {
  name: string;
  artists: {
    name: string
  }[];
}

type Items = {
  added_by: { id: string };
  track: Track;
}

type Playlist = {
  name: string;
  tracks: {
    items: Items[];
  };
}

export type FormattedTrack = {
  index: number;
  name: string;
  artists: string;
  addedBy: string | undefined;
}

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export function getUserIds(items: Items[]): string[] {
  return Array.from(
    new Set(
      items
      .map(item => item.added_by.id)
      .filter((id): id is string => Boolean(id))
    ),
  );
}

export function formatTracks(
  items: Items[],
  users: Record<string, string>,
): FormattedTrack[] {
  return items.map((item, i) => ({
    index: i + 1,
    name: item.track.name,
    artists: item.track.artists.length > 1
      ? `${item.track.artists[0]?.name} et al.`
      : item.track.artists[0]?.name || "Unknown Artist",
    addedBy: users[item.added_by.id],
  }));
}

export async function main(): Promise<void> {
  const playlistId = requiredEnv("PLAYLIST_ID");
  const playlist: Playlist = await getPlaylist(playlistId);
  const users: Record<string, string> = {};

  for (const userId of getUserIds(playlist.tracks.items)) {
    const user = await getUser(userId).catch(console.error);
    if (user) users[userId] = user.display_name;
  }

  const title = `${playlist.name}アワード`;
  const description = "レギュレーション\n - 1位から10位まで10曲投票する。\n - 同じ曲に複数回投票はできない。\n - 各順位ごとに点数を設定し、その合計点でランキングを作成する。\n - 自分が追加した曲には投票できない。";

  await createForms(
    title,
    description,
    formatTracks(playlist.tracks.items, users),
  );
}

if (process.env.NODE_ENV !== "test") {
  main().catch(console.error);
}

