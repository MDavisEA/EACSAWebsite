import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CalendarClock } from "lucide-react";

// Scheduled publishing. `publish_at` only means something while an item is
// inactive: a pg_cron job (migration 0047, publish_scheduled_work) flips
// is_active on once that time has passed and clears publish_at. Because it
// works by setting the same is_active flag a teacher flips by hand, every
// existing student-facing is_active check applies unchanged.

const LOCAL_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in local time, while
// publish_at round-trips through Postgres as a UTC ISO string. Accepts either.
export function toLocalInputValue(value) {
  if (!value) return "";
  if (LOCAL_INPUT.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// What a form sends for is_active/publish_at. Active now -> no schedule. A
// schedule already in the past -> just make it active now rather than waiting
// up to a minute for the job to notice.
export function publishFields(form) {
  if (form.is_active || !form.publish_at) return { is_active: !!form.is_active, publish_at: null };
  const at = new Date(form.publish_at);
  if (Number.isNaN(at.getTime())) return { is_active: false, publish_at: null };
  if (at.getTime() <= Date.now()) return { is_active: true, publish_at: null };
  return { is_active: false, publish_at: at.toISOString() };
}

export function formatPublishAt(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

// The card badge: "Active", "Inactive", or "Goes live Tue, Dec 9, 7:50 AM".
export function publishStatus(item) {
  if (item.is_active) return { label: "Active", variant: "default" };
  if (item.publish_at) return { label: `Goes live ${formatPublishAt(item.publish_at)}`, variant: "outline", scheduled: true };
  return { label: "Inactive", variant: "secondary" };
}

export default function PublishControl({ isActive, publishAt, onActiveChange, onPublishAtChange }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Switch
          checked={!!isActive}
          onCheckedChange={(v) => {
            onActiveChange(v);
            if (v) onPublishAtChange("");
          }}
        />
        <Label>Active (visible to students)</Label>
      </div>
      {!isActive && (
        <div className="space-y-1 pl-1">
          <Label className="flex items-center gap-1.5 text-sm font-normal">
            <CalendarClock className="w-4 h-4 text-muted-foreground" />
            Go live automatically at (optional)
          </Label>
          <div className="flex items-center gap-2">
            <Input
              type="datetime-local"
              className="max-w-xs"
              value={toLocalInputValue(publishAt)}
              onChange={(e) => onPublishAtChange(e.target.value)}
            />
            {publishAt && (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground underline"
                onClick={() => onPublishAtChange("")}
              >
                Clear
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Stays hidden from students until then, and turns itself on within a minute of that time.
          </p>
        </div>
      )}
    </div>
  );
}
