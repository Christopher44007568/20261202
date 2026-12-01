import type { FieldDiff } from "../engine/types.ts";

export function DiffTable({ diffs }: { diffs: FieldDiff[] }) {
  if (diffs.length === 0) return null;
  return (
    <table className="diff-table">
      <thead>
        <tr>
          <th style={{ width: 72 }}>字段</th>
          <th>来源路线</th>
          <th>目标路线</th>
        </tr>
      </thead>
      <tbody>
        {diffs.map((diff) => (
          <tr key={diff.field}>
            <td>{diff.label}</td>
            <td>{diff.from}</td>
            <td>{diff.to}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
