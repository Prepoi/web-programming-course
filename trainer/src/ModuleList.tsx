import type { AvailableSet } from "./domain";

type ModuleListProps = {
  sets: AvailableSet[];
  disabled?: boolean;
  onSelect: (setId: string) => void;
};

export default function ModuleList({ sets, disabled = false, onSelect }: ModuleListProps) {
  if (sets.length === 0) {
    return <p>Сейчас нет доступных модулей.</p>;
  }

  return (
    <section>
      <h2>Доступные модули</h2>
      <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
        {sets.map((set) => (
          <li
            key={set.id}
            style={{
              border: "1px solid #ccc",
              borderRadius: "8px",
              padding: "12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(set.id)}
            >
              {set.title}
            </button>
            <span style={{ color: "#555", whiteSpace: "nowrap" }}>
              заданий: {set.taskCount}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
