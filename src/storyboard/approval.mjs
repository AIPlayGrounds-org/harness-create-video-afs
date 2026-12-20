// Node · Etapa 2 (Storyboard y revisión): registra en approval.json la revisión que la persona vio y aprobó.
import { digest, exists, file, readJson, readStoryboard, saveJson } from '../core/project.mjs';
import { writeStoryboard } from './page.mjs';

export async function approveRevision(project, reviewedRevision) {
  const storyboard = await readStoryboard(project);
  const revision = digest(storyboard);
  if (!(reviewedRevision === revision || reviewedRevision === revision.slice(0, 12))) {
    throw new Error('Indica la revisión que viste en el storyboard.');
  }
  const review = file(project, '.harness/review.json');
  if (!(await exists(file(project, 'storyboard.html'))) || !(await exists(review)) ||
      (await readJson(review)).revision !== revision) {
    throw new Error('Genera y revisa storyboard.html para la revisión actual antes de aprobar.');
  }
  await saveJson(file(project, 'approval.json'), { revision, approvedAt: new Date().toISOString() });
  return writeStoryboard(project);
}
