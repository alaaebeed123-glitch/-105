import React, { useState } from 'react';
import { FlaskConical, Zap } from 'lucide-react';
import { playTabSwitch } from '../../utils/feedbackEffects';
import { ElectricCircuitExperiment } from './ElectricCircuitExperiment';

export type LabExperimentId = 'electric-circuit';

interface LabExperimentCatalogItem {
  id: LabExperimentId;
  title: string;
  category: string;
  summary: string;
}

const LAB_EXPERIMENTS: ReadonlyArray<LabExperimentCatalogItem> = [
  {
    id: 'electric-circuit',
    title: 'الدائرة الكهربائية والمصباح',
    category: 'الكهرباء والموصّلات',
    summary: 'ركّب البطارية والمفتاح والمصباح واختبر المواد الموصّلة والعازلة بنفسك.',
  },
];

interface LabProgramProps {
  isActive: boolean;
}

export const LabProgram: React.FC<LabProgramProps> = ({ isActive }) => {
  const [selectedExperiment, setSelectedExperiment] =
    useState<LabExperimentId>('electric-circuit');

  return (
    <main className="lab-program-shell" aria-label="مختبر التفكّر والتجارب التفاعلية">
      {/* Experiment Switcher Bar (expands naturally as more experiments are added) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-white backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs font-bold text-blue-50">
          <FlaskConical className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>تجارب مختبر التفكّر التفاعلية</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="التجارب المتاحة">
          {LAB_EXPERIMENTS.map((exp) => {
            const active = selectedExperiment === exp.id;
            return (
              <button
                key={exp.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (!active) {
                    playTabSwitch();
                    setSelectedExperiment(exp.id);
                  }
                }}
                className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? 'bg-white text-[#0A192F] shadow-sm'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                <span>{exp.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selectedExperiment === 'electric-circuit' && (
        <ElectricCircuitExperiment isActive={isActive} />
      )}
    </main>
  );
};

export default LabProgram;
