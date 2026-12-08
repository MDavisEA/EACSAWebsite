import React from "react";

// Limit a piece of work to some of its course's sections (blocks). Empty =
// everyone in the course. Enforced server-side (_shared/sectionAudience.ts);
// this is only the picker. Hidden for a course with fewer than two sections.
export default function SectionAudiencePicker({ sections = [], value = [], onChange, noun = "assignment" }) {
  if (sections.length < 2) return null;
  const chosen = value || [];
  const toggle = (id) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  return (
    <div className="space-y-2 border rounded-lg p-3 bg-slate-50/50">
      <p className="text-xs font-medium text-slate-600">Only show to these sections (optional)</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {sections.map((sec) => (
          <label key={sec.id} className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={chosen.includes(sec.id)} onChange={() => toggle(sec.id)} />
            {sec.name}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {chosen.length === 0
          ? `None checked: every section in the course gets this ${noun}.`
          : "Only students on the roster in a checked section can see or start it."}
      </p>
    </div>
  );
}
