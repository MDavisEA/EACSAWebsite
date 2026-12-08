import React, { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import QuestionEditor from "./QuestionEditor";
import DueTimeQuickPicks from "./DueTimeQuickPicks";
import SectionDueDatesEditor from "./SectionDueDatesEditor";
import PublishControl, { publishFields } from "./PublishControl";
import SectionAudiencePicker from "./SectionAudiencePicker";

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

function newQuestion(num) {
  return {
    id: generateId(),
    title: `Question ${num}`,
    prompt: "",
    prompt_html: "",
    prompt_images: [],
    content_type: "rich_text",
    max_score: 9,
    parts: [],
  };
}

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in local time, while
// due_date round-trips through Postgres as a UTC ISO string.
function toLocalInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AssignmentForm({ initial, courses = [], onSave, onCancel }) {
  // `initial` may be a seed carrying only course_id/unit_id for a new item,
  // so an id - not mere presence - is what marks an actual edit.
  const isEdit = !!initial?.id;
  const [form, setForm] = useState(
    isEdit
      ? {
          ...initial,
          due_date: toLocalInputValue(initial.due_date),
          publish_at: toLocalInputValue(initial.publish_at),
          section_due_dates: (initial.section_due_dates || []).map((e) => ({
            section_id: e.section_id,
            due_date: toLocalInputValue(e.due_date),
          })),
          course_id: initial.course_id ?? null,
          unit_id: initial.unit_id ?? null,
          section_ids: initial.section_ids || [],
          questions: initial.questions.map((q) => ({
            ...q,
            prompt_images: q.prompt_images || [],
            content_type: q.content_type || "rich_text",
            max_score: q.max_score ?? 9,
          })),
        }
      : {
          title: "",
          directions: "",
          questions: [newQuestion(1)],
          time_limit_minutes: null,
          due_date: "",
          section_due_dates: [],
          section_ids: [],
          course_id: initial?.course_id ?? null,
          unit_id: initial?.unit_id ?? null,
          is_active: true,
          publish_at: "",
          reference_sheet_url: "",
        }
  );
  const [refUploading, setRefUploading] = useState(false);
  const refInputRef = useRef();

  const updateField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  const addQuestion = () => {
    setForm((f) => ({
      ...f,
      questions: [...f.questions, newQuestion(f.questions.length + 1)],
    }));
  };

  const removeQuestion = (idx) => {
    if (form.questions.length <= 1) return;
    setForm((f) => ({ ...f, questions: f.questions.filter((_, i) => i !== idx) }));
  };

  const updateQuestion = (idx, field, value) => {
    const qs = [...form.questions];
    qs[idx] = { ...qs[idx], [field]: value };
    setForm((f) => ({ ...f, questions: qs }));
  };

  const handleRefUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setRefUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    updateField("reference_sheet_url", file_url);
    setRefUploading(false);
    e.target.value = "";
  };

  const canSave = form.title.trim() && form.course_id;

  const handleSubmit = () => {
    if (!canSave) return;
    const normalized = {
      ...form,
      course_id: form.course_id || null,
      unit_id: form.unit_id || null,
      section_ids: form.section_ids || [],
      due_date: form.due_date ? new Date(form.due_date).toISOString() : null,
      ...publishFields(form),
      section_due_dates: (form.section_due_dates || [])
        .filter((e) => e.due_date)
        .map((e) => ({ section_id: e.section_id, due_date: new Date(e.due_date).toISOString() })),
      questions: form.questions.map((q) => ({
        ...q,
        max_score: q.max_score ?? 9,
      })),
    };
    onSave(normalized);
  };

  return (
    <div className="space-y-6">
      {/* Basic info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Assignment Title *</Label>
          <Input
            value={form.title}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="e.g. FRQ Practice #3"
          />
        </div>
        <div className="space-y-2">
          <Label>Time Limit (minutes)</Label>
          <Input
            type="number"
            value={form.time_limit_minutes || ""}
            onChange={(e) =>
              updateField("time_limit_minutes", e.target.value ? parseInt(e.target.value) : null)
            }
            placeholder="Optional"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Directions (optional)</Label>
        <Textarea
          value={form.directions || ""}
          onChange={(e) => updateField("directions", e.target.value)}
          placeholder="Instructions shown to students before they begin..."
          rows={2}
        />
      </div>

      <div className="space-y-2">
        <Label>Answer Key URL (optional — shown to you in Grade view)</Label>
        <Input
          value={form.answer_key_url || ""}
          onChange={(e) => updateField("answer_key_url", e.target.value)}
          placeholder="https://... (link to the full answer key PDF or page)"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Course *</Label>
          <Select
            value={form.course_id || ""}
            onValueChange={(v) => setForm((f) => ({ ...f, course_id: v, section_ids: v === f.course_id ? f.section_ids : [] }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose a course" />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Which class this belongs to. Only students on that roster will see it.
          </p>
        </div>
        <div className="space-y-2">
          <Label>Unit *</Label>
          <Select
            value={form.unit_id || ""}
            onValueChange={(v) => updateField("unit_id", v)}
            disabled={!form.course_id}
          >
            <SelectTrigger>
              <SelectValue placeholder={form.course_id ? "Choose a unit" : "Pick a course first"} />
            </SelectTrigger>
            <SelectContent>
              {(courses.find((c) => c.id === form.course_id)?.units || []).map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Change this later to move it to another unit.
          </p>
        </div>
        <div className="space-y-2">
          <Label>Due Date (optional)</Label>
          <Input
            type="datetime-local"
            value={form.due_date || ""}
            onChange={(e) => updateField("due_date", e.target.value)}
          />
          <DueTimeQuickPicks value={form.due_date} onPick={(v) => updateField("due_date", v)} />
        </div>
      </div>

      <SectionAudiencePicker
        sections={courses.find((c) => c.id === form.course_id)?.sections || []}
        value={form.section_ids}
        onChange={(v) => updateField("section_ids", v)}
      />

      <SectionDueDatesEditor
        sections={courses.find((c) => c.id === form.course_id)?.sections || []}
        value={form.section_due_dates}
        onChange={(v) => updateField("section_due_dates", v)}
      />

      <PublishControl
        isActive={form.is_active}
        publishAt={form.publish_at}
        onActiveChange={(v) => updateField("is_active", v)}
        onPublishAtChange={(v) => updateField("publish_at", v)}
      />

      {/* Questions */}
      <div className="border-t pt-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Questions</h3>
          <Button variant="outline" size="sm" onClick={addQuestion}>
            <Plus className="w-4 h-4 mr-1" /> Add Question
          </Button>
        </div>

        <div className="space-y-6">
          {form.questions.map((q, qi) => (
            <QuestionEditor
              key={q.id}
              question={q}
              questionIndex={qi}
              onUpdate={(field, value) => updateQuestion(qi, field, value)}
              onRemove={() => removeQuestion(qi)}
              canRemove={form.questions.length > 1}
            />
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={handleSubmit} disabled={!canSave}>
          {isEdit ? "Save Changes" : "Create Assignment"}
        </Button>
      </div>
    </div>
  );
}