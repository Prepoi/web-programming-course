import type {
  Answer,
  AttemptResult,
  AvailableSetsResponse,
  ServerAttempt,
} from "../domain";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "");
}

function assertAttempt(data: unknown): ServerAttempt {
  if (
    !isObject(data) ||
    typeof data.id !== "string" ||
    typeof data.setId !== "string" ||
    (data.status !== "in-progress" && data.status !== "submitted") ||
    !Array.isArray(data.answers) ||
    !Array.isArray(data.tasks)
  ) {
    throw new ApiError("Сервер вернул некорректный формат попытки.", 200);
  }
  return data as ServerAttempt;
}

function assertResult(data: unknown): AttemptResult {
  if (
    !isObject(data) ||
    typeof data.attemptId !== "string" ||
    (data.status !== "graded" && data.status !== "pending-review") ||
    (data.score !== null && typeof data.score !== "number") ||
    typeof data.maxScore !== "number" ||
    !Array.isArray(data.items)
  ) {
    throw new ApiError("Сервер вернул некорректный формат результата.", 200);
  }
  return data as AttemptResult;
}

export class TrainerApi {
  private readonly baseUrl: string;
  private readonly accessCode: string;

  constructor(baseUrl: string, accessCode: string) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.accessCode = accessCode.trim();
  }

  private async request(path: string, options: RequestInit = {}): Promise<unknown> {
    const headers: Record<string, string> = {
      "X-Access-Code": this.accessCode,
      ...(options.headers as Record<string, string> | undefined),
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api${path}`, { ...options, headers });
    } catch {
      throw new ApiError(
        `Нет соединения с API (${this.baseUrl}). Проверьте адрес и доступность сервера.`,
        0
      );
    }

    if (!response.ok) {
      let message = `Ошибка сервера (HTTP ${response.status})`;
      try {
        const errBody: unknown = await response.json();
        if (
          isObject(errBody) &&
          isObject(errBody.error) &&
          typeof errBody.error.message === "string"
        ) {
          message = `${errBody.error.message} (HTTP ${response.status})`;
        }
      } catch {
        // Тело ошибки может быть не JSON — оставляем сообщение по статусу.
      }
      throw new ApiError(message, response.status);
    }

    return (await response.json()) as unknown;
  }

  async getAvailableSets(): Promise<AvailableSetsResponse> {
    const data = await this.request("/available-sets");

    if (
      !isObject(data) ||
      !Array.isArray(data.sets) ||
      !(typeof data.currentAttemptId === "string" || data.currentAttemptId === null)
    ) {
      throw new ApiError("Сервер вернул некорректный каталог модулей.", 200);
    }

    const setsAreValid = data.sets.every(
      (set) =>
        isObject(set) &&
        typeof set.id === "string" &&
        typeof set.title === "string" &&
        typeof set.taskCount === "number"
    );

    if (!setsAreValid) {
      throw new ApiError("Сервер вернул некорректный список модулей.", 200);
    }

    return data as AvailableSetsResponse;
  }

  async createAttempt(setId: string): Promise<ServerAttempt> {
    const data = await this.request("/attempts", {
      method: "POST",
      body: JSON.stringify({ setId }),
    });
    return assertAttempt(data);
  }

  async getAttempt(attemptId: string): Promise<ServerAttempt> {
    const data = await this.request(`/attempts/${encodeURIComponent(attemptId)}`);
    return assertAttempt(data);
  }

  async saveAnswer(attemptId: string, answer: Answer): Promise<ServerAttempt> {
    const data = await this.request(
      `/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(answer.taskId)}`,
      {
        method: "PUT",
        body: JSON.stringify(answer),
      }
    );
    return assertAttempt(data);
  }

  async deleteAnswer(attemptId: string, taskId: string): Promise<ServerAttempt> {
    const data = await this.request(
      `/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(taskId)}`,
      { method: "DELETE" }
    );
    return assertAttempt(data);
  }

  async submitAttempt(attemptId: string): Promise<AttemptResult> {
    const data = await this.request(
      `/attempts/${encodeURIComponent(attemptId)}/submit`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    );
    return assertResult(data);
  }

  async getResult(attemptId: string): Promise<AttemptResult> {
    const data = await this.request(
      `/attempts/${encodeURIComponent(attemptId)}/result`
    );
    return assertResult(data);
  }
}

export function createTrainerApi(baseUrl: string, accessCode: string): TrainerApi {
  return new TrainerApi(baseUrl, accessCode);
}
