import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { BookOpen, LogOut, Lock, ChevronLeft, Archive, ArchiveRestore, Plus, Eye, Link2 } from "lucide-react";
import AssignmentForm from "@/components/teacher/AssignmentForm";
import CodingProblemForm from "@/components/teacher/CodingProblemForm";
import ProjectForm from "@/components/teacher/ProjectForm";
import LoopProblemForm from "@/components/teacher/LoopProblemForm";
import LoopAssignmentForm from "@/components/teacher/LoopAssignmentForm";
import LoopBulkImportDialog from "@/components/teacher/LoopBulkImportDialog";
import LoopPracticePanel from "@/components/teacher/LoopPracticePanel";
import CourseForm from "@/components/teacher/CourseForm";
import CourseCard from "@/components/teacher/CourseCard";
import NoteForm from "@/components/teacher/NoteForm";
import NoteFolders from "@/components/teacher/NoteFolders";
import TeachersPanel from "@/components/teacher/TeachersPanel";
import GlobalCommentsPanel from "@/components/teacher/GlobalCommentsPanel";
import MyStudentsDialog from "@/components/teacher/MyStudentsDialog";
import NeedsGradingPanel from "@/components/teacher/NeedsGradingPanel";
import OutstandingAckPanel from "@/components/teacher/OutstandingAckPanel";
import NeedsReplyPanel from "@/components/teacher/NeedsReplyPanel";
import GradingQueue from "@/components/teacher/GradingQueue";
import TeacherHome from "@/components/teacher/TeacherHome";
import CourseUnitsView from "@/components/teacher/CourseUnitsView";
import NewWorkDialog from "@/components/teacher/NewWorkDialog";
import SharedLibraryDialog from "@/components/teacher/SharedLibraryDialog";
import CourseLinkDialog from "@/components/teacher/CourseLinkDialog";

