import { corsHeaders, handleOptions, json } from '../_shared/cors.ts';
import { deleteAssetsForSubmissions, submissionIdsForProjects } from '../_shared/sketchAssetStorage.ts';
import {
  createAdminClient,
  getTeacherFromRequest,
  teacherCourseIds,
  teacherOwnsCourse,
} from '../_shared/teacherAuth.ts';
import { buildWorkItems } from '../_shared/workItems.ts';
import { fetchOverridesByWorkId, resolveDueDates } from '../_shared/sectionDueDates.ts';
import { inAudience } from '../_shared/sectionAudience.ts';

// Courses and rosters exist purely so the teacher can see who has NOT turned
// work in. Nothing here is student-facing - every action is teacher-only.
Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  try {
    const admin = createAdminClient();
    const body = await req.json();
    const { action } = body;

    const teacher = await getTeacherFromRequest(req, admin);
    if (!teacher) return json({ error: 'Unauthorized' }, 401);

    // Every action below is scoped to courses this teacher owns. A course is
    // the unit of ownership for everything else on the site, so a hole here
    // would be a hole in all of it.
    const owns = (courseId: string | null | undefined) =>
      teacherOwnsCourse(admin, teacher.id, courseId);

    // The cross-course actions (listMyStudents, myStudentWork) need the whole
    // set rather than one id at a time. Memoized because both of them use it
    // more than once and it is the boundary that keeps another teacher's
    // students out of either result.
    let myCoursesCache: string[] | null = null;
    const myCourseIds = async () => {
      if (!myCoursesCache) myCoursesCache = await teacherCourseIds(admin, teacher.id);
      return myCoursesCache;
    };

    if (action === 'list') {
      const { data, error } = await admin
        .from('courses')
        .select('*')
        .eq('teacher_id', teacher.id)
        .order('created_at', { ascending: false });
      if (error) return json({ error: error.message }, 500);

      // Roster counts, units and sections come back with the list so the
      // dashboard can render a whole course without a request per course.
      const ids = (data || []).map((c: Record<string, any>) => c.id);
      const [counts, units, sections, linksOut, linksIn] = await Promise.all([
        ids.length ? admin.from('roster_students').select('course_id').in('course_id', ids) : { data: [] },
        ids.length ? admin.from('units').select('*').in('course_id', ids).order('position') : { data: [] },
        ids.length ? admin.from('sections').select('*').in('course_id', ids).order('position') : { data: [] },
        // Colleagues whose course receives a copy of everything new I add to
        // this one.
        ids.length
          ? admin.from('course_links').select('source_course_id, target_course_id').in('source_course_id', ids)
          : { data: [] },
        // The one course (if any) this course itself receives new work from.
        ids.length
          ? admin.from('course_links').select('source_course_id, target_course_id').in('target_course_id', ids)
          : { data: [] },
      ]);
      const byCourse: Record<string, number> = {};
      (counts.data || []).forEach((r: Record<string, any>) => {
        byCourse[r.course_id] = (byCourse[r.course_id] || 0) + 1;
      });

      // The other side of every link found above - fetched as its own lookup
      // (course name + owning teacher's display name) rather than a nested
      // PostgREST embed, since courses and teacher_profiles each reference
      // auth.users separately and have no direct foreign key to each other
      // for an embed to walk.
      const otherCourseIds = [
        ...new Set([
          ...(linksOut.data || []).map((l: Record<string, any>) => l.target_course_id),
          ...(linksIn.data || []).map((l: Record<string, any>) => l.source_course_id),
        ]),
      ];
      const otherCourses = otherCourseIds.length
        ? (await admin.from('courses').select('id, name, teacher_id').in('id', otherCourseIds)).data || []
        : [];
      const otherTeacherIds = [...new Set(otherCourses.map((c: Record<string, any>) => c.teacher_id))];
      const otherTeachers = otherTeacherIds.length
        ? (await admin.from('teacher_profiles').select('id, display_name').in('id', otherTeacherIds)).data || []
        : [];
      const courseInfo = (id: string) => {
        const c = otherCourses.find((x: Record<string, any>) => x.id === id);
        const t = c ? otherTeachers.find((x: Record<string, any>) => x.id === c.teacher_id) : null;
        return { course_name: c?.name || '', teacher_name: t?.display_name || '' };
      };

      return json({
        results: (data || []).map((c: Record<string, any>) => ({
          ...c,
          student_count: byCourse[c.id] || 0,
          units: (units.data || []).filter((u: Record<string, any>) => u.course_id === c.id),
          sections: (sections.data || []).filter((s: Record<string, any>) => s.course_id === c.id),
          linked_out_to: (linksOut.data || [])
            .filter((l: Record<string, any>) => l.source_course_id === c.id)
            .map((l: Record<string, any>) => courseInfo(l.target_course_id)),
          linked_from: (() => {
            const link = (linksIn.data || []).find((l: Record<string, any>) => l.target_course_id === c.id);
            return link ? courseInfo(link.source_course_id) : null;
          })(),
        })),
      });
    }

    // Read-only, for the "Link to a colleague's course" picker - every other
    // teacher's course, same trust model as coding-problems' listShared (this
    // is a small department, not an org chart, and everyone already sees
    // everyone else's coding problems the same way).
    if (action === 'listLinkable') {
      const mine = await myCourseIds();
      const { data, error } = await admin.from('courses').select('id, name, teacher_id').order('name');
      if (error) return json({ error: error.message }, 500);
      const others = (data || []).filter((c: Record<string, any>) => !mine.includes(c.id));
      const teacherIds = [...new Set(others.map((c: Record<string, any>) => c.teacher_id))];
      const teachers = teacherIds.length
        ? (await admin.from('teacher_profiles').select('id, display_name').in('id', teacherIds)).data || []
        : [];
      return json({
        results: others.map((c: Record<string, any>) => ({
          id: c.id,
          name: c.name,
          teacher_name: teachers.find((t: Record<string, any>) => t.id === c.teacher_id)?.display_name || '',
        })),
      });
    }

    // My course (course_id) starts receiving a copy of every new item added
    // to source_course_id from now on. One source per target - linking again
    // just replaces it, rather than a course silently drawing from two places
    // at once.
    if (action === 'linkCourse') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      if (body.source_course_id === body.course_id) {
        return json({ error: "A course can't link to itself." }, 400);
      }
      // Linking copies new work across, and a Processing sketch means nothing
      // in a Java course (or the other way round).
      const { data: pair } = await admin
        .from('courses')
        .select('id, language')
        .in('id', [body.course_id, body.source_course_id]);
      const langs = new Set((pair || []).map((c: Record<string, any>) => c.language));
      if (langs.size > 1) {
        return json({ error: "A Java course and a Processing course can't be linked - their work isn't compatible." }, 400);
      }
      await admin.from('course_links').delete().eq('target_course_id', body.course_id);
      const { error } = await admin
        .from('course_links')
        .insert({ source_course_id: body.source_course_id, target_course_id: body.course_id });
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    if (action === 'unlinkCourse') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const { error } = await admin.from('course_links').delete().eq('target_course_id', body.course_id);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    if (action === 'create') {
      // teacher_id comes from the verified session, never from the request -
      // otherwise a teacher could create a course owned by someone else.
      // The language is chosen once, here, and never changed afterwards: it
      // decides what kind of work the course holds (Java: FRQ / Mini Problems /
      // Coding Assignments / gist Projects; Processing: sketches), so flipping
      // it on a course that already has work would orphan that work.
      const language = body.data?.language === 'processing' ? 'processing' : 'java';
      const { data, error } = await admin
        .from('courses')
        .insert({ ...body.data, language, teacher_id: teacher.id })
        .select()
        .single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    if (action === 'update') {
      if (!(await owns(body.id))) return json({ error: 'Not found' }, 404);
      const { teacher_id: _ignored, language: _lang, ...safe } = body.data || {};
      const { data, error } = await admin
        .from('courses')
        .update(safe)
        .eq('id', body.id)
        .select()
        .single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    if (action === 'delete') {
      if (!(await owns(body.id))) return json({ error: 'Not found' }, 404);
      const { data: courseProjects } = await admin.from('projects').select('id').eq('course_id', body.id);
      await deleteAssetsForSubmissions(
        admin,
        await submissionIdsForProjects(admin, (courseProjects || []).map((p: Record<string, any>) => p.id))
      );
      const { error } = await admin.from('courses').delete().eq('id', body.id);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    // ---- Units: how work is grouped inside a course ----

    if (action === 'createUnit' || action === 'createSection') {
      const table = action === 'createUnit' ? 'units' : 'sections';
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const { count } = await admin
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('course_id', body.course_id);
      const { data, error } = await admin
        .from(table)
        .insert({ course_id: body.course_id, name: body.name, position: count ?? 0 })
        .select()
        .single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    if (action === 'updateUnit' || action === 'updateSection') {
      const table = action === 'updateUnit' ? 'units' : 'sections';
      const { data: row } = await admin.from(table).select('course_id').eq('id', body.id).maybeSingle();
      if (!row || !(await owns(row.course_id))) return json({ error: 'Not found' }, 404);
      // Only writes what was actually sent - collapsing a unit sends nothing
      // but `collapsed`, and must not overwrite its name with undefined.
      const update: Record<string, unknown> = {};
      if (body.name !== undefined) update.name = body.name;
      if (body.position !== undefined) update.position = body.position;
      // `collapsed` only exists on units - sections have no such column.
      if (body.collapsed !== undefined && table === 'units') update.collapsed = body.collapsed;
      const { data, error } = await admin.from(table).update(update).eq('id', body.id).select().single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    if (action === 'deleteUnit' || action === 'deleteSection') {
      const table = action === 'deleteUnit' ? 'units' : 'sections';
      const { data: row } = await admin.from(table).select('course_id').eq('id', body.id).maybeSingle();
      if (!row || !(await owns(row.course_id))) return json({ error: 'Not found' }, 404);
      // Work in a deleted unit is not deleted with it - the foreign key nulls
      // the reference so it resurfaces as unfiled rather than disappearing
      // along with a unit the teacher was only reorganising.
      const { error } = await admin.from(table).delete().eq('id', body.id);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    // Reordering is sent as the whole new order rather than one moved item,
    // so the result cannot drift if two updates race or one fails halfway.

    if (action === 'reorderUnits') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const ids: string[] = Array.isArray(body.unit_ids) ? body.unit_ids : [];
      // Only units actually in this course, so a stray id cannot be used to
      // reposition something in someone else's class.
      const { data: mine } = await admin.from('units').select('id').eq('course_id', body.course_id);
      const allowed = new Set((mine || []).map((u: Record<string, any>) => u.id));
      const updates = ids
        .filter((id) => allowed.has(id))
        .map((id, i) => admin.from('units').update({ position: i }).eq('id', id));
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) return json({ error: failed.error.message }, 500);
      return json({ success: true });
    }

    if (action === 'reorderWork') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const items: { kind: string; id: string; unit_id: string | null; sort_order: number }[] =
        Array.isArray(body.items) ? body.items : [];
      const TABLES: Record<string, string> = {
        frq: 'assignments',
        code: 'coding_problems',
        project: 'projects',
      };

      // Each row must already belong to this course - that is what stops a
      // reorder from being a way to drag another teacher's work into a unit.
      const [a, c, p] = await Promise.all([
        admin.from('assignments').select('id').eq('course_id', body.course_id),
        admin.from('coding_problems').select('id').eq('course_id', body.course_id),
        admin.from('projects').select('id').eq('course_id', body.course_id),
      ]);
      const owned: Record<string, Set<string>> = {
        frq: new Set((a.data || []).map((r: Record<string, any>) => r.id)),
        code: new Set((c.data || []).map((r: Record<string, any>) => r.id)),
        project: new Set((p.data || []).map((r: Record<string, any>) => r.id)),
      };

      // A unit must be one of this course's, or null for unfiled.
      const { data: units } = await admin.from('units').select('id').eq('course_id', body.course_id);
      const unitIds = new Set((units || []).map((u: Record<string, any>) => u.id));

      const updates = items
        .filter((it) => TABLES[it.kind] && owned[it.kind]?.has(it.id))
        .filter((it) => it.unit_id === null || unitIds.has(it.unit_id))
        .map((it) =>
          admin
            .from(TABLES[it.kind])
            .update({ sort_order: it.sort_order, unit_id: it.unit_id })
            .eq('id', it.id)
        );
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) return json({ error: failed.error.message }, 500);
      return json({ success: true });
    }

    if (action === 'listRoster') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const { data, error } = await admin
        .from('roster_students')
        .select('*')
        .eq('course_id', body.course_id)
        .order('student_name', { ascending: true });
      if (error) return json({ error: error.message }, 500);

      // Flag whoever has never actually turned anything in under their roster
      // email. Usually that just means they have not started yet - but it is
      // also how a typo in the CSV shows itself, since a mistyped address can
      // never match the Google account the student signs in with.
      const { data: seen } = await admin
        .from('submissions')
        .select('student_email')
        .not('student_email', 'is', null);
      const seenEmails = new Set(
        (seen || []).map((s: Record<string, any>) => (s.student_email || '').toLowerCase())
      );

      return json({
        results: (data || []).map((r: Record<string, any>) => ({
          ...r,
          has_signed_in: seenEmails.has((r.email || '').toLowerCase()),
        })),
      });
    }

    // Every student across ALL of this teacher's classes, as one list of
    // people rather than one list per roster. Scoped to `myCourses` the same
    // way everything else here is, so another teacher's students are not in
    // it - not even a student the two of them share, whose row in the other
    // teacher's course is simply not part of this result.
    //
    // Deduplicated into one entry per person: a student on two of this
    // teacher's rosters is one kid to click on, carrying the list of classes
    // they are in. Keyed on email where there is one (exact, and what Google
    // sign-in matches on) and on name otherwise, mirroring subsForRow below.
    if (action === 'listMyStudents') {
      const myCourses = await myCourseIds();
      if (myCourses.length === 0) return json({ results: [] });
      const [rosterRes, coursesRes] = await Promise.all([
        admin
          .from('roster_students')
          .select('id, course_id, section_id, student_name, email')
          .in('course_id', myCourses)
          .order('student_name', { ascending: true }),
        admin.from('courses').select('id, name').in('id', myCourses),
      ]);
      if (rosterRes.error) return json({ error: rosterRes.error.message }, 500);
      if (coursesRes.error) return json({ error: coursesRes.error.message }, 500);

      const courseName = new Map(
        (coursesRes.data || []).map((c: Record<string, any>) => [c.id, c.name])
      );

      const byPerson = new Map<string, Record<string, any>>();
      for (const r of rosterRes.data || []) {
        const key = (r.email || '').toLowerCase() || `name:${(r.student_name || '').trim().toLowerCase()}`;
        if (!key) continue;
        const existing = byPerson.get(key);
        const entry = existing || {
          key,
          student_name: r.student_name,
          email: r.email || null,
          courses: [] as Record<string, any>[],
        };
        entry.courses.push({
          roster_id: r.id,
          course_id: r.course_id,
          course_name: courseName.get(r.course_id) || '',
          section_id: r.section_id || null,
        });
        // Prefer a spelling that came with an email over one that did not -
        // the email-matched row is the one that will actually line up with
        // their submissions.
        if (!entry.email && r.email) {
          entry.email = r.email;
          entry.student_name = r.student_name;
        }
        byPerson.set(key, entry);
      }

      const results = [...byPerson.values()].sort((a, b) =>
        (a.student_name || '').localeCompare(b.student_name || '')
      );
      return json({ results });
    }

    // Everything one student has done across every class of this teacher's
    // they are on - the per-student mirror of a work list, built from the same
    // buildWorkItems the student's own dashboard and the roster detail use, so
    // "graded" means the same thing in all three.
    //
    // Identified by email (or name, for a roster row that never had one)
    // rather than by roster id, because the point is the person: a student on
    // two of these classes should show both classes' work in one place.
    if (action === 'myStudentWork') {
      const myCourses = await myCourseIds();
      if (myCourses.length === 0) return json({ result: null });
      const email = (body.email || '').trim().toLowerCase();
      const name = (body.student_name || '').trim().toLowerCase();
      if (!email && !name) return json({ error: 'A student email or name is required' }, 400);

      // Which of MY courses this student is actually on. Everything below is
      // filtered to these, so work from a class they are not in cannot leak
      // in, and neither can another teacher's class.
      const { data: theirRows, error: rosterErr } = await admin
        .from('roster_students')
        .select('course_id, student_name, email, section_id')
        .in('course_id', myCourses);
      if (rosterErr) return json({ error: rosterErr.message }, 500);
      const mine = (theirRows || []).filter((r: Record<string, any>) =>
        email
          ? (r.email || '').toLowerCase() === email
          : !r.email && (r.student_name || '').trim().toLowerCase() === name
      );
      if (mine.length === 0) return json({ result: null });
      const theirCourseIds = [...new Set(mine.map((r: Record<string, any>) => r.course_id))];

      const [assignments, problems, projects, loopAssignments, units, coursesRes] = await Promise.all([
        admin
          .from('assignments')
          .select('id, title, due_date, course_id, unit_id, sort_order, questions, is_active')
          .in('course_id', theirCourseIds),
        admin
          .from('coding_problems')
          .select('id, title, due_date, course_id, unit_id, sort_order, points_possible, is_active')
          .in('course_id', theirCourseIds),
        admin
          .from('projects')
          .select('id, title, due_date, course_id, unit_id, sort_order, is_active')
          .in('course_id', theirCourseIds),
        admin
          .from('loop_assignments')
          .select('id, title, due_date, course_id, unit_id, sort_order, target_score, is_active')
          .in('course_id', theirCourseIds),
        admin.from('units').select('id, course_id, name, position').in('course_id', theirCourseIds),
        admin.from('courses').select('id, name').in('id', theirCourseIds),
      ]);
      for (const r of [assignments, problems, projects, loopAssignments, units, coursesRes]) {
        if (r.error) return json({ error: r.error.message }, 500);
      }

      // Inactive work included on purpose: this view is the whole year for one
      // student, and a teacher deactivating a finished unit should not erase
      // it from their record. The per-assignment roster view stays
      // active-only, since that one is about what is outstanding now.
      const allWork = [
        ...(assignments.data || []).map((a: Record<string, any>) => a.id),
        ...(problems.data || []).map((p: Record<string, any>) => p.id),
        ...(projects.data || []).map((p: Record<string, any>) => p.id),
        ...(loopAssignments.data || []).map((la: Record<string, any>) => la.id),
      ];

      let theirSubs: Record<string, any>[] = [];
      if (allWork.length > 0) {
        const CHUNK = 100;
        for (let i = 0; i < allWork.length; i += CHUNK) {
          const slice = allWork.slice(i, i + CHUNK).join(',');
          // Same narrow column list as rosterWithStatus - statuses and scores,
          // not code or file contents.
          let q = admin
            .from('submissions')
            .select(
              'id, assignment_id, coding_problem_id, project_id, loop_assignment_id, student_name, student_email, student_user_id, submitted, submitted_at, score, autograde_score, loop_score, feedback_released, feedback_reviewed_at, feedback_ack_required'
            )
            .or(
              `assignment_id.in.(${slice}),coding_problem_id.in.(${slice}),project_id.in.(${slice}),loop_assignment_id.in.(${slice})`
            );
          q = email
            ? q.ilike('student_email', email)
            : q.is('student_email', null).ilike('student_name', name);
          const { data, error } = await q;
          if (error) return json({ error: error.message }, 500);
          theirSubs.push(...(data || []));
        }
      }

      // This one student's section per course they are on - each work item
      // below belongs to exactly one course, so its own course_id picks the
      // right section to resolve a due-date override against.
      const sectionByCourse = new Map<string, string | null>(
        mine.map((r: Record<string, any>) => [r.course_id, r.section_id || null])
      );
      const sectionForRow = (row: Record<string, any>) => sectionByCourse.get(row.course_id) ?? null;
      const [assignmentOverrides, problemOverrides, projectOverrides] = await Promise.all([
        fetchOverridesByWorkId(admin, 'assignment_id', (assignments.data || []).map((a: Record<string, any>) => a.id)),
        fetchOverridesByWorkId(admin, 'coding_problem_id', (problems.data || []).map((p: Record<string, any>) => p.id)),
        fetchOverridesByWorkId(admin, 'project_id', (projects.data || []).map((p: Record<string, any>) => p.id)),
      ]);

      const items = buildWorkItems(
        resolveDueDates(assignments.data || [], assignmentOverrides, sectionForRow),
        resolveDueDates(problems.data || [], problemOverrides, sectionForRow),
        resolveDueDates(projects.data || [], projectOverrides, sectionForRow),
        theirSubs,
        loopAssignments.data || [],
        true // teacher view: status follows whether it has been graded, not whether it was released
      );

      return json({
        result: {
          student_name: mine[0].student_name,
          email: mine[0].email || null,
          items,
          units: units.data || [],
          courses: coursesRes.data || [],
        },
      });
    }

    // What a student on this roster would see on their dashboard right now -
    // for the "View as student" button on the class page, opened in its own
    // tab rather than a dialog since it is meant to read as the real page, not
    // a mock-up. No real student identity involved, so every item comes back
    // not_started (an empty submissions array is exactly what buildWorkItems
    // needs to produce that) and due dates use the course's base date only -
    // there is no student to resolve a section override against.
    if (action === 'previewAsStudent') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const courseId = body.course_id;

      const [assignments, problems, projects, loopAssignments, units, notes, courseRes] = await Promise.all([
        admin
          .from('assignments')
          .select('id, title, due_date, course_id, unit_id, sort_order, questions')
          .eq('course_id', courseId)
          .eq('is_active', true),
        admin
          .from('coding_problems')
          .select('id, title, due_date, course_id, unit_id, sort_order, points_possible')
          .eq('course_id', courseId)
          .eq('is_active', true),
        admin
          .from('projects')
          .select('id, title, due_date, course_id, unit_id, sort_order')
          .eq('course_id', courseId)
          .eq('is_active', true),
        admin
          .from('loop_assignments')
          .select('id, title, due_date, course_id, unit_id, sort_order, target_score')
          .eq('course_id', courseId)
          .eq('is_active', true),
        admin.from('units').select('id, course_id, name, position').eq('course_id', courseId),
        admin
          .from('notes')
          .select('id, course_id, unit_id, title, content_html, video_url, updated_at')
          .eq('course_id', courseId)
          .eq('is_published', true),
        admin.from('courses').select('id, name').eq('id', courseId).maybeSingle(),
      ]);
      for (const r of [assignments, problems, projects, loopAssignments, units, notes, courseRes]) {
        if (r.error) return json({ error: r.error.message }, 500);
      }

      const items = buildWorkItems(
        assignments.data || [],
        problems.data || [],
        projects.data || [],
        [],
        loopAssignments.data || []
      );

      return json({
        result: {
          course_name: courseRes.data?.name || '',
          items,
          units: units.data || [],
          notes: notes.data || [],
        },
      });
    }

    // One student added by hand - a late transfer in, a name missed on the
    // original CSV. Distinct from replaceRoster on purpose: that action wipes
    // and re-inserts a whole roster (or a whole section of one), which would
    // be a strange way to add a single person.
    if (action === 'addRosterStudent') {
      const { course_id, first_name, last_name, email, section_id } = body;
      if (!(await owns(course_id))) return json({ error: 'Not found' }, 404);
      const fn = (first_name || '').trim();
      const ln = (last_name || '').trim();
      if (!fn && !ln) return json({ error: 'A name is required.' }, 400);
      const { data, error } = await admin
        .from('roster_students')
        .insert({
          course_id,
          first_name: fn,
          last_name: ln,
          email: (email || '').trim() || null,
          section_id: section_id || null,
        })
        .select()
        .single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    // Correcting a roster row, or moving it - to a different section (a
    // period change) or a different course entirely (a transfer between two
    // of the teacher's own classes). Ownership is checked on the CURRENT
    // course, and again on the new one if course_id is actually changing, so
    // this can never be used to move a student into (or out of) a course
    // that isn't the teacher's own.
    if (action === 'updateRosterStudent') {
      const { id, first_name, last_name, email, section_id, course_id } = body;
      const { data: existing } = await admin.from('roster_students').select('course_id, first_name, last_name').eq('id', id).maybeSingle();
      if (!existing || !(await owns(existing.course_id))) return json({ error: 'Not found' }, 404);
      if (course_id && course_id !== existing.course_id && !(await owns(course_id))) {
        return json({ error: 'Pick one of your own courses.' }, 403);
      }

      const update: Record<string, unknown> = {};
      // Either name field can be sent alone (e.g. fixing just a typo'd last
      // name), so what counts as "no name at all" is checked against the
      // OTHER field's existing value, not against an empty string sent here.
      if (first_name !== undefined) update.first_name = first_name.trim();
      if (last_name !== undefined) update.last_name = last_name.trim();
      const nextFirst = first_name !== undefined ? first_name.trim() : existing.first_name;
      const nextLast = last_name !== undefined ? last_name.trim() : existing.last_name;
      if ((first_name !== undefined || last_name !== undefined) && !nextFirst && !nextLast) {
        return json({ error: 'A name is required.' }, 400);
      }
      if (email !== undefined) update.email = (email || '').trim() || null;
      if (section_id !== undefined) update.section_id = section_id || null;
      if (course_id !== undefined) update.course_id = course_id;

      const { data, error } = await admin.from('roster_students').update(update).eq('id', id).select().single();
      if (error) return json({ error: error.message }, 500);
      return json({ result: data });
    }

    // Removing one student from a roster - a transfer out, a schedule
    // change, a name entered twice. Only removes the roster row itself;
    // anything they already submitted stays exactly as it is (submissions
    // are matched by email/name at read time, not linked to this row by a
    // foreign key), so this cannot make a grade or a turned-in project
    // disappear along with them.
    if (action === 'removeRosterStudent') {
      const { data: row } = await admin.from('roster_students').select('course_id').eq('id', body.id).maybeSingle();
      if (!row || !(await owns(row.course_id))) return json({ error: 'Not found' }, 404);
      const { error } = await admin.from('roster_students').delete().eq('id', body.id);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    // The roster, but with each student's status on every active piece of
    // work in this course - "who hasn't turned in" answered per student
    // instead of per assignment. Built on the exact same status rules a
    // student's own dashboard uses (see _shared/workItems.ts), just applied
    // to a roster row's identity instead of the caller's own.
    if (action === 'rosterWithStatus') {
      if (!(await owns(body.course_id))) return json({ error: 'Not found' }, 404);
      const course_id = body.course_id;

      const [rosterRes, assignments, problems, projects, loopAssignments, units] = await Promise.all([
        admin.from('roster_students').select('*').eq('course_id', course_id).order('student_name', { ascending: true }),
        admin.from('assignments').select('id, title, due_date, course_id, unit_id, sort_order, questions, section_ids').eq('course_id', course_id).eq('is_active', true),
        admin.from('coding_problems').select('id, title, due_date, course_id, unit_id, sort_order, points_possible, section_ids').eq('course_id', course_id).eq('is_active', true),
        admin.from('projects').select('id, title, due_date, course_id, unit_id, sort_order, parts, questions, points_possible, kind').eq('course_id', course_id).eq('is_active', true),
        admin.from('loop_assignments').select('id, title, due_date, course_id, unit_id, sort_order, target_score').eq('course_id', course_id).eq('is_active', true),
        admin.from('units').select('id, course_id, name, position').eq('course_id', course_id),
      ]);
      for (const r of [rosterRes, assignments, problems, projects, loopAssignments, units]) {
        if (r.error) return json({ error: r.error.message }, 500);
      }

      const activeAssignments = assignments.data || [];
      const activeProblems = problems.data || [];
      const activeProjects = projects.data || [];
      const activeLoopAssignments = loopAssignments.data || [];

      // Same "has this email ever submitted anything at all" check listRoster
      // already does, kept separate from and unrelated to the course-scoped
      // submissions pulled below - has_signed_in is deliberately whole-site,
      // not "have they done THIS class's work."
      const { data: seen } = await admin.from('submissions').select('student_email').not('student_email', 'is', null);
      const seenEmails = new Set((seen || []).map((s: Record<string, any>) => (s.student_email || '').toLowerCase()));

      const workIds = [
        ...activeAssignments.map((a: Record<string, any>) => a.id),
        ...activeProblems.map((p: Record<string, any>) => p.id),
        ...activeProjects.map((p: Record<string, any>) => p.id),
        ...activeLoopAssignments.map((la: Record<string, any>) => la.id),
      ];
      let courseSubs: Record<string, any>[] = [];
      if (workIds.length > 0) {
        // Chunked the same way unscoredSubmissionsFor (submissions/index.ts)
        // is - these ids ride in an .or() filter that would eventually
        // overflow a URL for a course with a very large amount of work.
      // buildWorkItems only reads statuses, scores, and dates - the columns
      // left out here (code, run_history, files, responses) are the bulk of a
      // submission row and would be fetched for every student on the roster
      // just to work out who has turned what in.
        const CHUNK = 100;
        for (let i = 0; i < workIds.length; i += CHUNK) {
          const slice = workIds.slice(i, i + CHUNK).join(',');
          const { data, error } = await admin
            .from('submissions')
            .select('id, assignment_id, coding_problem_id, project_id, loop_assignment_id, student_name, student_email, student_user_id, submitted, submitted_at, score, autograde_score, loop_score, feedback_released, feedback_reviewed_at, feedback_ack_required')
            .or(
              `assignment_id.in.(${slice}),coding_problem_id.in.(${slice}),project_id.in.(${slice}),loop_assignment_id.in.(${slice})`
            );
          if (error) return json({ error: error.message }, 500);
          courseSubs.push(...(data || []));
        }
      }

      // Matches the roster CSV's own stated preference: email first (exact,
      // what Google sign-in gives us), falling back to name only for a
      // roster row that never had an email attached at all.
      const subsForRow = (row: Record<string, any>) => {
        if (row.email) {
          const email = row.email.toLowerCase();
          return courseSubs.filter((s) => (s.student_email || '').toLowerCase() === email);
        }
        const name = (row.student_name || '').trim().toLowerCase();
        return courseSubs.filter((s) => !s.student_email && (s.student_name || '').trim().toLowerCase() === name);
      };

      // Fetched once for the whole roster, then resolved per row below - each
      // roster row can be in a different section, so which override (if any)
      // applies has to be looked up fresh per student, not once for the class.
      const [assignmentOverrides, problemOverrides, projectOverrides] = await Promise.all([
        fetchOverridesByWorkId(admin, 'assignment_id', activeAssignments.map((a: Record<string, any>) => a.id)),
        fetchOverridesByWorkId(admin, 'coding_problem_id', activeProblems.map((p: Record<string, any>) => p.id)),
        fetchOverridesByWorkId(admin, 'project_id', activeProjects.map((p: Record<string, any>) => p.id)),
      ]);

      const roster = (rosterRes.data || []).map((r: Record<string, any>) => {
        const forThisRow = () => r.section_id;
        return {
          ...r,
          has_signed_in: seenEmails.has((r.email || '').toLowerCase()),
          items: buildWorkItems(
            // Block-limited work is not outstanding for a student outside those blocks.
            resolveDueDates(activeAssignments.filter((a: Record<string, any>) => inAudience(a, r.section_id ?? null)), assignmentOverrides, forThisRow),
            resolveDueDates(activeProblems.filter((p: Record<string, any>) => inAudience(p, r.section_id ?? null)), problemOverrides, forThisRow),
            resolveDueDates(activeProjects, projectOverrides, forThisRow),
            subsForRow(r),
            activeLoopAssignments,
            true // teacher view: status follows whether it has been graded, not whether it was released
          ),
        };
      });

      return json({ roster, units: units.data || [] });
    }

    // Replaces the whole roster for a course rather than appending, so
    // re-uploading a corrected CSV is the obvious way to fix a typo instead
    // of leaving a duplicate behind.
    if (action === 'replaceRoster') {
      const { course_id, students, section_id } = body;
      if (!course_id || !Array.isArray(students)) {
        return json({ error: 'course_id and students are required' }, 400);
      }
      if (!(await owns(course_id))) return json({ error: 'Not found' }, 404);

      const rows = students
        .map((s: Record<string, any>) => ({
          course_id,
          first_name: (s.first_name || '').trim(),
          last_name: (s.last_name || '').trim(),
          email: (s.email || '').trim() || null,
          section_id: section_id || s.section_id || null,
        }))
        .filter((s) => s.first_name || s.last_name);

      if (rows.length === 0) return json({ error: 'No usable rows found - every line needs at least a name.' }, 400);

      // Replacing rather than appending is what makes re-uploading a corrected
      // CSV the obvious fix for a typo. But when a section is named, only THAT
      // section is replaced - otherwise uploading period 2 would silently
      // delete period 1, which is exactly what a teacher doing one class at a
      // time would least expect.
      let del = admin.from('roster_students').delete().eq('course_id', course_id);
      del = section_id ? del.eq('section_id', section_id) : del;
      const { error: delErr } = await del;
      if (delErr) return json({ error: delErr.message }, 500);

      const { data, error } = await admin.from('roster_students').insert(rows).select();
      if (error) return json({ error: error.message }, 500);
      return json({ results: data || [] });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
});
