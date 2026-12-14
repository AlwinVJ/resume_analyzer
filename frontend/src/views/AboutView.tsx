import React from 'react';
import { useApp } from '../context/AppContext';
import { Button } from '../components/common/Button';
import { ResuLensMark } from '../components/layout/Sidebar';
import { ArrowRight } from 'lucide-react';

export const AboutView: React.FC = () => {
  const { openAnalyzeWorkspace } = useApp();

  const sections = [
    {
      num: '01',
      title: 'Why ResuLens exists',
      body: 'Keyword filters flatten strong candidates and inflate superficial matches. ResuLens pairs semantic document understanding with explicit requirement checks so hiring evaluations are grounded in real resume evidence.',
    },
    {
      num: '02',
      title: 'Individual resume analysis',
      body: 'Upload a single PDF alongside a job description to generate a weighted evaluation across four transparent pillars: skill overlap, semantic similarity, experience compatibility, and education requirements.',
    },
    {
      num: '03',
      title: 'Bulk candidate evaluation',
      body: 'Maintain an indexed Candidate Pool for fast relevance pre-screening (combining 60% semantic similarity with 40% skill coverage), or evaluate a batch of uploaded PDFs one by one with full weighted scoring and side-by-side comparison.',
    },
    {
      num: '04',
      title: 'Skills and experience assessment',
      body: 'Required and preferred missing skills are separated cleanly, while professional work timelines are counted separately from internships so seniority assessments reflect actual experience.',
    },
    {
      num: '05',
      title: 'Structured, auditable reports',
      body: 'Every score ties back to quoted excerpts from the candidate resume, actionable gap notes, and full JSON export—built to support human decision-making without opaque verdicts.',
    },
  ];

  return (
    <div className="space-y-10 max-w-4xl">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
          <ResuLensMark className="w-4 h-4 text-forest-800" />
          <span>About ResuLens</span>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl lg:text-[44px] font-normal text-charcoal-900 tracking-tight leading-[1.12]">
          ResuLens — <span className="italic">See Beyond the Resume.</span>
        </h1>

        <p className="text-sm sm:text-base text-charcoal-600 leading-relaxed max-w-2xl">
          ResuLens is a recruitment intelligence workspace designed to turn unstructured candidate PDFs and role descriptions into transparent, evidence-backed match evaluations.
        </p>
      </div>

      {/* Capabilities Breakdown */}
      <section className="editorial-rule divide-y divide-ivory-200 border-b border-ivory-200">
        {sections.map((section) => (
          <div
            key={section.num}
            className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
          >
            <div className="md:col-span-4 flex items-baseline gap-3">
              <span className="font-mono text-xs text-charcoal-400">{section.num}</span>
              <h2 className="font-serif text-xl font-normal text-charcoal-900">
                {section.title}
              </h2>
            </div>
            <p className="md:col-span-8 text-sm text-charcoal-600 leading-relaxed">
              {section.body}
            </p>
          </div>
        ))}
      </section>

      {/* Product Philosophy Callout */}
      <section className="bg-forest-800 text-ivory-50 p-6 sm:p-8 rounded-sm space-y-4">
        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-sage-200 block">
          Product Philosophy
        </span>
        <p className="font-serif text-xl sm:text-2xl font-normal leading-snug max-w-2xl">
          Automated analysis should clarify fit, surface missing evidence honestly, and keep the final hiring judgement with your team.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => openAnalyzeWorkspace('individual')}
            className="bg-ivory-50 text-forest-800 border-ivory-50 hover:bg-ivory-100"
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Start an Individual Analysis
          </Button>
          <Button
            variant="ghost"
            onClick={() => openAnalyzeWorkspace('bulk')}
            className="text-ivory-50 hover:bg-forest-700 hover:text-ivory-50 border border-forest-600"
          >
            Open Bulk Evaluation
          </Button>
        </div>
      </section>
    </div>
  );
};