export default function TeacherDashboard() {
  const navigate = useNavigate();
  // Canvas-style navigation: null means the My Classes list, otherwise the
  // class being looked at. Kept as state rather than a route because the whole
  // dashboard is one authenticated page - but still restored from
  // localStorage on mount (and kept in sync there as it changes) so an
  // accidental refresh does not dump the teacher back at My Classes and lose
  // which class/tab they were in the middle of.
  const [openCourseId, setOpenCourseId] = useState(() => localStorage.getItem("teacherNav_openCourseId") || null);
  const [showNeedsGrading, setShowNeedsGrading] = useState(false);
  const [showOutstandingAck, setShowOutstandingAck] = useState(false);
  const [outstandingAckCount, setOutstandingAckCount] = useState(0);
  const [showNeedsReply, setShowNeedsReply] = useState(false);
  const [needsReplyCount, setNeedsReplyCount] = useState(0);
  const [showStudents, setShowStudents] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  // Course ids the queue is limited to (undefined = every class); set when the button is clicked so it stays stable between renders.
  const [queueCourseIds, setQueueCourseIds] = useState(undefined);
  // Set when the queue is opened on one specific submission - from a
  // student's roster detail - rather than the general "everything waiting on
  // me" pile. Cleared whenever the queue is opened the normal way, so
  // reopening "Start grading" later does not silently stay in single-item
  // mode from a previous click.
  const [gradeSubmissionId, setGradeSubmissionId] = useState(null);

  const openGradingFor = (submissionId) => {
    setGradeSubmissionId(submissionId);
    setShowQueue(true);
  };
  const [topTab, setTopTab] = useState(() => localStorage.getItem("teacherNav_topTab") || "classes");
  const [courseTab, setCourseTab] = useState(() => localStorage.getItem("teacherNav_courseTab") || "assignments");

  useEffect(() => {
    if (openCourseId) localStorage.setItem("teacherNav_openCourseId", openCourseId);
    else localStorage.removeItem("teacherNav_openCourseId");
  }, [openCourseId]);
  useEffect(() => {
    localStorage.setItem("teacherNav_topTab", topTab);
  }, [topTab]);
  useEffect(() => {
    localStorage.setItem("teacherNav_courseTab", courseTab);
  }, [courseTab]);
  const [deletingUnit, setDeletingUnit] = useState(null);
  const [showNewWork, setShowNewWork] = useState(false);
  const [newWorkUnitId, setNewWorkUnitId] = useState(null);
  const [showShared, setShowShared] = useState(false);
  const [showCourseLink, setShowCourseLink] = useState(false);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillDone, setBackfillDone] = useState(null);

  // { byAssignment: {id: n}, byProject: {id: n} } - submitted work with no
  // score yet, so the teacher can see what is waiting without opening each one.
  const [gradingCounts, setGradingCounts] = useState({ byAssignment: {}, byProject: {}, byCodingProblem: {} });

  // Teacher sign-in lives on this page now that nothing links here.
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  // A non-auth failure loading the dashboard itself (network blip, server
  // error) - distinct from loginError, which is about the sign-in form.
  const [dashboardLoadError, setDashboardLoadError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [codingProblems, setCodingProblems] = useState([]);
  const [showCodingForm, setShowCodingForm] = useState(false);
  const [editingCoding, setEditingCoding] = useState(null);
  const [deletingCoding, setDeletingCoding] = useState(null);

  const [projects, setProjects] = useState([]);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [deletingProject, setDeletingProject] = useState(null);

  const [notes, setNotes] = useState([]);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [deletingNote, setDeletingNote] = useState(null);

  const [courses, setCourses] = useState([]);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [deletingCourse, setDeletingCourse] = useState(null);

  const [loopProblems, setLoopProblems] = useState([]);
  const [loopAssignments, setLoopAssignments] = useState([]);
  const [showLoopProblemForm, setShowLoopProblemForm] = useState(false);
  const [editingLoopProblem, setEditingLoopProblem] = useState(null);
  const [deletingLoopProblem, setDeletingLoopProblem] = useState(null);
  const [showLoopBulkImport, setShowLoopBulkImport] = useState(false);
  const [showLoopAssignmentForm, setShowLoopAssignmentForm] = useState(false);
  const [editingLoopAssignment, setEditingLoopAssignment] = useState(null);
  const [deletingLoopAssignment, setDeletingLoopAssignment] = useState(null);

  const generateCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 8; i++) {
      if (i === 4) code += "-";
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  };

  const handleBackfillCodes = async () => {
    setBackfilling(true);
    setBackfillDone(null);
    const all = await base44.entities.Submission.filter({ submitted: true });
    const missing = all.filter((s) => !s.access_code);
    await Promise.all(
      missing.map((s) => base44.entities.Submission.update(s.id, { access_code: generateCode() }))
    );
    setBackfilling(false);
    setBackfillDone(missing.length);
  };

  // A session that genuinely is not a teacher's (expired, revoked, or - a
  // Supabase login on its own grants nothing - missing the teacher_profiles
  // row) is handled once, centrally, in callFunction: it signs out and
  // reloads to a clean sign-in the moment any call comes back 401. What
  // lands here is everything else - a network blip, a real server error -
  // and those are not evidence the account is not a teacher, so this used
  // to be wrong every time it fired: it force-signed out a perfectly valid
  // teacher over what might just be a dropped connection, and told them
  // their account was not registered. Stay signed in and offer a retry
  // instead; the 401 case never reaches here anymore because the page has
  // already started reloading by the time this catch would run.
  const loadAll = async () => {
    setDashboardLoadError("");
    try {
      await Promise.all([
        loadCodingProblems(),
        loadProjects(),
        loadNotes(),
        loadCourses(),
        loadGradingCounts(),
        loadOutstandingAckCount(),
        loadNeedsReplyCount(),
        loadAssignments(),
        loadLoopProblems(),
        loadLoopAssignments(),
      ]);
    } catch (e) {
      setLoading(false);
      setDashboardLoadError(e.message || "Couldn't load the dashboard. Check your connection and try again.");
    }
  };

  useEffect(() => {
    // Old version trusted a sessionStorage flag that anyone could set by
    // hand in the browser console. This checks a real server-issued session.
    (async () => {
      try {
        await base44.auth.me();
        setAuthed(true);
        loadAll();
      } catch {
        // Show the login form in place rather than redirecting. This page is
        // deliberately unlinked from the rest of the site, so bouncing to "/"
        // would land the teacher on the student dashboard with no way back in.
        setAuthed(false);
        setLoading(false);
      }
    })();
  }, []);

  // The type picker decides which form opens; the course and unit come from
  // wherever it was launched, so a new item lands where the teacher was
  // already looking rather than needing to be filed afterwards.
  const startNewWork = (kind) => {
    setShowNewWork(false);
    const seed = { course_id: openCourseId, unit_id: newWorkUnitId };
    if (kind === "frq") { setEditing(seed); setShowForm(true); }
    else if (kind === "code") { setEditingCoding({ ...seed, grading_kind: "auto" }); setShowCodingForm(true); }
    else if (kind === "review") { setEditingCoding({ ...seed, grading_kind: "review" }); setShowCodingForm(true); }
    else { setEditingProject(seed); setShowProjectForm(true); }
  };

  const handleTeacherLogin = async () => {
    setLoginError("");
    setLoggingIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoggingIn(false);
    if (error) {
      setLoginError("Incorrect email or password. Please try again.");
      return;
    }
    setAuthed(true);
    setLoading(true);
    loadAll();
  };

  const loadCodingProblems = async () => {
    const results = await base44.entities.CodingProblem.list();
    setCodingProblems(results);
  };

  const loadLoopProblems = async () => {
    const results = await base44.entities.LoopProblem.list();
    setLoopProblems(results);
  };

  const loadLoopAssignments = async () => {
    const results = await base44.entities.LoopAssignment.list();
    setLoopAssignments(results);
  };

  const loadProjects = async () => {
    const results = await base44.entities.Project.list();
    setProjects(results);
  };

  const loadNotes = async () => {
    const results = await base44.entities.Note.list();
    setNotes(results);
  };

  const loadCourses = async () => {
    const results = await base44.entities.Course.list();
    setCourses(results);
    // If the class being viewed was deleted, fall back to the list rather
    // than rendering a blank page.
    setOpenCourseId((current) => (current && results.some((c) => c.id === current) ? current : null));
  };

  const loadGradingCounts = async () => {
    setGradingCounts(await base44.entities.Submission.gradingCounts());
  };

  const loadOutstandingAckCount = async () => {
    setOutstandingAckCount(await base44.entities.Submission.outstandingAckCount());
  };

  const loadNeedsReplyCount = async () => {
    setNeedsReplyCount(await base44.entities.Submission.needsReplyCount());
  };

  // Grading and "require acknowledgment" are saved together in every grader,
  // so anything that used to just refresh gradingCounts after a save needs
  // to refresh this too. Also reused as GradingQueue's onChanged, so posting
  // a teacher reply (which is not a grading save) refreshes needsReplyCount
  // the same way.
  const refreshGradingState = () =>
    Promise.all([loadGradingCounts(), loadOutstandingAckCount(), loadNeedsReplyCount()]);

  const loadAssignments = async () => {
    const results = await base44.entities.Assignment.list("-created_date");
    // Sort by sort_order if set, otherwise keep server order
    const sorted = [...results].sort((a, b) => {
      const aO = a.sort_order ?? 9999;
      const bO = b.sort_order ?? 9999;
      return aO - bO;
    });
    setAssignments(sorted);
    setLoading(false);
  };


  // Units order their work by sort_order (unset reads as 9999, i.e. last).
  // Newly created work has no sort_order at all, so without this it landed
  // wherever the tie-break (alphabetical by title) put it - usually not the
  // top. One position lower than the current lowest in that same unit puts a
  // brand-new item first, which is where you want to find the thing you just
  // made rather than scrolling to look for it.
  const nextTopSortOrder = (courseId, unitId) => {
    const unitKey = unitId || null;
    const inSameUnit = [...assignments, ...codingProblems, ...projects].filter(
      (w) => w.course_id === courseId && (w.unit_id || null) === unitKey
    );
    const min = inSameUnit.reduce((m, w) => Math.min(m, w.sort_order ?? 9999), 9999);
    return min - 1;
  };

  const handleSave = async (data) => {
    if (editing?.id) {
      await base44.entities.Assignment.update(editing.id, data);
    } else {
      await base44.entities.Assignment.create({
        ...data,
        sort_order: nextTopSortOrder(data.course_id, data.unit_id),
      });
    }
    setShowForm(false);
    setEditing(null);
    loadAssignments();
  };

  const handleDelete = async () => {
    if (deleting) {
      await base44.entities.Assignment.delete(deleting.id);
      setDeleting(null);
      loadAssignments();
    }
  };

  const handleToggleActive = async (assignment) => {
    // Turning it on or off by hand replaces any scheduled go-live time.
    await base44.entities.Assignment.update(assignment.id, { is_active: !assignment.is_active, publish_at: null });
    loadAssignments();
  };

  // "Not going to grade this" for the whole assignment - the pattern being
  // that a teacher who decides not to grade it for one student is not
  // grading it for the class, so this is one decision on the work rather
  // than repeated per submission. Recomputes gradingCounts too, since it
  // stops contributing to every badge the moment this is set.
  const handleToggleAssignmentGrading = async (assignment) => {
    await base44.entities.Assignment.update(assignment.id, { grading_skipped: !assignment.grading_skipped });
    await Promise.all([loadAssignments(), loadGradingCounts()]);
  };

  const handleDuplicate = async (assignment) => {
    const { id, created_date, updated_date, created_by, ...data } = assignment;
    await base44.entities.Assignment.create({
      ...data,
      title: `${assignment.title} (Copy)`,
      is_active: false,
      publish_at: null,
      sort_order: nextTopSortOrder(data.course_id, data.unit_id),
    });
    loadAssignments();
  };

  const handleToggleFeatured = async (assignment) => {
    await base44.entities.Assignment.update(assignment.id, { featured: !assignment.featured });
    loadAssignments();
  };

  const handleToggleShowAnswerKey = async (assignment) => {
    await base44.entities.Assignment.update(assignment.id, { show_answer_key: !assignment.show_answer_key });
    loadAssignments();
  };

  const handleLogout = async () => {
    await base44.auth.logout();
    navigate("/");
  };

  const handleSaveCoding = async (data) => {
    if (editingCoding?.id) {
      await base44.entities.CodingProblem.update(editingCoding.id, data);
    } else {
      await base44.entities.CodingProblem.create({
        ...data,
        sort_order: nextTopSortOrder(data.course_id, data.unit_id),
      });
    }
    setShowCodingForm(false);
    setEditingCoding(null);
    loadCodingProblems();
  };

  const handleDeleteCoding = async () => {
    if (deletingCoding) {
      await base44.entities.CodingProblem.delete(deletingCoding.id);
      setDeletingCoding(null);
      loadCodingProblems();
    }
  };

  const handleToggleCodingActive = async (problem) => {
    // Turning it on or off by hand replaces any scheduled go-live time.
    await base44.entities.CodingProblem.update(problem.id, { is_active: !problem.is_active, publish_at: null });
    loadCodingProblems();
  };

  const handleToggleCodingKeyReleased = async (problem) => {
    await base44.entities.CodingProblem.update(problem.id, {
      answer_key_released: !problem.answer_key_released,
    });
    loadCodingProblems();
  };

  const handleToggleCodingGrading = async (problem) => {
    await base44.entities.CodingProblem.update(problem.id, { grading_skipped: !problem.grading_skipped });
    await Promise.all([loadCodingProblems(), loadGradingCounts()]);
  };

  const handleSaveLoopProblem = async (data) => {
    if (editingLoopProblem?.id) {
      await base44.entities.LoopProblem.update(editingLoopProblem.id, data);
    } else {
      await base44.entities.LoopProblem.create(data);
    }
    setShowLoopProblemForm(false);
    setEditingLoopProblem(null);
    loadLoopProblems();
  };

  const handleDeleteLoopProblem = async () => {
    if (deletingLoopProblem) {
      await base44.entities.LoopProblem.delete(deletingLoopProblem.id);
      setDeletingLoopProblem(null);
      loadLoopProblems();
    }
  };

  const handleToggleLoopProblemActive = async (problem) => {
    await base44.entities.LoopProblem.update(problem.id, { is_active: !problem.is_active });
    loadLoopProblems();
  };

  const handleImportLoopProblems = async (items) => {
    const result = await base44.entities.LoopProblem.bulkImport(items);
    loadLoopProblems();
    return result;
  };

  const handleSaveLoopAssignment = async (data) => {
    if (editingLoopAssignment?.id) {
      await base44.entities.LoopAssignment.update(editingLoopAssignment.id, data);
    } else {
      await base44.entities.LoopAssignment.create(data);
    }
    setShowLoopAssignmentForm(false);
    setEditingLoopAssignment(null);
    loadLoopAssignments();
  };

  const handleDeleteLoopAssignment = async () => {
    if (deletingLoopAssignment) {
      await base44.entities.LoopAssignment.delete(deletingLoopAssignment.id);
      setDeletingLoopAssignment(null);
      loadLoopAssignments();
    }
  };

  const handleToggleLoopAssignmentActive = async (assignment) => {
    await base44.entities.LoopAssignment.update(assignment.id, { is_active: !assignment.is_active });
    loadLoopAssignments();
  };

  const handleDuplicateCoding = async (problem) => {
    const { id, created_at, updated_at, ...data } = problem;
    await base44.entities.CodingProblem.create({
      ...data,
      title: `${problem.title} (Copy)`,
      is_active: false,
      publish_at: null,
      sort_order: nextTopSortOrder(data.course_id, data.unit_id),
      // A fresh copy has no students, nothing graded, and no answer key that
      // has been reviewed for this specific copy - releasing was a decision
      // about the original, not something that should carry over silently.
      answer_key_released: false,
    });
    loadCodingProblems();
  };

  const handleSaveProject = async (data) => {
    if (editingProject?.id) {
      await base44.entities.Project.update(editingProject.id, data);
    } else {
      await base44.entities.Project.create({
        ...data,
        sort_order: nextTopSortOrder(data.course_id, data.unit_id),
      });
    }
    setShowProjectForm(false);
    setEditingProject(null);
    loadProjects();
  };

  const handleDeleteProject = async () => {
    if (deletingProject) {
      await base44.entities.Project.delete(deletingProject.id);
      setDeletingProject(null);
      loadProjects();
    }
  };

  const handleToggleProjectActive = async (project) => {
    // Turning it on or off by hand replaces any scheduled go-live time.
    await base44.entities.Project.update(project.id, { is_active: !project.is_active, publish_at: null });
    loadProjects();
  };

  const handleToggleProjectGrading = async (project) => {
    await base44.entities.Project.update(project.id, { grading_skipped: !project.grading_skipped });
    await Promise.all([loadProjects(), loadGradingCounts()]);
  };

  const handleSaveNote = async (data) => {
    if (editingNote?.id) {
      await base44.entities.Note.update(editingNote.id, data);
    } else {
      await base44.entities.Note.create({ ...data, course_id: openCourseId });
    }
    setShowNoteForm(false);
    setEditingNote(null);
    loadNotes();
  };

  const handleDeleteNote = async () => {
    if (deletingNote) {
      await base44.entities.Note.delete(deletingNote.id);
      setDeletingNote(null);
      loadNotes();
    }
  };

  const handleToggleNotePublished = async (note) => {
    await base44.entities.Note.update(note.id, { is_published: !note.is_published });
    loadNotes();
  };

  const handleSaveCourse = async (data) => {
    if (editingCourse) {
      await base44.entities.Course.update(editingCourse.id, data);
    } else {
      await base44.entities.Course.create(data);
    }
    setShowCourseForm(false);
    setEditingCourse(null);
    loadCourses();
  };

  const handleDeleteCourse = async () => {
    if (deletingCourse) {
      await base44.entities.Course.delete(deletingCourse.id);
      setDeletingCourse(null);
      loadCourses();
    }
  };

  // Archiving only ever flips this one flag - everything else about the
  // course (units, roster, assignments, submissions, grades) is untouched,
  // and it stays reachable from the collapsed Archived section on My
  // Classes. Distinct from Delete, which is the actual data-loss action.
  const handleToggleArchived = async (course) => {
    await base44.entities.Course.update(course.id, { archived: !course.archived });
    loadCourses();
  };

  const handleDuplicateProject = async (project) => {
    const { id, created_at, updated_at, ...data } = project;
    await base44.entities.Project.create({
      ...data,
      title: `${project.title} (Copy)`,
      is_active: false,
      publish_at: null,
      sort_order: nextTopSortOrder(data.course_id, data.unit_id),
    });
    loadProjects();
  };

  if (!authed && !loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-100 mb-5">
              <Lock className="w-7 h-7 text-slate-600" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Teacher Sign In</h1>
          </div>
          <div className="bg-card border rounded-xl p-6 space-y-4">
            <Input
              type="email"
              placeholder="you@school.edu"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setLoginError(""); }}
              autoFocus
            />
            <Input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setLoginError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleTeacherLogin()}
            />
            {loginError && <p className="text-sm text-destructive">{loginError}</p>}
            <Button onClick={handleTeacherLogin} className="w-full" disabled={loggingIn}>
              {loggingIn ? "Signing in..." : "Sign In"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (dashboardLoadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center max-w-sm space-y-3">
          <p className="text-sm text-destructive">{dashboardLoadError}</p>
          <Button variant="outline" onClick={() => { setLoading(true); loadAll(); }}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const openCourse = courses.find((c) => c.id === openCourseId) || null;
  const sumCounts = (map) => Object.values(map || {}).reduce((a, b) => a + b, 0);
  const ungradedTotal =
    sumCounts(gradingCounts.byAssignment) +
    sumCounts(gradingCounts.byProject) +
    sumCounts(gradingCounts.byCodingProblem);

  const languageOfCourse = (id) => (courses.find((c) => c.id === id)?.language === "processing" ? "processing" : "java");
  const ungradedByLanguage = { java: 0, processing: 0 };
  const tally = (map, list) => {
    for (const w of list) ungradedByLanguage[languageOfCourse(w.course_id)] += (map || {})[w.id] || 0;
  };
  tally(gradingCounts.byAssignment, assignments);
  tally(gradingCounts.byProject, projects);
  tally(gradingCounts.byCodingProblem, codingProblems);
  // Only split the button when this teacher actually has both kinds of class.
  const splitGrading = courses.some((c) => c.language === "processing") && courses.some((c) => c.language !== "processing");

  const itemCounts = {};
  for (const c of courses) {
    itemCounts[c.id] =
      assignments.filter((a) => a.course_id === c.id).length +
      codingProblems.filter((p) => p.course_id === c.id).length +
      projects.filter((p) => p.course_id === c.id).length;
  }

  const workHandlers = {
    onGraded: refreshGradingState,
    editAssignment: (a) => { setEditing(a); setShowForm(true); },
    deleteAssignment: (a) => setDeleting(a),
    toggleAssignmentActive: handleToggleActive,
    toggleAssignmentGrading: handleToggleAssignmentGrading,
    toggleFeatured: handleToggleFeatured,
    toggleShowAnswerKey: handleToggleShowAnswerKey,
    duplicateAssignment: handleDuplicate,
    editCoding: (p) => { setEditingCoding(p); setShowCodingForm(true); },
    deleteCoding: (p) => setDeletingCoding(p),
    toggleCodingActive: handleToggleCodingActive,
    toggleCodingGrading: handleToggleCodingGrading,
    toggleCodingKeyReleased: handleToggleCodingKeyReleased,
    duplicateCoding: handleDuplicateCoding,
    editProject: (p) => { setEditingProject(p); setShowProjectForm(true); },
    deleteProject: (p) => setDeletingProject(p),
    toggleProjectActive: handleToggleProjectActive,
    toggleProjectGrading: handleToggleProjectGrading,
    duplicateProject: handleDuplicateProject,
    editLoop: (a) => { setEditingLoopAssignment(a); setShowLoopAssignmentForm(true); },
    deleteLoop: (a) => setDeletingLoopAssignment(a),
    toggleLoopActive: handleToggleLoopAssignmentActive,
  };

  return (
    <div className="min-h-screen bg-slate-50/50">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="px-6 h-14 flex items-center justify-between gap-4">
          <button
            onClick={() => setOpenCourseId(null)}
            className="flex items-center gap-3 hover:opacity-70 transition-opacity"
          >
            <BookOpen className="w-5 h-5 text-primary" />
            <h1 className="font-semibold text-lg">EA AP CS</h1>
          </button>
          <div className="flex items-center gap-2">
            {(splitGrading
              ? [["java", "AP CSA ", ungradedByLanguage.java], ["processing", "AP CSP ", ungradedByLanguage.processing]]
              : [[null, "", ungradedTotal]]
            ).map(
              ([lang, label, n]) =>
                n > 0 && (
                  <Button
                    key={lang || "all"}
                    size="sm"
                    onClick={() => { setGradeSubmissionId(null); setQueueCourseIds(lang ? new Set(courses.filter((c) => languageOfCourse(c.id) === lang).map((c) => c.id)) : undefined); setShowQueue(true); }}
                  >
                    Start grading{label && ` ${label.trim()}`}
                    <span className="ml-1.5 rounded-full bg-white/25 px-1.5 text-[10px] font-semibold">{n}</span>
                  </Button>
                )
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowNeedsGrading(true)}
            >
              Needs Grading
              {ungradedTotal > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">
                  {ungradedTotal}
                </span>
              )}
            </Button>
            {outstandingAckCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowOutstandingAck(true)}
                className="border-amber-300 text-amber-800 hover:bg-amber-50"
              >
                Outstanding Feedback
                <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">
                  {outstandingAckCount}
                </span>
              </Button>
            )}
            {needsReplyCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowNeedsReply(true)}
                className="border-blue-300 text-blue-800 hover:bg-blue-50"
              >
                Student Replies
                <span className="ml-1.5 rounded-full bg-blue-500 px-1.5 text-[10px] font-semibold text-white">
                  {needsReplyCount}
                </span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setShowStudents(true)}>
              Students
            </Button>
            <Button
              variant={openCourseId ? "ghost" : "outline"}
              size="sm"
              onClick={() => { setOpenCourseId(null); setTopTab("loop"); }}
            >
              Loop Practice
            </Button>
            <Button
              variant={openCourseId ? "ghost" : "outline"}
              size="sm"
              onClick={() => { setOpenCourseId(null); setTopTab("comments"); }}
            >
              Comments
            </Button>
            <Button
              variant={openCourseId ? "ghost" : "outline"}
              size="sm"
              onClick={() => { setOpenCourseId(null); setTopTab("teachers"); }}
            >
              Teachers
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign out">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {openCourse ? (
          <div className="space-y-6">
            <div>
              <button
                onClick={() => setOpenCourseId(null)}
                className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-2"
              >
                <ChevronLeft className="w-4 h-4" /> My Classes
              </button>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight truncate">{openCourse.name}</h1>
                  {openCourse.archived && (
                    <Badge variant="outline" className="text-muted-foreground flex-shrink-0">Archived</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(`/teacher-preview?course=${openCourse.id}`, "_blank")}
                    title="Open a new tab showing exactly what a student in this class would see right now"
                  >
                    <Eye className="w-4 h-4 mr-1.5" /> View as Student
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCourseLink(true)}
                    title="Link this course to (or from) a colleague's, so new work copies over automatically"
                  >
                    <Link2 className="w-4 h-4 mr-1.5" /> Course Links
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleArchived(openCourse)}
                    title={
                      openCourse.archived
                        ? "Bring this class back to My Classes"
                        : "Hide this class from My Classes - nothing about it changes"
                    }
                  >
                    {openCourse.archived ? (
                      <><ArchiveRestore className="w-4 h-4 mr-1.5" /> Unarchive</>
                    ) : (
                      <><Archive className="w-4 h-4 mr-1.5" /> Archive</>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setEditingCourse(openCourse); setShowCourseForm(true); }}
                  >
                    Rename
                  </Button>
                </div>
              </div>
            </div>

            <Tabs value={courseTab} onValueChange={setCourseTab}>
              <TabsList className="mb-6">
                <TabsTrigger value="assignments">
                  Assignments
                  {ungradedTotal > 0 && (
                    <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">
                      {ungradedTotal}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="notes">Notes</TabsTrigger>
                <TabsTrigger value="people">People</TabsTrigger>
              </TabsList>

              <TabsContent value="assignments">
                <CourseUnitsView
                  course={openCourse}
                  assignments={assignments}
                  codingProblems={codingProblems}
                  projects={projects}
                  loopAssignments={loopAssignments}
                  gradingCounts={gradingCounts}
                  onAddWork={(unitId) => { setNewWorkUnitId(unitId); setShowNewWork(true); }}
                  onUnitCreate={async (name) => {
                    await base44.entities.Course.createUnit(openCourse.id, name);
                    loadCourses();
                  }}
                  onUnitRename={async (id, name) => {
                    await base44.entities.Course.renameUnit(id, name);
                    loadCourses();
                  }}
                  onUnitDelete={(unit) => setDeletingUnit(unit)}
                  onUnitToggleCollapsed={(id, collapsed) => {
                    // Applied to local state immediately - a full reload for
                    // something this frequent and this low-stakes would make
                    // collapsing feel like it is fighting the network.
                    setCourses((prev) =>
                      prev.map((c) =>
                        c.id !== openCourse.id
                          ? c
                          : { ...c, units: (c.units || []).map((u) => (u.id === id ? { ...u, collapsed } : u)) }
                      )
                    );
                    base44.entities.Course.setUnitCollapsed(id, collapsed);
                  }}
                  onBrowseShared={() => setShowShared(true)}
                  onReorderUnits={async (unitIds) => {
                    await base44.entities.Course.reorderUnits(openCourse.id, unitIds);
                    loadCourses();
                  }}
                  onReorderWork={async (items) => {
                    await base44.entities.Course.reorderWork(openCourse.id, items);
                    await Promise.all([loadAssignments(), loadCodingProblems(), loadProjects()]);
                  }}
                  handlers={workHandlers}
                />
              </TabsContent>

              <TabsContent value="notes">
                <NoteFolders
                  notes={notes.filter((n) => n.course_id === openCourse.id)}
                  units={openCourse.units || []}
                  onNewNote={(unitId) => { setEditingNote(unitId ? { unit_id: unitId } : null); setShowNoteForm(true); }}
                  onNewUnit={async (name) => {
                    await base44.entities.Course.createUnit(openCourse.id, name);
                    await loadCourses();
                  }}
                  onEdit={(note) => { setEditingNote(note); setShowNoteForm(true); }}
                  onDelete={(note) => setDeletingNote(note)}
                  onTogglePublished={handleToggleNotePublished}
                  onMove={async (note, unitId) => {
                    await base44.entities.Note.update(note.id, { unit_id: unitId });
                    loadNotes();
                  }}
                />
              </TabsContent>

              <TabsContent value="people">
                <CourseCard
                  course={openCourse}
                  allCourses={courses}
                  showUnits={false}
                  startExpanded
                  onEdit={() => { setEditingCourse(openCourse); setShowCourseForm(true); }}
                  onDelete={() => setDeletingCourse(openCourse)}
                  onRosterChange={loadCourses}
                  onOpenGrading={openGradingFor}
                />
              </TabsContent>
            </Tabs>
          </div>
        ) : topTab === "loop" ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold tracking-tight">Loop Practice</h1>
              <Button variant="outline" size="sm" onClick={() => setTopTab("classes")}>
                Back to My Classes
              </Button>
            </div>
            <LoopPracticePanel
              problems={loopProblems}
              assignments={loopAssignments}
              courses={courses}
              onNewProblem={() => { setEditingLoopProblem(null); setShowLoopProblemForm(true); }}
              onEditProblem={(p) => { setEditingLoopProblem(p); setShowLoopProblemForm(true); }}
              onDeleteProblem={(p) => setDeletingLoopProblem(p)}
              onToggleProblemActive={handleToggleLoopProblemActive}
              onImportProblems={() => setShowLoopBulkImport(true)}
              onNewAssignment={() => { setEditingLoopAssignment(null); setShowLoopAssignmentForm(true); }}
              onEditAssignment={(a) => { setEditingLoopAssignment(a); setShowLoopAssignmentForm(true); }}
              onDeleteAssignment={(a) => setDeletingLoopAssignment(a)}
              onToggleAssignmentActive={handleToggleLoopAssignmentActive}
            />
          </div>
        ) : topTab === "teachers" ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold tracking-tight">Teachers</h1>
              <Button variant="outline" size="sm" onClick={() => setTopTab("classes")}>
                Back to My Classes
              </Button>
            </div>
            <TeachersPanel />
          </div>
        ) : topTab === "comments" ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold tracking-tight">Comments</h1>
              <Button variant="outline" size="sm" onClick={() => setTopTab("classes")}>
                Back to My Classes
              </Button>
            </div>
            <GlobalCommentsPanel />
          </div>
        ) : (
          <TeacherHome
            courses={courses}
            counts={itemCounts}
            onOpen={(id) => { setOpenCourseId(id); setCourseTab("assignments"); }}
            onNewCourse={() => { setEditingCourse(null); setShowCourseForm(true); }}
          />
        )}

      </main>

      <GradingQueue
        open={showQueue}
        onOpenChange={(v) => { setShowQueue(v); if (!v) setGradeSubmissionId(null); }}
        onChanged={refreshGradingState}
        initialSubmissionId={gradeSubmissionId}
        courseIds={queueCourseIds}
      />

      <MyStudentsDialog open={showStudents} onOpenChange={setShowStudents} />

      <NeedsGradingPanel
        open={showNeedsGrading}
        onOpenChange={setShowNeedsGrading}
        onChanged={refreshGradingState}
        onGrade={openGradingFor}
      />

      <OutstandingAckPanel
        open={showOutstandingAck}
        onOpenChange={setShowOutstandingAck}
        onGrade={openGradingFor}
      />

      <NeedsReplyPanel
        open={showNeedsReply}
        onOpenChange={setShowNeedsReply}
        onGrade={openGradingFor}
      />

      <AlertDialog open={!!deletingUnit} onOpenChange={() => setDeletingUnit(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{deletingUnit?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              The assignments in it are not deleted — they move to Unfiled, so you can put them
              somewhere else.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await base44.entities.Course.deleteUnit(deletingUnit.id);
                setDeletingUnit(null);
                loadCourses();
                loadAssignments();
                loadCodingProblems();
                loadProjects();
              }}
            >
              Delete unit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <NewWorkDialog
        open={showNewWork}
        onOpenChange={setShowNewWork}
        onPick={startNewWork}
        courseName={courses.find((c) => c.id === openCourseId)?.name}
        language={courses.find((c) => c.id === openCourseId)?.language}
        unitName={
          courses
            .find((c) => c.id === openCourseId)
            ?.units?.find((u) => u.id === newWorkUnitId)?.name
        }
      />

      <SharedLibraryDialog
        open={showShared}
        onOpenChange={setShowShared}
        courses={courses}
        onCopied={loadCodingProblems}
      />

      {openCourse && (
        <CourseLinkDialog
          open={showCourseLink}
          onOpenChange={setShowCourseLink}
          course={openCourse}
          onChanged={loadCourses}
        />
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit Assignment" : "New FRQ Assignment"}</DialogTitle>
          </DialogHeader>
          <AssignmentForm
            initial={editing}
            courses={courses}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditing(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleting?.title}" and all its submissions. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showCodingForm} onOpenChange={setShowCodingForm}>
        <DialogContent className="max-w-5xl w-[90vw] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingCoding?.id
                ? editingCoding.grading_kind === "review" ? "Edit Coding Assignment" : "Edit Mini Problem"
                : editingCoding?.grading_kind === "review" ? "New Coding Assignment" : "New Mini Problem"}
            </DialogTitle>
          </DialogHeader>
          <CodingProblemForm
            initial={editingCoding}
            courses={courses}
            onSave={handleSaveCoding}
            onCancel={() => { setShowCodingForm(false); setEditingCoding(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingCoding} onOpenChange={() => setDeletingCoding(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Coding Problem?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deletingCoding?.title}" and all related student submissions. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteCoding}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showLoopProblemForm} onOpenChange={setShowLoopProblemForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingLoopProblem?.id ? "Edit Loop Problem" : "New Loop Problem"}</DialogTitle>
          </DialogHeader>
          <LoopProblemForm
            initial={editingLoopProblem}
            onSave={handleSaveLoopProblem}
            onCancel={() => { setShowLoopProblemForm(false); setEditingLoopProblem(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingLoopProblem} onOpenChange={() => setDeletingLoopProblem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Loop Problem?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes it from any practice set that draws on it. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLoopProblem}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LoopBulkImportDialog
        open={showLoopBulkImport}
        onOpenChange={setShowLoopBulkImport}
        onImport={handleImportLoopProblems}
      />

      <Dialog open={showLoopAssignmentForm} onOpenChange={setShowLoopAssignmentForm}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingLoopAssignment?.id ? "Edit Practice Set" : "New Practice Set"}</DialogTitle>
          </DialogHeader>
          <LoopAssignmentForm
            initial={editingLoopAssignment}
            courses={courses}
            onSave={handleSaveLoopAssignment}
            onCancel={() => { setShowLoopAssignmentForm(false); setEditingLoopAssignment(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingLoopAssignment} onOpenChange={() => setDeletingLoopAssignment(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Practice Set?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deletingLoopAssignment?.title}" and every student's progress on it.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLoopAssignment}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showProjectForm} onOpenChange={setShowProjectForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {(() => {
                const sketch = courses.find((c) => c.id === editingProject?.course_id)?.language === "processing";
                return editingProject?.id ? (sketch ? "Edit Sketch" : "Edit Project") : sketch ? "New Sketch" : "New Project";
              })()}
            </DialogTitle>
          </DialogHeader>
          <ProjectForm
            initial={editingProject}
            courses={courses}
            onSave={handleSaveProject}
            onCancel={() => { setShowProjectForm(false); setEditingProject(null); }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={showNoteForm} onOpenChange={setShowNoteForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingNote?.id ? "Edit Note" : "New Note"}</DialogTitle>
          </DialogHeader>
          <NoteForm
            initial={editingNote}
            units={courses.find((c) => c.id === openCourseId)?.units || []}
            onSave={handleSaveNote}
            onCancel={() => { setShowNoteForm(false); setEditingNote(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingNote} onOpenChange={() => setDeletingNote(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Note?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deletingNote?.title}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteNote}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingProject} onOpenChange={() => setDeletingProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deletingProject?.title}" and all related student submissions. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteProject}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showCourseForm} onOpenChange={setShowCourseForm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCourse ? "Edit Course" : "New Course"}</DialogTitle>
          </DialogHeader>
          <CourseForm
            initial={editingCourse}
            onSave={handleSaveCourse}
            onCancel={() => { setShowCourseForm(false); setEditingCourse(null); }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingCourse} onOpenChange={() => setDeletingCourse(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Course?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deletingCourse?.name}" and its roster. Student
              submissions are not deleted, but any project pointing at this course will lose its
              roster comparison. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteCourse}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}