import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, Loader2, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api.ts';
import type { ResumeData, UserProfile } from '../../shared/types.ts';

interface ResumeBuilderPageProps {
  user: UserProfile;
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const emptyResume = (user: UserProfile): ResumeData => ({
  fullName: user.fullName,
  email: user.email,
  phone: '+91 98765 43210',
  location: 'Bengaluru, India',
  headline: `${user.department} Undergraduate · Full-Stack & Data`,
  summary:
    'Detail-oriented engineering student building full-stack web applications and SQL-backed analytics tools. Focused on writing clean TypeScript code and delivering practical campus solutions.',
  education: [
    {
      school: 'EduNexus Institute of Technology',
      degree: `B.Tech in ${user.department}`,
      year: '2023 – 2027',
      gpa: '8.7 / 10',
    },
  ],
  skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Python', 'SQL', 'Git'],
  projects: [
    {
      name: 'Smart Campus Study Hub',
      stack: 'React, Express, PostgreSQL',
      description: 'Built a searchable library portal with department filtering and role-based note uploads.',
    },
  ],
  experience: [],
  atsFeedback: null,
});

export const ResumeBuilderPage: React.FC<ResumeBuilderPageProps> = ({
  user,
  isDemo,
  onRequestSignIn,
}) => {
  const [resume, setResume] = useState<ResumeData>(() => emptyResume(user));
  const [skillsInput, setSkillsInput] = useState(resume.skills.join(', '));
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ resume: ResumeData }>('/api/resume')
      .then((res) => {
        setResume(res.resume);
        setSkillsInput((res.resume.skills ?? []).join(', '));
      })
      .catch(() => {});
  }, [isDemo]);

  const parsedSkills = () =>
    skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = async () => {
    setError('');
    setNotice('');
    if (isDemo) {
      setNotice('Preview updated locally. Sign in to persist your resume across devices.');
      return;
    }
    setSaving(true);
    try {
      await apiSend('/api/resume', 'PUT', {
        ...resume,
        skills: parsedSkills(),
      });
      setResume((r) => ({ ...r, skills: parsedSkills() }));
      setNotice('Resume saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save resume.');
    } finally {
      setSaving(false);
    }
  };

  const handleAtsReview = async () => {
    setError('');
    setNotice('');
    if (isDemo) {
      setError('Sign in to run live Gemini ATS-oriented resume feedback.');
      return;
    }
    setReviewing(true);
    try {
      const payload = { ...resume, skills: parsedSkills() };
      const res = await apiSend<{ feedback: NonNullable<ResumeData['atsFeedback']> }>(
        '/api/resume/ats-review',
        'POST',
        payload,
      );
      setResume((r) => ({ ...r, skills: payload.skills, atsFeedback: res.feedback }));
      setNotice('ATS feedback updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ATS review failed.');
    } finally {
      setReviewing(false);
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const left = 48;
    const width = 500;
    let y = 56;

    const addLine = (text: string, size = 10, bold = false, color = 20) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.setTextColor(color, color, color);
      const lines = doc.splitTextToSize(text, width);
      if (y + lines.length * (size + 4) > 780) {
        doc.addPage();
        y = 48;
      }
      doc.text(lines, left, y);
      y += lines.length * (size + 4) + 2;
    };

    const sectionTitle = (title: string) => {
      y += 8;
      addLine(title.toUpperCase(), 9, true, 30);
      doc.setDrawColor(200, 210, 225);
      doc.line(left, y - 2, left + width, y - 2);
      y += 8;
    };

    addLine(resume.fullName || 'Student Resume', 20, true, 15);
    if (resume.headline) addLine(resume.headline, 11, false, 60);
    addLine(
      [resume.email, resume.phone, resume.location].filter(Boolean).join('  |  '),
      9,
      false,
      90,
    );

    if (resume.summary.trim()) {
      sectionTitle('Summary');
      addLine(resume.summary, 10, false, 40);
    }

    if (resume.education.length > 0) {
      sectionTitle('Education');
      for (const edu of resume.education) {
        addLine(`${edu.degree} — ${edu.school}`, 10, true, 20);
        addLine([edu.year, edu.gpa ? `GPA: ${edu.gpa}` : ''].filter(Boolean).join(' · '), 9, false, 80);
        y += 4;
      }
    }

    const skills = parsedSkills();
    if (skills.length > 0) {
      sectionTitle('Skills');
      addLine(skills.join(', '), 10, false, 40);
    }

    if (resume.projects.length > 0) {
      sectionTitle('Projects');
      for (const proj of resume.projects) {
        addLine(`${proj.name}${proj.stack ? ` (${proj.stack})` : ''}`, 10, true, 20);
        if (proj.description) addLine(proj.description, 9.5, false, 50);
        y += 4;
      }
    }

    if (resume.experience.length > 0) {
      sectionTitle('Experience');
      for (const exp of resume.experience) {
        addLine(`${exp.role} — ${exp.company}`, 10, true, 20);
        if (exp.duration) addLine(exp.duration, 9, false, 90);
        if (exp.highlights) addLine(exp.highlights, 9.5, false, 50);
        y += 4;
      }
    }

    const filename = `${(resume.fullName || 'edunexus-resume').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
    doc.save(filename);
  };

  const liveSkills = parsedSkills();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Resume Builder
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Edit your resume, run ATS-oriented AI checks, and export a formatted PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={reviewing}
            onClick={handleAtsReview}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-60"
          >
            {reviewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>ATS Review</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          {isDemo && (
            <button type="button" onClick={onRequestSignIn} className="font-semibold underline cursor-pointer">
              Sign in
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editor */}
        <section className="xl:col-span-6 space-y-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                value={resume.fullName}
                onChange={(e) => setResume((r) => ({ ...r, fullName: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={resume.email}
                onChange={(e) => setResume((r) => ({ ...r, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phone</label>
              <input
                type="text"
                value={resume.phone}
                onChange={(e) => setResume((r) => ({ ...r, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Location</label>
              <input
                type="text"
                value={resume.location}
                onChange={(e) => setResume((r) => ({ ...r, location: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Headline</label>
            <input
              type="text"
              value={resume.headline}
              onChange={(e) => setResume((r) => ({ ...r, headline: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Summary</label>
            <textarea
              rows={3}
              value={resume.summary}
              onChange={(e) => setResume((r) => ({ ...r, summary: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Skills (comma-separated)
            </label>
            <input
              type="text"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="TypeScript, React, SQL, Python..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          {/* Education */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Education</h3>
              <button
                type="button"
                onClick={() =>
                  setResume((r) => ({
                    ...r,
                    education: [...r.education, { school: '', degree: '', year: '', gpa: '' }],
                  }))
                }
                className="text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {resume.education.map((edu, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                <input
                  placeholder="Degree"
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...resume.education];
                    next[i] = { ...edu, degree: e.target.value };
                    setResume((r) => ({ ...r, education: next }));
                  }}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  placeholder="University / College"
                  value={edu.school}
                  onChange={(e) => {
                    const next = [...resume.education];
                    next[i] = { ...edu, school: e.target.value };
                    setResume((r) => ({ ...r, education: next }));
                  }}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  placeholder="Year (e.g. 2023 – 2027)"
                  value={edu.year}
                  onChange={(e) => {
                    const next = [...resume.education];
                    next[i] = { ...edu, year: e.target.value };
                    setResume((r) => ({ ...r, education: next }));
                  }}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <input
                    placeholder="GPA / %"
                    value={edu.gpa}
                    onChange={(e) => {
                      const next = [...resume.education];
                      next[i] = { ...edu, gpa: e.target.value };
                      setResume((r) => ({ ...r, education: next }));
                    }}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    aria-label="Remove education"
                    onClick={() => setResume((r) => ({ ...r, education: r.education.filter((_, idx) => idx !== i) }))}
                    className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Projects */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Projects</h3>
              <button
                type="button"
                onClick={() =>
                  setResume((r) => ({
                    ...r,
                    projects: [...r.projects, { name: '', stack: '', description: '' }],
                  }))
                }
                className="text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {resume.projects.map((p, i) => (
              <div key={i} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                <div className="flex gap-2">
                  <input
                    placeholder="Project Name"
                    value={p.name}
                    onChange={(e) => {
                      const next = [...resume.projects];
                      next[i] = { ...p, name: e.target.value };
                      setResume((r) => ({ ...r, projects: next }));
                    }}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <input
                    placeholder="Tech Stack"
                    value={p.stack}
                    onChange={(e) => {
                      const next = [...resume.projects];
                      next[i] = { ...p, stack: e.target.value };
                      setResume((r) => ({ ...r, projects: next }));
                    }}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    aria-label="Remove project"
                    onClick={() => setResume((r) => ({ ...r, projects: r.projects.filter((_, idx) => idx !== i) }))}
                    className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  placeholder="Describe what you built and the measurable result..."
                  value={p.description}
                  onChange={(e) => {
                    const next = [...resume.projects];
                    next[i] = { ...p, description: e.target.value };
                    setResume((r) => ({ ...r, projects: next }));
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            ))}
          </div>

          {/* Experience */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Experience</h3>
              <button
                type="button"
                onClick={() =>
                  setResume((r) => ({
                    ...r,
                    experience: [...r.experience, { role: '', company: '', duration: '', highlights: '' }],
                  }))
                }
                className="text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {resume.experience.length === 0 ? (
              <p className="text-xs text-slate-500">Add internships, lab roles, or leadership positions.</p>
            ) : (
              resume.experience.map((exp, i) => (
                <div key={i} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                  <div className="flex gap-2">
                    <input
                      placeholder="Role"
                      value={exp.role}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[i] = { ...exp, role: e.target.value };
                        setResume((r) => ({ ...r, experience: next }));
                      }}
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                    <input
                      placeholder="Company"
                      value={exp.company}
                      onChange={(e) => {
                        const next = [...resume.experience];
                        next[i] = { ...exp, company: e.target.value };
                        setResume((r) => ({ ...r, experience: next }));
                      }}
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      aria-label="Remove experience"
                      onClick={() => setResume((r) => ({ ...r, experience: r.experience.filter((_, idx) => idx !== i) }))}
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    placeholder="Duration (e.g. May 2026 – Jul 2026)"
                    value={exp.duration}
                    onChange={(e) => {
                      const next = [...resume.experience];
                      next[i] = { ...exp, duration: e.target.value };
                      setResume((r) => ({ ...r, experience: next }));
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <textarea
                    rows={2}
                    placeholder="Key achievements and metrics..."
                    value={exp.highlights}
                    onChange={(e) => {
                      const next = [...resume.experience];
                      next[i] = { ...exp, highlights: e.target.value };
                      setResume((r) => ({ ...r, experience: next }));
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              ))
            )}
          </div>
        </section>

        {/* Live Preview + ATS Feedback */}
        <div className="xl:col-span-6 space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-8 shadow-sm">
            <div className="border-b border-slate-200 pb-4 mb-5">
              <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                {resume.fullName || 'Your Name'}
              </h3>
              {resume.headline && <p className="text-sm text-blue-700 font-medium mt-0.5">{resume.headline}</p>}
              <p className="text-xs text-slate-500 mt-1.5">
                {[resume.email, resume.phone, resume.location].filter(Boolean).join(' · ')}
              </p>
            </div>

            {resume.summary && (
              <div className="mb-5">
                <h4 className="text-xs font-bold tracking-wider uppercase text-slate-700 mb-1.5">Summary</h4>
                <p className="text-xs text-slate-700 leading-relaxed">{resume.summary}</p>
              </div>
            )}

            {resume.education.length > 0 && (
              <div className="mb-5">
                <h4 className="text-xs font-bold tracking-wider uppercase text-slate-700 mb-2">Education</h4>
                {resume.education.map((e, i) => (
                  <div key={i} className="mb-2 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{e.degree || 'Degree'}</p>
                      <p className="text-slate-600">{e.school}</p>
                    </div>
                    <div className="text-right text-slate-500 tabular-nums shrink-0">
                      <p>{e.year}</p>
                      {e.gpa && <p>GPA: {e.gpa}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {liveSkills.length > 0 && (
              <div className="mb-5">
                <h4 className="text-xs font-bold tracking-wider uppercase text-slate-700 mb-1.5">Skills</h4>
                <p className="text-xs text-slate-700">{liveSkills.join(' · ')}</p>
              </div>
            )}

            {resume.projects.length > 0 && (
              <div className="mb-5">
                <h4 className="text-xs font-bold tracking-wider uppercase text-slate-700 mb-2">Projects</h4>
                {resume.projects.map((p, i) => (
                  <div key={i} className="mb-2.5 text-xs">
                    <p className="font-semibold text-slate-900">
                      {p.name || 'Project Title'}
                      {p.stack && <span className="font-normal text-slate-500"> · {p.stack}</span>}
                    </p>
                    <p className="text-slate-700 leading-relaxed mt-0.5">{p.description}</p>
                  </div>
                ))}
              </div>
            )}

            {resume.experience.length > 0 && (
              <div>
                <h4 className="text-xs font-bold tracking-wider uppercase text-slate-700 mb-2">Experience</h4>
                {resume.experience.map((exp, i) => (
                  <div key={i} className="mb-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">{exp.role} — {exp.company}</p>
                      <span className="text-slate-500 tabular-nums">{exp.duration}</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed mt-0.5">{exp.highlights}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {resume.atsFeedback && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">ATS Readiness Feedback</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {resume.atsFeedback.score}/100
                  </p>
                </div>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{resume.atsFeedback.summary}</p>
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Strengths</p>
                <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300 text-xs">
                  {resume.atsFeedback.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">Action Items</p>
                <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300 text-xs">
                  {resume.atsFeedback.actionItems.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              {resume.atsFeedback.recommendedKeywords.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">Recommended Keywords</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {resume.atsFeedback.recommendedKeywords.join(' · ')}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
