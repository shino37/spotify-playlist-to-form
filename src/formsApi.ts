import process from "node:process";
import { authenticate } from "@google-cloud/local-auth";
import "dotenv/config";

type formatedTrack = {
  index: number;
  name: string;
  artists: string;
  addedBy: string | undefined;
}

type FormResponse = {
  formId: string;
};

const SCOPES = [
  "https://www.googleapis.com/auth/forms.body", // フォーム作成・編集
];

function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

const votes = 10;

export async function createForms(title: string, description: string, tracks: formatedTrack[]) {
  const credentialsPath = requiredEnv("CREDENTIALS_PATH");

  // 1回目実行時：ブラウザが開いて Google ログイン→許可
  const auth = await authenticate({
    keyfilePath: credentialsPath,
    scopes: SCOPES,
  });

  try {
    const createRes = await auth.request<FormResponse>({
      url: 'https://forms.googleapis.com/v1/forms',
      method: 'POST',
      data: {
        info: {
          title: title,
        }
      }
    });

    await auth.request({
      url: `https://forms.googleapis.com/v1/forms/${createRes.data.formId}:batchUpdate`,
      method: 'POST',
      data: {
        requests: [
          {
            updateFormInfo: {
              info: {
                description: description,
              },
              updateMask: 'description',
            }
          }
        ]
      }
    });

    for (let i = 0; i < votes; i++) {
      await auth.request({
        url: `https://forms.googleapis.com/v1/forms/${createRes.data.formId}:batchUpdate`,
        method: 'POST',
        data: {
          requests: [
            {
              createItem: {
                item: {
                  title: `${i + 1}位（${votes - i}点）`,
                  questionItem: {
                    question: {
                      required: true,
                      choiceQuestion: {
                        type: "DROP_DOWN",
                        options: tracks.map(track => ({
                          value: `${track.index}. ${track.name} - ${track.artists} (added by: ${track.addedBy || "Unknown"})`
                        })),
                      }
                    }
                  }
                },
                location: {
                  index: i
                }
              }
            }
          ]
        }
      });
    }

    console.log("create forms is successful");
  } catch (error: unknown) {
    const data =
      typeof error === "object" && error !== null && "response" in error
        ? (error as { response?: { data?: unknown } }).response?.data
        : error;
    console.error(JSON.stringify(data, null, 2));
  }
}
