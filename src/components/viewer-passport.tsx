"use client";

import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';
import { useProjectLeadContext } from './project-lead-context';
import type { ProjectPassportConcept as Passport } from './project-passport-concept';

const ProjectPassportConcept = lazy<ComponentType<ComponentProps<typeof Passport>>>(() => import('./project-passport-concept')
  .then(module => ({ default: module.ProjectPassportConcept }))
  .catch(() => ({ default: () => null })));

/** Media outside a project has no project passport to download. */
export function ViewerPassport({ active = true }: { active?: boolean }) {
  const project = useProjectLeadContext();
  if (!project?.slug) return null;
  return <div className="viewer-passport" onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}>
    <Suspense fallback={null}>
      <ProjectPassportConcept project={project.name} projectSlug={project.slug} placement="viewer" active={active} />
    </Suspense>
  </div>;
}
