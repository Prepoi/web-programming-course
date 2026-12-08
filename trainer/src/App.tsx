import { useState } from "react";
import type {
  Answer,
  AttemptResult,
  AvailableSet,
  RequestState,
  ServerAttempt,
  TrainingSet,
} from "./domain";
import { getProgress } from "./domain";
import { getUnansweredTasks } from "./attempt";
import { createTrainerApi, type TrainerApi } from "./api/trainerApi";
import ConnectionScreen from "./ConnectionScreen";
import ModuleList from "./ModuleList";
import TaskList from "./TaskList";
import TaskCard from "./TaskCard";
import TaskReview from "./TaskReview";

type View = "connect" | "modules" | "attempt" | "result" | "resume-error";

type Connection = {
  baseUrl: string;
  accessCode: string;
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function toTrainingSet(
  attempt: ServerAttempt,
  module: AvailableSet | null
): TrainingSet {
  return {
    id: attempt.setId,
    title: module?.title ?? attempt.setId,
    tasks: attempt.tasks,
  };
}

export default function App() {
  const [view, setView] = useState<View>("connect");

  const [api, setApi] = useState<TrainerApi | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [availableSets, setAvailableSets] = useState<AvailableSet[]>([]);
  const [activeModule, setActiveModule] = useState<AvailableSet | null>(null);
  const [resumeAttemptId, setResumeAttemptId] = useState<string | null>(null);

  const [attempt, setAttempt] = useState<ServerAttempt | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [showReview, setShowReview] = useState(false);

  const [connectState, setConnectState] = useState<RequestState>({ status: "idle" });
  const [actionState, setActionState] = useState<RequestState>({ status: "idle" });

  async function loadAttempt(
    client: TrainerApi,
    attemptId: string,
    sets: AvailableSet[]
  ) {
    setConnectState({ status: "loading" });

    try {
      const loaded = await client.getAttempt(attemptId);

      if (loaded.tasks.length === 0) {
        throw new Error("Сервер не вернул задания попытки.");
      }

      const moduleSummary =
        sets.find((set) => set.id === loaded.setId) ?? {
          id: loaded.setId,
          title: loaded.setId,
          taskCount: loaded.tasks.length,
        };

      setActiveModule(moduleSummary);
      setAttempt(loaded);
      setSelectedTaskId(loaded.tasks[0]?.id ?? "");
      setShowReview(false);

      if (loaded.status === "submitted") {
        const loadedResult = await client.getResult(attemptId);
        setResult(loadedResult);
        setView("result");
      } else {
        setResult(null);
        setView("attempt");
      }

      setConnectState({ status: "success" });
    } catch (error) {
      setConnectState({
        status: "error",
        message: getErrorMessage(error, "Не удалось восстановить текущую попытку."),
      });
      setView("resume-error");
    }
  }

  async function handleConnect(baseUrl: string, accessCode: string) {
    const normalizedUrl = normalizeBaseUrl(baseUrl);
    const normalizedCode = accessCode.trim();

    if (!normalizedUrl) {
      setConnectState({ status: "error", message: "Укажите адрес API." });
      return;
    }

    if (!normalizedCode) {
      setConnectState({ status: "error", message: "Укажите код доступа." });
      return;
    }

    setConnectState({ status: "loading" });
    setActionState({ status: "idle" });

    const client = createTrainerApi(normalizedUrl, normalizedCode);

    try {
      const catalog = await client.getAvailableSets();

      setApi(client);
      setConnection({ baseUrl: normalizedUrl, accessCode: normalizedCode });
      setAvailableSets(catalog.sets);
      setActiveModule(null);
      setAttempt(null);
      setResult(null);
      setSelectedTaskId("");
      setShowReview(false);

      if (catalog.currentAttemptId) {
        setResumeAttemptId(catalog.currentAttemptId);
        await loadAttempt(client, catalog.currentAttemptId, catalog.sets);
      } else {
        setResumeAttemptId(null);
        setView("modules");
        setConnectState({ status: "success" });
      }
    } catch (error) {
      setConnectState({
        status: "error",
        message: getErrorMessage(error, "Не удалось подключиться к API."),
      });
      setView("connect");
    }
  }

  async function handleRetryResume() {
    if (!api || !resumeAttemptId) return;
    await loadAttempt(api, resumeAttemptId, availableSets);
  }

  function handleChangeServer() {
    setView("connect");
    setApi(null);
    setConnection(null);
    setAvailableSets([]);
    setActiveModule(null);
    setResumeAttemptId(null);
    setAttempt(null);
    setResult(null);
    setSelectedTaskId("");
    setShowReview(false);
    setConnectState({ status: "idle" });
    setActionState({ status: "idle" });
  }

  async function handleStartModule(setId: string) {
    if (!api) return;

    const moduleSummary = availableSets.find((set) => set.id === setId);
    if (!moduleSummary) {
      setActionState({
        status: "error",
        message: "Выбранный модуль отсутствует в каталоге.",
      });
      return;
    }

    setActionState({ status: "loading" });

    try {
      const created = await api.createAttempt(setId);

      if (created.tasks.length === 0) {
        throw new Error("Сервер не вернул задания модуля.");
      }

      setActiveModule(moduleSummary);
      setAttempt(created);
      setResult(null);
      setSelectedTaskId(created.tasks[0]?.id ?? "");
      setShowReview(false);
      setView("attempt");
      setActionState({ status: "success" });
    } catch (error) {
      setActionState({
        status: "error",
        message: getErrorMessage(error, "Не удалось начать попытку."),
      });
    }
  }

  async function handleSaveAnswer(answer: Answer) {
    if (!api || !attempt) return;

    setActionState({ status: "loading" });

    try {
      const updated = await api.saveAnswer(attempt.id, answer);
      setAttempt(updated);
      setActionState({ status: "success" });
    } catch (error) {
      setActionState({
        status: "error",
        message: getErrorMessage(error, "Ошибка при сохранении ответа."),
      });
    }
  }

  async function handleClearAnswer(taskId: string) {
    if (!api || !attempt) return;

    setActionState({ status: "loading" });

    try {
      const updated = await api.deleteAnswer(attempt.id, taskId);
      setAttempt(updated);
      setActionState({ status: "success" });
    } catch (error) {
      setActionState({
        status: "error",
        message: getErrorMessage(error, "Ошибка при очистке ответа."),
      });
    }
  }

  async function handleFinish() {
    if (!api || !attempt) return;

    const activeSet = toTrainingSet(attempt, activeModule);
    const unanswered = getUnansweredTasks(activeSet, attempt.answers);

    if (unanswered.length > 0) {
      const ids = unanswered.map((task) => task.id).join(", ");
      if (!window.confirm(`Вы не ответили на задания: ${ids}. Завершить попытку?`)) {
        return;
      }
    }

    setActionState({ status: "loading" });

    try {
      const attemptResult = await api.submitAttempt(attempt.id);
      setAttempt({ ...attempt, status: "submitted" });
      setResult(attemptResult);
      setShowReview(false);
      setView("result");
      setActionState({ status: "success" });
    } catch (error) {
      setActionState({
        status: "error",
        message: getErrorMessage(error, "Ошибка при завершении попытки."),
      });
    }
  }

  const isLoading = actionState.status === "loading";
  const activeSet = attempt ? toTrainingSet(attempt, activeModule) : null;

  const errorBanner = actionState.status === "error" && (
    <div
      role="alert"
      style={{
        background: "#fee2e2",
        color: "#b91c1c",
        padding: "10px 12px",
        borderRadius: "6px",
        margin: "12px 0",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "12px",
      }}
    >
      <span>{actionState.message} Повторите действие.</span>
      <button type="button" onClick={() => setActionState({ status: "idle" })}>
        Скрыть
      </button>
    </div>
  );

  if (view === "connect") {
    return <ConnectionScreen state={connectState} onConnect={handleConnect} />;
  }

  if (view === "resume-error") {
    return (
      <div>
        <h1>Не удалось восстановить попытку</h1>
        <p role="alert">
          {connectState.status === "error"
            ? connectState.message
            : "Сервер не вернул подтверждённое состояние попытки."}
        </p>
        <p>
          Новая попытка не создаётся автоматически, чтобы не выдать её за продолжение
          прежней.
        </p>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            onClick={() => void handleRetryResume()}
            disabled={connectState.status === "loading"}
          >
            Повторить
          </button>
          <button
            type="button"
            onClick={handleChangeServer}
            disabled={connectState.status === "loading"}
          >
            Сменить сервер
          </button>
        </div>
      </div>
    );
  }

  if (view === "modules") {
    return (
      <div>
        <h1>Выбор учебного модуля</h1>
        <p>
          <small>API: {connection?.baseUrl}</small>
        </p>
        {errorBanner}
        <ModuleList
          sets={availableSets}
          disabled={isLoading}
          onSelect={(setId) => void handleStartModule(setId)}
        />
        <button
          type="button"
          onClick={handleChangeServer}
          disabled={isLoading}
          style={{ marginTop: "20px" }}
        >
          Сменить сервер
        </button>
      </div>
    );
  }

  if (view === "result") {
    if (!attempt || !activeSet || !result) {
      return (
        <div>
          <h1>Результат недоступен</h1>
          <p>Не удалось получить подтверждённый результат попытки.</p>
          <button type="button" onClick={handleChangeServer}>
            Сменить сервер
          </button>
        </div>
      );
    }

    return (
      <div>
        <h1>{activeSet.title} — Результаты</h1>
        <p>
          <small>ID попытки: {attempt.id}</small>
        </p>
        {errorBanner}
        <TaskReview
          set={activeSet}
          answers={attempt.answers}
          isSubmitted={true}
          result={result}
          actionState={actionState}
        />
        <button
          type="button"
          onClick={handleChangeServer}
          style={{ marginTop: "20px" }}
        >
          Сменить сервер
        </button>
      </div>
    );
  }

  if (!attempt || !activeSet) {
    return (
      <div>
        <h1>Попытка не загружена</h1>
        <p>Вернитесь к подключению и повторите попытку.</p>
        <button type="button" onClick={handleChangeServer}>
          Сменить сервер
        </button>
      </div>
    );
  }

  const progress = getProgress(activeSet, attempt.answers);
  const unansweredTasks = getUnansweredTasks(activeSet, attempt.answers);

  if (showReview) {
    return (
      <div>
        <h1>{activeSet.title} — Обзор до завершения</h1>
        <p>
          <small>ID попытки: {attempt.id}</small>
        </p>
        {errorBanner}

        <TaskReview
          set={activeSet}
          answers={attempt.answers}
          isSubmitted={false}
          result={null}
          actionState={actionState}
          onClear={(taskId) => void handleClearAnswer(taskId)}
          onSelectTask={(taskId) => {
            setActionState({ status: "idle" });
            setSelectedTaskId(taskId);
            setShowReview(false);
          }}
        />

        <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
          <button
            type="button"
            onClick={() => setShowReview(false)}
            disabled={isLoading}
          >
            Вернуться к заданиям
          </button>
          <button
            type="button"
            onClick={() => void handleFinish()}
            disabled={isLoading}
            style={{ background: "#244a7c", color: "white", borderColor: "#244a7c" }}
          >
            {isLoading ? "Отправка..." : "Завершить попытку"}
          </button>
        </div>

        <button
          type="button"
          onClick={handleChangeServer}
          disabled={isLoading}
          style={{ marginTop: "12px" }}
        >
          Сменить сервер
        </button>
      </div>
    );
  }

  const currentIndex = activeSet.tasks.findIndex((task) => task.id === selectedTaskId);
  const safeIndex = currentIndex !== -1 ? currentIndex : 0;
  const currentTask = activeSet.tasks[safeIndex];

  if (!currentTask) {
    return (
      <div>
        <h1>В модуле нет заданий</h1>
        <p>Сервер вернул пустой список заданий.</p>
        <button type="button" onClick={handleChangeServer}>
          Сменить сервер
        </button>
      </div>
    );
  }

  const currentAnswer = attempt.answers.find(
    (answer) => answer.taskId === currentTask.id
  );

  return (
    <div>
      <h1>{activeSet.title}</h1>
      <p>
        <small>
          ID попытки: {attempt.id} · API: {connection?.baseUrl}
        </small>
      </p>

      {errorBanner}

      <p>
        Подтверждено сервером: {progress.filled} из {progress.total}
        {unansweredTasks.length > 0
          ? ` (пропущено: ${unansweredTasks.map((task) => task.id).join(", ")})`
          : " (все задания сохранены)"}
      </p>

      <div
        style={{
          display: "flex",
          gap: "24px",
          alignItems: "flex-start",
        }}
      >
        <TaskList
          tasks={activeSet.tasks}
          answers={attempt.answers}
          selectedId={currentTask.id}
          disabled={isLoading}
          onSelect={(taskId) => {
            setActionState({ status: "idle" });
            setSelectedTaskId(taskId);
          }}
        />

        <div style={{ flex: 2 }}>
          <TaskCard
            task={currentTask}
            confirmedAnswer={currentAnswer}
            isSubmitted={false}
            actionState={actionState}
            onSaveAnswer={(answer) => void handleSaveAnswer(answer)}
            onClearAnswer={(taskId) => void handleClearAnswer(taskId)}
          />

          <div style={{ display: "flex", gap: "10px", marginTop: "20px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                setActionState({ status: "idle" });
                setSelectedTaskId(activeSet.tasks[Math.max(0, safeIndex - 1)].id);
              }}
              disabled={safeIndex === 0 || isLoading}
            >
              Назад
            </button>

            <button
              type="button"
              onClick={() => {
                setActionState({ status: "idle" });
                setSelectedTaskId(
                  activeSet.tasks[Math.min(activeSet.tasks.length - 1, safeIndex + 1)].id
                );
              }}
              disabled={safeIndex === activeSet.tasks.length - 1 || isLoading}
            >
              Далее
            </button>

            <button
              type="button"
              onClick={() => {
                setActionState({ status: "idle" });
                setShowReview(true);
              }}
              disabled={isLoading}
            >
              Обзор ответов
            </button>

            <button
              type="button"
              onClick={() => void handleFinish()}
              disabled={isLoading}
              style={{ background: "#244a7c", color: "white", borderColor: "#244a7c" }}
            >
              {isLoading ? "Отправка..." : "Завершить попытку"}
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleChangeServer}
        disabled={isLoading}
        style={{ marginTop: "20px" }}
      >
        Сменить сервер
      </button>
    </div>
  );
}
