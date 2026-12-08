import { useState, type FormEvent } from "react";
import type { RequestState } from "./domain";

type ConnectionScreenProps = {
  state: RequestState;
  onConnect: (baseUrl: string, accessCode: string) => void;
};

const DEFAULT_API_URL = "http://localhost:3001";

export default function ConnectionScreen({
  state,
  onConnect,
}: ConnectionScreenProps) {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_API_URL);
  const [accessCode, setAccessCode] = useState("");

  const isLoading = state.status === "loading";
  const canSubmit =
    baseUrl.trim().length > 0 && accessCode.trim().length > 0 && !isLoading;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    onConnect(baseUrl, accessCode);
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ maxWidth: "560px", display: "flex", flexDirection: "column", gap: "14px" }}
    >
      <h1>Подключение к учебному API</h1>

      <label htmlFor="api-url" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        Адрес API
        <input
          id="api-url"
          type="url"
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          disabled={isLoading}
          required
          autoComplete="off"
          style={{ padding: "8px" }}
        />
      </label>

      <label htmlFor="access-code" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        Код доступа
        <input
          id="access-code"
          type="text"
          value={accessCode}
          onChange={(event) => setAccessCode(event.target.value)}
          disabled={isLoading}
          placeholder="DEMO-A6"
          required
          autoComplete="off"
          style={{ padding: "8px" }}
        />
      </label>

      {state.status === "error" && (
        <p
          role="alert"
          style={{
            background: "#fee2e2",
            color: "#b91c1c",
            padding: "10px 12px",
            borderRadius: "6px",
            margin: 0,
          }}
        >
          {state.message}
        </p>
      )}

      <button type="submit" disabled={!canSubmit} style={{ alignSelf: "flex-start" }}>
        {isLoading ? "Подключение..." : "Подключиться"}
      </button>

      <small style={{ color: "#555" }}>
        Для учебного сервера используйте адрес http://localhost:3001 и код DEMO-A6.
      </small>
    </form>
  );
}
