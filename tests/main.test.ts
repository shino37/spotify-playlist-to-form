import { beforeEach, expect, jest, test } from "@jest/globals";
import { createForms } from "../src/formsApi.js";
import { formatTracks, getUserIds, main } from "../src/main.js";
import { getPlaylist, getUser } from "../src/spotifyApi.js";

jest.mock("../src/formsApi.js", () => ({
  createForms: jest.fn(),
}));
jest.mock("../src/spotifyApi.js", () => ({
  getPlaylist: jest.fn(),
  getUser: jest.fn(),
}));

const createFormsMock = jest.mocked(createForms);
const getPlaylistMock = jest.mocked(getPlaylist);
const getUserMock = jest.mocked(getUser);

const items = [
  {
    added_by: { id: "user-1" },
    track: {
      artists: [{ name: "Artist One" }],
      name: "Track One",
    },
  },
  {
    added_by: { id: "user-1" },
    track: {
      artists: [{ name: "Artist Two" }, { name: "Guest Artist" }],
      name: "Track Two",
    },
  },
  {
    added_by: { id: "user-2" },
    track: {
      artists: [],
      name: "Track Three",
    },
  },
];

beforeEach(() => {
  process.env.PLAYLIST_ID = "test-playlist";
  createFormsMock.mockReset();
  getPlaylistMock.mockReset();
  getUserMock.mockReset();
  createFormsMock.mockResolvedValue();
});

test("ユーザーIDの重複を除外し、楽曲をフォーム用に整形する", () => {
  expect(getUserIds(items)).toEqual(["user-1", "user-2"]);
  expect(
    formatTracks(items, {
      "user-1": "User One",
      "user-2": "User Two",
    }),
  ).toEqual([
    {
      addedBy: "User One",
      artists: "Artist One",
      index: 1,
      name: "Track One",
    },
    {
      addedBy: "User One",
      artists: "Artist Two et al.",
      index: 2,
      name: "Track Two",
    },
    {
      addedBy: "User Two",
      artists: "Unknown Artist",
      index: 3,
      name: "Track Three",
    },
  ]);
});

test("プレイリストとユーザーを取得してフォームを作成する", async () => {
  getPlaylistMock.mockResolvedValue({
    name: "Test Playlist",
    tracks: { items },
  });
  getUserMock.mockImplementation(async (userId) => ({
    display_name: userId === "user-1" ? "User One" : "User Two",
  }));

  await main();

  expect(getPlaylistMock).toHaveBeenCalledWith("test-playlist");
  expect(getUserMock).toHaveBeenCalledTimes(2);
  expect(getUserMock).toHaveBeenNthCalledWith(1, "user-1");
  expect(getUserMock).toHaveBeenNthCalledWith(2, "user-2");
  expect(createFormsMock).toHaveBeenCalledWith(
    "Test Playlistアワード",
    expect.stringContaining("レギュレーション"),
    expect.arrayContaining([
      expect.objectContaining({
        addedBy: "User One",
        name: "Track One",
      }),
    ]),
  );
});

test("プレイリストIDがない場合はSpotify APIを呼び出さない", async () => {
  delete process.env.PLAYLIST_ID;

  await expect(main()).rejects.toThrow("Missing env: PLAYLIST_ID");
  expect(getPlaylistMock).not.toHaveBeenCalled();
});
