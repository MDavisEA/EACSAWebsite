import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Pencil, Trash2, CopyPlus, Code2, Eye, EyeOff, Link2, Users, ChevronDown, ChevronUp, Copy, Check , GripVertical, Ban, ClipboardList } from "lucide-react";
import CodingSubmissionViewer from "./CodingSubmissionViewer";
import CodeReviewGrader from "./CodeReviewGrader";
import StudentPreviewDialog from "./StudentPreviewDialog";
import GradesDialog from "./GradesDialog";
import { publishStatus } from "./PublishControl";

// Matches the two viewers: a hand-graded Coding Assignment is marked by a
// person and keeps its mark in `score`, while an autograded Mini Problem's
// mark is `autograde_score`, falling back to a hand-entered one.
const SCORE_OF_REVIEW = (s) => s.score ?? null;
const SCORE_OF_AUTOGRADED = (s) => s.autograde_score ?? s.score ?? null;

export default function CodingProblemCard({ problem, ungradedCount = 0, dragHandleProps, onEdit, onDelete, onToggleActive, onToggleGrading, onToggleKeyReleased, onDuplicate }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [gradesOpen, setGradesOpen] = useState(false);

  const methods = problem.methods || [];
  const allTestCases = methods.flatMap((m) => m.test_cases || []);
  const testCount = allTestCases.length;
  const hiddenCount = allTestCases.filter((tc) => tc.hidden).length;
  const methodNames = methods.map((m) => m.method_name).join(", ");
  const studentLink = `${window.location.origin}/code?id=${problem.id}`;

  const copyLink = () => {
    navigator.clipboard.writeText(studentLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        <div className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-start gap-2">
              {dragHandleProps && (
                <div
                  {...dragHandleProps}
                  className="flex items-center self-center cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 transition-colors flex-shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-5 h-5" />
                </div>
              )}
              <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-lg font-semibold">{problem.title}</h3>
                {(problem.section_ids || []).length > 0 && (
                  <Badge variant="outline">
                    {problem.section_ids.length === 1 ? "1 section only" : `${problem.section_ids.length} sections only`}
                  </Badge>
                )}
                <Badge variant={publishStatus(problem).variant} className={publishStatus(problem).scheduled ? "border-sky-300 text-sky-700" : undefined}>
                  {publishStatus(problem).label}
                </Badge>
                {problem.grading_kind === "review" ? (
                  <Badge variant="outline">Hand graded</Badge>
                ) : (
                  <Badge variant="outline">
                    {methods.length} method{methods.length !== 1 ? "s" : ""}
                  </Badge>
                )}
                {problem.grading_kind === "review" && problem.grading_skipped ? (
                  <Badge variant="outline" className="text-slate-500">Not grading this</Badge>
                ) : (
                  problem.grading_kind === "review" && ungradedCount > 0 && (
                    <Badge className="bg-amber-500 hover:bg-amber-500 text-white">
                      {ungradedCount} to grade
                    </Badge>
                  )
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-mono">
                  <Code2 className="w-3 h-3" /> {problem.class_name}
                  {problem.grading_kind !== "review" && `: ${methodNames}`}
                </span>
                {problem.grading_kind !== "review" && (
                  <>
                    <span>
                      {testCount} test{testCount !== 1 ? "s" : ""}
                    </span>
                    {hiddenCount > 0 && (
                      <span className="flex items-center gap-1">
                        <EyeOff className="w-3 h-3" /> {hiddenCount} hidden
                      </span>
                    )}
                  </>
                )}
                <span>{problem.points_possible ?? 0} pts</span>
              </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {/* Only offered when there is a key to release. Mirrors the
                  "Show Answers" switch on an FRQ card. */}
              {(problem.answer_key_code || problem.answer_key_notes_html) && (
                <div
                  className="flex items-center gap-1.5 mr-2 border rounded-md px-2 py-1"
                  title="Let students see the answer key on work they have already turned in"
                >
                  <Switch
                    checked={!!problem.answer_key_released}
                    onCheckedChange={onToggleKeyReleased}
                    className="scale-75"
                  />
                  <span className="text-xs text-muted-foreground whitespace-nowrap">Key</span>
                </div>
              )}
              {/* Sits up here rather than only inside the submissions table,
                  so reading down a column of marks does not mean expanding
                  the table and waiting for it first. The dialog fetches the
                  list itself, reusing whatever the viewer already cached. */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setGradesOpen(true)}
                title="Every student's mark for this, ready to copy into Canvas"
                className="mr-2"
              >
                <ClipboardList className="w-4 h-4" />
              </Button>
              <Switch checked={problem.is_active} onCheckedChange={onToggleActive} className="mr-2" />
              <Button variant="ghost" size="sm" onClick={() => setPreviewing(true)} title="Preview as student">
                <Eye className="w-4 h-4" />
              </Button>
              {/* Only meaningful for a hand-graded Coding Assignment - an
                  autograded Mini Problem never needs a human, so there is
                  nothing here to opt out of. */}
              {problem.grading_kind === "review" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onToggleGrading}
                  title={problem.grading_skipped ? "Grade this again" : "Don't grade this"}
                  className={problem.grading_skipped ? "text-slate-700" : "text-slate-300 hover:text-slate-600"}
                >
                  <Ban className="w-4 h-4" />
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={onDuplicate} title="Duplicate problem">
                <CopyPlus className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={onEdit}>
                <Pencil className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={onDelete}>
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2">
            <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <code className="text-xs text-muted-foreground flex-1 truncate">{studentLink}</code>
            <Button variant="ghost" size="sm" onClick={copyLink} className="flex-shrink-0 h-7">
              {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="ml-1 text-xs">{copied ? "Copied!" : "Copy"}</span>
            </Button>
          </div>
        </div>

        <div className="border-t">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-center gap-1 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-slate-50/50 transition-colors"
          >
            <Users className="w-4 h-4" />
            View Submissions
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {expanded && (
            <div className="px-5 pb-5 border-t">
              {problem.grading_kind === "review" ? (
                <CodeReviewGrader problem={problem} />
              ) : (
                <CodingSubmissionViewer problem={problem} />
              )}
            </div>
          )}
        </div>
      </CardContent>

      <StudentPreviewDialog
        open={previewing}
        onOpenChange={setPreviewing}
        kind="code"
        itemId={problem.id}
        title={problem.title}
      />

      <GradesDialog
        open={gradesOpen}
        onOpenChange={setGradesOpen}
        title={problem.title}
        loadFor={{ coding_problem_id: problem.id }}
        courseId={problem.course_id}
        maxPoints={problem.points_possible ?? null}
        scoreOf={problem.grading_kind === "review" ? SCORE_OF_REVIEW : SCORE_OF_AUTOGRADED}
      />
    </Card>
  );
}
