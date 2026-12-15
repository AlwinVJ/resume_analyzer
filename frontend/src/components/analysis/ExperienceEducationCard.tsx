import React, { useState } from 'react';
import { Card } from '../common/Card';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { ExperienceAssessment, EducationAssessment } from '../../types';
import {
  formatDuration,
  experienceLevel,
  monthsFromResult,
  getHighestQualification,
} from '../../utils/experience';
import { Briefcase, GraduationCap, Calendar, Award, ChevronDown, ChevronUp } from 'lucide-react';

export interface ExperienceEducationCardProps {
  experience?: ExperienceAssessment;
  education?: EducationAssessment;
  experienceYears?: number | null;
  educationLevel?: string | null;
}

export const ExperienceEducationCard: React.FC<ExperienceEducationCardProps> = ({
  experience,
  education,
  experienceYears,
  educationLevel,
}) => {
  const [showAllQualifications, setShowAllQualifications] = useState(false);

  const months = monthsFromResult({ experience, experience_years: experienceYears });
  const levelText = experienceLevel(months);

  const qualifications = education?.qualifications || [];
  const highestQualification = getHighestQualification(qualifications);
  const otherQualifications = qualifications.filter((q) => q !== highestQualification);

  const isLegacyFabricatedEducation =
    educationLevel === 'Requirements Satisfied' || educationLevel === 'Satisfied';
  const displayLegacyEducation =
    educationLevel && !isLegacyFabricatedEducation ? educationLevel : null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Experience */}
      <Card
        title={
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-forest-800" />
            <span>Experience Analysis</span>
          </div>
        }
        action={
          experience?.compatibility ? (
            <CompatibilityBadge level={experience.compatibility} size="sm" />
          ) : undefined
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-ivory-50 rounded-sm border border-ivory-200">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-charcoal-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-charcoal-500 block">
                  Total Experience
                </span>
                {months !== null ? (
                  <div>
                    <span className="text-sm font-semibold text-charcoal-900">
                      {formatDuration(months)}
                    </span>
                    {experience?.internship_months && experience.internship_months > 0 ? (
                      <span className="text-[11px] text-charcoal-500 block mt-0.5">
                        + {experience.internship_months}{' '}
                        {experience.internship_months === 1 ? 'month' : 'months'} of internships (not included)
                      </span>
                    ) : null}
                    {experience?.roles_without_dates && experience.roles_without_dates > 0 ? (
                      <span className="text-[11px] text-charcoal-500 block mt-0.5">
                        {experience.roles_without_dates}{' '}
                        {experience.roles_without_dates === 1 ? 'role' : 'roles'} without dates were not counted
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-xs text-charcoal-400">Not found in resume</span>
                )}
              </div>
            </div>
          </div>

          <div className="text-xs text-charcoal-600 space-y-2.5 leading-relaxed">
            <div className="flex items-center justify-between py-1.5 border-b border-ivory-200">
              <span className="text-charcoal-500">Experience Level</span>
              <span className="font-medium text-charcoal-900">
                {levelText || <span className="text-charcoal-400 font-normal">Not determined</span>}
              </span>
            </div>

            <div className="py-1.5">
              <div className="flex items-center justify-between">
                <span className="text-charcoal-500">Experience Compatibility</span>
                <div>
                  {experience?.compatibility ? (
                    <CompatibilityBadge level={experience.compatibility} size="sm" />
                  ) : experience?.required_min_years === null &&
                    experience?.compatibility === null ? (
                    <span className="text-charcoal-400">No experience requirement in job description</span>
                  ) : (
                    <span className="text-charcoal-400">Not evaluated</span>
                  )}
                </div>
              </div>

              {experience?.compatibility && (
                <div className="mt-2.5 text-[11px] text-charcoal-600 space-y-1 bg-ivory-50 p-3 rounded-sm border border-ivory-200">
                  {(experience.required_min_years != null || experience.relevant_months != null) && (
                    <div className="font-mono text-charcoal-800">
                      {experience.required_min_years != null
                        ? `Required: ${experience.required_min_years}+ years`
                        : 'No requirement specified'}
                      {' · '}
                      {experience.relevant_months != null
                        ? `Relevant: ${formatDuration(experience.relevant_months)}`
                        : 'Relevant: Not specified'}
                    </div>
                  )}
                  {experience.basis && (
                    <div className="text-charcoal-500 italic">{experience.basis}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Education */}
      <Card
        title={
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-forest-800" />
            <span>Education Analysis</span>
          </div>
        }
        action={
          education?.compatibility ? (
            <CompatibilityBadge level={education.compatibility} size="sm" />
          ) : undefined
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-ivory-50 rounded-sm border border-ivory-200">
            <div className="flex items-start gap-2.5">
              <Award className="w-4 h-4 text-charcoal-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-charcoal-500 block">
                  Identified Qualification(s)
                </span>
                {highestQualification ? (
                  <div>
                    <span className="text-sm font-semibold text-charcoal-900 block mt-0.5">
                      {highestQualification.degree_raw}
                    </span>
                    {(highestQualification.institution || highestQualification.year) && (
                      <span className="text-[11px] text-charcoal-500 block mt-0.5">
                        {[highestQualification.institution, highestQualification.year]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}

                    {otherQualifications.length > 0 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => setShowAllQualifications((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-800 hover:underline"
                        >
                          <span>
                            {showAllQualifications
                              ? 'Hide other qualifications'
                              : `+${otherQualifications.length} more`}
                          </span>
                          {showAllQualifications ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>

                        {showAllQualifications && (
                          <div className="mt-2 space-y-1.5 pl-2.5 border-l-2 border-sage-200">
                            {otherQualifications.map((q, idx) => (
                              <div key={idx} className="text-xs text-charcoal-800">
                                <span className="font-medium">{q.degree_raw}</span>
                                {(q.institution || q.year) && (
                                  <span className="text-[11px] text-charcoal-500 block">
                                    {[q.institution, q.year].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : displayLegacyEducation ? (
                  <span className="text-sm font-semibold text-charcoal-900 block mt-0.5">
                    {displayLegacyEducation}
                  </span>
                ) : (
                  <span className="text-xs text-charcoal-400">No qualification found in resume</span>
                )}
                <span className="text-[11px] text-charcoal-400 block mt-1.5">
                  As stated in the resume (not independently verified).
                </span>
              </div>
            </div>
          </div>

          <div className="text-xs text-charcoal-600 space-y-2.5 leading-relaxed">
            <div className="flex items-start justify-between py-1.5 border-b border-ivory-200 gap-4">
              <span className="shrink-0 text-charcoal-500">Job Requirement</span>
              <span className="font-medium text-charcoal-900 text-right">
                {education?.required && education.required.length > 0 ? (
                  education.required.join('; ')
                ) : (
                  <span className="text-charcoal-400 font-normal">
                    No education requirement in job description
                  </span>
                )}
              </span>
            </div>

            <div className="py-1.5">
              <div className="flex items-center justify-between">
                <span className="text-charcoal-500">Education Compatibility</span>
                <div>
                  {education?.compatibility ? (
                    <CompatibilityBadge level={education.compatibility} size="sm" />
                  ) : education?.required && education.required.length === 0 ? (
                    <span className="text-charcoal-400">Not applicable (no requirement)</span>
                  ) : (
                    <span className="text-charcoal-400">Not evaluated</span>
                  )}
                </div>
              </div>

              {education?.basis && (
                <div className="mt-2.5 text-[11px] text-charcoal-600 italic bg-ivory-50 p-3 rounded-sm border border-ivory-200">
                  {education.basis}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
