export default function PeopleTable({ rows }) {
  if (!rows.length) {
    return <p className="px-5 py-6 text-[12.5px] text-muted-foreground">Nobody matches that search.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left">
        <thead>
          <tr className="border-b border-border/60">
            {["Name", "Role", "Primary email", "In meetings"].map((label) => (
              <th
                key={label}
                className="px-5 py-2.5 font-mono text-[9.5px] font-normal uppercase tracking-[0.16em] text-muted-foreground"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((row) => (
            <tr key={row.id} className="align-top">
              <td className="px-5 py-3">
                <p className="text-[12.5px] font-medium text-foreground">{row.name}</p>
                <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  {row.ext ? `ext ${row.ext}` : row.phone || "no direct line"}
                </p>
              </td>
              <td className="px-5 py-3 text-[12px] text-foreground/85">{row.role || "—"}</td>
              <td className="px-5 py-3">
                {row.email ? (
                  <a href={`mailto:${row.email}`} className="text-[12px] text-primary/90 hover:underline">
                    {row.email}
                  </a>
                ) : (
                  <span className="text-[12px] text-muted-foreground">none on file</span>
                )}
              </td>
              <td className="px-5 py-3">
                {row.meetingCount ? (
                  <div className="space-y-0.5">
                    {row.meetings.map((meeting) => (
                      <p key={meeting.id} className="max-w-[260px] truncate text-[11.5px] text-foreground/85">
                        {meeting.title}
                      </p>
                    ))}
                    {row.meetingCount > row.meetings.length ? (
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">
                        +{row.meetingCount - row.meetings.length} more
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-[12px] text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}