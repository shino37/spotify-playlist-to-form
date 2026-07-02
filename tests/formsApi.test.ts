import { authenticate } from "@google-cloud/local-auth";
import { beforeEach, expect, jest, test } from "@jest/globals";
import { createForms } from "../src/formsApi.js";

jest.mock("@google-cloud/local-auth");

const authenticateMock = jest.mocked(authenticate);
const requestMock = jest.fn<(config: unknown) => Promise<{ data: unknown }>>();

beforeEach(() => {
  process.env.CREDENTIALS_PATH = "test-credentials.json";
  authenticateMock.mockReset();
  requestMock.mockReset();
  authenticateMock.mockResolvedValue({ request: requestMock } as never);
});

test("フォームを作成して10個の投票項目を追加する", async () => {
  requestMock
    .mockResolvedValueOnce({ data: { formId: "form-123" } })
    .mockResolvedValue({ data: {} });
  const consoleSpy = jest.spyOn(console, "log").mockImplementation(() => {});

  await createForms("Test Award", "Test Description", [
    {
      addedBy: "Test User",
      artists: "Test Artist",
      index: 1,
      name: "Test Track",
    },
  ]);

  expect(authenticateMock).toHaveBeenCalledWith({
    keyfilePath: "test-credentials.json",
    scopes: ["https://www.googleapis.com/auth/forms.body"],
  });
  expect(requestMock).toHaveBeenCalledTimes(12);
  expect(requestMock).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      data: { info: { title: "Test Award" } },
      method: "POST",
      url: "https://forms.googleapis.com/v1/forms",
    }),
  );
  expect(requestMock).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({
      data: {
        requests: [
          expect.objectContaining({
            createItem: expect.objectContaining({
              item: expect.objectContaining({
                questionItem: {
                  question: expect.objectContaining({
                    choiceQuestion: expect.objectContaining({
                      options: [
                        {
                          value:
                            "1. Test Track - Test Artist (added by: Test User)",
                        },
                      ],
                    }),
                  }),
                },
              }),
            }),
          }),
        ],
      },
      url: "https://forms.googleapis.com/v1/forms/form-123:batchUpdate",
    }),
  );
  consoleSpy.mockRestore();
});

test("認証情報のパスがない場合は認証を開始しない", async () => {
  delete process.env.CREDENTIALS_PATH;

  await expect(createForms("title", "description", [])).rejects.toThrow(
    "Missing env: CREDENTIALS_PATH",
  );
  expect(authenticateMock).not.toHaveBeenCalled();
});

test("Google Forms APIのエラー内容を出力する", async () => {
  requestMock.mockRejectedValueOnce({
    response: { data: { message: "form creation failed" } },
  });
  const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

  await createForms("title", "description", []);

  expect(consoleSpy).toHaveBeenCalledWith(
    JSON.stringify({ message: "form creation failed" }, null, 2),
  );
  consoleSpy.mockRestore();
});
